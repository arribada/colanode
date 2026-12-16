// ABOUTME: Turns a wiki database into the table of a board chart: records grouped
// ABOUTME: by one field, each group measured (count, sum, average). Shared by canvas and MCP.
import { SpecialId } from '@colanode/core/lib/id';
import type { FieldAttributes } from '@colanode/core/registry/nodes/field';
import type { BoardChartSource } from '@colanode/core/registry/nodes/whiteboard';

// Fields a chart can group by. Relations and people are left out: their
// values are ids, and a chart of ids reads as noise.
export const BOARD_CHART_GROUP_TYPES = [
  'select',
  'multi_select',
  'boolean',
  'date',
  'created_at',
  'updated_at',
  'text',
  'email',
  'url',
  'phone',
  'number',
  'rating',
  'autonumber',
];

// Fields a chart can sum or average.
export const BOARD_CHART_MEASURE_TYPES = ['number', 'rating'];

const DATE_TYPES = ['date', 'created_at', 'updated_at'];

/** The parts of a record the grouping reads, on the client or the server. */
export interface BoardChartRecord {
  name?: string | null;
  fields: Record<string, { value?: unknown } | null | undefined>;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface BoardChartTable {
  series: string[];
  rows: { label: string; values: string[] }[];
  recordCount: number;
}

const EMPTY = 'Empty';

const dayOf = (value: string): string | null => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

// ISO week: Monday to Sunday, numbered from the week holding the year's
// first Thursday, so 2026-12-31 and 2027-01-01 both fall in 2026-W53.
const isoWeek = (day: string): string => {
  const date = new Date(`${day}T00:00:00Z`);
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
};

const bucketDay = (
  day: string,
  bucket: BoardChartSource['dateBucket']
): string => {
  switch (bucket ?? 'month') {
    case 'day':
      return day;
    case 'week':
      return isoWeek(day);
    case 'year':
      return day.slice(0, 4);
    default:
      return day.slice(0, 7);
  }
};

const groupsOf = (
  record: BoardChartRecord,
  field: FieldAttributes | null,
  bucket: BoardChartSource['dateBucket']
): string[] => {
  if (!field) {
    return [record.name?.trim() || EMPTY];
  }
  if (field.type === 'created_at' || field.type === 'updated_at') {
    const raw =
      field.type === 'created_at' ? record.createdAt : record.updatedAt;
    const day = raw ? dayOf(raw) : null;
    return [day ? bucketDay(day, bucket) : EMPTY];
  }
  const raw = record.fields[field.id]?.value;
  if (raw === null || raw === undefined || raw === '') {
    return [EMPTY];
  }
  switch (field.type) {
    case 'select': {
      const option = field.options?.[String(raw)];
      return [option?.name ?? 'Unknown option'];
    }
    case 'multi_select': {
      const ids = Array.isArray(raw) ? raw.map(String) : [];
      return ids.length === 0
        ? [EMPTY]
        : ids.map((id) => field.options?.[id]?.name ?? 'Unknown option');
    }
    case 'boolean':
      return [raw === true ? 'Yes' : 'No'];
    case 'date': {
      const day = dayOf(String(raw));
      return [day ? bucketDay(day, bucket) : EMPTY];
    }
    default:
      return [String(raw)];
  }
};

const numberOf = (record: BoardChartRecord, fieldId: string): number | null => {
  const raw = record.fields[fieldId]?.value;
  const n =
    typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** What is wrong with a source against its database's fields, or null. */
export const boardChartSourceError = (
  source: BoardChartSource,
  fields: Record<string, FieldAttributes>
): string | null => {
  if (source.groupBy !== SpecialId.Name) {
    const group = fields[source.groupBy];
    if (!group) {
      return `the group-by field ${source.groupBy} is not in this database`;
    }
    if (!BOARD_CHART_GROUP_TYPES.includes(group.type)) {
      return `a chart cannot group by "${group.name}" (a ${group.type} field)`;
    }
  }
  if (source.aggregate !== 'count') {
    const ids = source.valueFieldIds ?? [];
    if (ids.length === 0) {
      return `${source.aggregate} needs at least one number field to measure`;
    }
    for (const id of ids) {
      const field = fields[id];
      if (!field) {
        return `the value field ${id} is not in this database`;
      }
      if (!BOARD_CHART_MEASURE_TYPES.includes(field.type)) {
        return `"${field.name}" is a ${field.type} field, not a number`;
      }
    }
  }
  return null;
};

interface Acc {
  label: string;
  sums: number[];
  counts: number[];
  records: number;
}

/**
 * The chart table of a database: one row per group, one series per measure,
 * values as plain number strings so the chart pipeline reads them like any
 * typed table. Groups past `limit` fold into "Other".
 */
export const aggregateBoardChartRecords = (
  source: BoardChartSource,
  fields: Record<string, FieldAttributes>,
  records: BoardChartRecord[]
): BoardChartTable => {
  const groupField =
    source.groupBy === SpecialId.Name ? null : (fields[source.groupBy] ?? null);
  const counting = source.aggregate === 'count';
  const measures = counting
    ? []
    : (source.valueFieldIds ?? []).filter((id) => fields[id]);
  const series = counting
    ? ['Records']
    : measures.map((id) => fields[id]!.name);
  const width = Math.max(1, series.length);

  const groups = new Map<string, Acc>();
  for (const record of records) {
    for (const label of groupsOf(record, groupField, source.dateBucket)) {
      let acc = groups.get(label);
      if (!acc) {
        acc = {
          label,
          sums: Array(width).fill(0),
          counts: Array(width).fill(0),
          records: 0,
        };
        groups.set(label, acc);
      }
      acc.records++;
      if (counting) {
        acc.sums[0]! += 1;
        acc.counts[0]! += 1;
      } else {
        measures.forEach((id, i) => {
          const n = numberOf(record, id);
          if (n !== null) {
            acc!.sums[i]! += n;
            acc!.counts[i]! += 1;
          }
        });
      }
    }
  }

  const valueOf = (acc: Acc, i: number) =>
    source.aggregate === 'average'
      ? acc.counts[i]! > 0
        ? acc.sums[i]! / acc.counts[i]!
        : 0
      : acc.sums[i]!;

  // Time reads left to right; categories read biggest first.
  const byLabel =
    source.sort === 'label' ||
    (source.sort === undefined &&
      !!groupField &&
      DATE_TYPES.includes(groupField.type));
  const ordered = [...groups.values()].sort((a, b) =>
    byLabel
      ? a.label.localeCompare(b.label, undefined, { numeric: true })
      : valueOf(b, 0) - valueOf(a, 0)
  );

  const limit = source.limit ?? 20;
  let kept = ordered;
  if (ordered.length > limit) {
    kept = ordered.slice(0, limit - 1);
    const other: Acc = {
      label: 'Other',
      sums: Array(width).fill(0),
      counts: Array(width).fill(0),
      records: 0,
    };
    for (const acc of ordered.slice(limit - 1)) {
      other.records += acc.records;
      acc.sums.forEach((s, i) => {
        other.sums[i]! += s;
        other.counts[i]! += acc.counts[i]!;
      });
    }
    kept.push(other);
  }

  const round = (n: number) => String(Math.round(n * 100) / 100);
  return {
    series,
    rows: kept.map((acc) => ({
      label: acc.label,
      values: series.map((_, i) => round(valueOf(acc, i))),
    })),
    recordCount: records.length,
  };
};
