import { describe, expect, it } from 'vitest';

import type { FieldAttributes } from '@colanode/core/registry/nodes/field';

import {
  aggregateBoardChartRecords,
  boardChartSourceError,
  BoardChartRecord,
} from './board-chart-database';

const fields = {
  status: {
    id: 'status',
    type: 'select',
    name: 'Status',
    index: 'a0',
    options: {
      o1: { id: 'o1', name: 'Done', color: 'green', index: 'a0' },
      o2: { id: 'o2', name: 'To do', color: 'gray', index: 'a1' },
    },
  },
  cost: { id: 'cost', type: 'number', name: 'Cost', index: 'a1' },
  hours: { id: 'hours', type: 'number', name: 'Hours', index: 'a2' },
  due: { id: 'due', type: 'date', name: 'Due', index: 'a3' },
  owner: { id: 'owner', type: 'collaborator', name: 'Owner', index: 'a4' },
} as unknown as Record<string, FieldAttributes>;

const rec = (
  status: string | null,
  cost: number | null,
  due?: string,
  hours?: number
): BoardChartRecord => ({
  name: `r-${status}-${cost}`,
  fields: {
    status: status ? { value: status } : undefined,
    cost: cost === null ? undefined : { value: cost },
    hours: hours === undefined ? undefined : { value: hours },
    due: due ? { value: due } : undefined,
  },
  createdAt: '2026-03-02T10:00:00Z',
});

const records = [
  rec('o1', 100, '2026-01-15', 2),
  rec('o1', 50, '2026-01-20', 4),
  rec('o2', 30, '2026-03-01'),
  rec(null, null),
];

describe('aggregateBoardChartRecords', () => {
  it('counts records per option, biggest first, empties included', () => {
    const table = aggregateBoardChartRecords(
      { databaseId: 'db', groupBy: 'status', aggregate: 'count' },
      fields,
      records
    );
    expect(table).toEqual({
      series: ['Records'],
      rows: [
        { label: 'Done', values: ['2'] },
        { label: 'To do', values: ['1'] },
        { label: 'Empty', values: ['1'] },
      ],
      recordCount: 4,
    });
  });

  it('sums and averages several number fields as series', () => {
    const sum = aggregateBoardChartRecords(
      {
        databaseId: 'db',
        groupBy: 'status',
        aggregate: 'sum',
        valueFieldIds: ['cost', 'hours'],
      },
      fields,
      records
    );
    expect(sum.series).toEqual(['Cost', 'Hours']);
    expect(sum.rows[0]).toEqual({ label: 'Done', values: ['150', '6'] });
    const avg = aggregateBoardChartRecords(
      {
        databaseId: 'db',
        groupBy: 'status',
        aggregate: 'average',
        valueFieldIds: ['cost'],
      },
      fields,
      records
    );
    expect(avg.rows.find((r) => r.label === 'Done')!.values).toEqual(['75']);
  });

  it('groups dates by month by default, in time order', () => {
    const table = aggregateBoardChartRecords(
      { databaseId: 'db', groupBy: 'due', aggregate: 'count' },
      fields,
      records
    );
    expect(table.rows.map((r) => r.label)).toEqual([
      '2026-01',
      '2026-03',
      'Empty',
    ]);
    const weeks = aggregateBoardChartRecords(
      {
        databaseId: 'db',
        groupBy: 'due',
        aggregate: 'count',
        dateBucket: 'week',
      },
      fields,
      [rec('o1', 1, '2026-12-31'), rec('o1', 1, '2027-01-01')]
    );
    // Thursday 31 Dec 2026 and Friday 1 Jan 2027 are the same ISO week.
    expect(weeks.rows).toEqual([{ label: '2026-W53', values: ['2'] }]);
  });

  it('folds the groups past the limit into Other', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      name: `n${i}`,
      fields: {},
    }));
    const table = aggregateBoardChartRecords(
      { databaseId: 'db', groupBy: 'name', aggregate: 'count', limit: 3 },
      fields,
      many
    );
    expect(table.rows.map((r) => r.label)).toEqual(['n0', 'n1', 'Other']);
    expect(table.rows[2]!.values).toEqual(['4']);
  });
});

describe('boardChartSourceError', () => {
  it('names what is wrong with a source', () => {
    const base = { databaseId: 'db', aggregate: 'count' as const };
    expect(
      boardChartSourceError({ ...base, groupBy: 'status' }, fields)
    ).toBeNull();
    expect(boardChartSourceError({ ...base, groupBy: 'nope' }, fields)).toMatch(
      /not in this database/
    );
    expect(
      boardChartSourceError({ ...base, groupBy: 'owner' }, fields)
    ).toMatch(/cannot group by "Owner"/);
    expect(
      boardChartSourceError(
        {
          ...base,
          groupBy: 'status',
          aggregate: 'sum',
          valueFieldIds: ['status'],
        },
        fields
      )
    ).toMatch(/"Status" is a select field, not a number/);
    expect(
      boardChartSourceError(
        { ...base, groupBy: 'status', aggregate: 'sum' },
        fields
      )
    ).toMatch(/needs at least one number field/);
  });
});
