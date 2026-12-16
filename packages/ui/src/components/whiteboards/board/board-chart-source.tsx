// ABOUTME: The "Wiki database" side of a chart's panel: which database, how its
// ABOUTME: records are grouped and measured, and a preview of the table it gives.
import { LocalDatabaseNode } from '@colanode/client/types';
import {
  BOARD_CHART_GROUP_TYPES,
  BOARD_CHART_MEASURE_TYPES,
  BoardChart,
  BoardChartSource,
  compareString,
  SpecialId,
} from '@colanode/core';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { useLiveQuery } from '@colanode/ui/hooks/use-live-query';
import type { BoardChartDbState } from '@colanode/ui/lib/board/formulas';

const SELECT_CLASS =
  'w-full rounded-md border border-border bg-background px-1.5 py-1 text-xs outline-none focus:border-primary disabled:opacity-60';

const DATE_TYPES = ['date', 'created_at', 'updated_at'];

interface BoardChartSourceEditorProps {
  chart: BoardChart;
  dbState: BoardChartDbState | undefined;
  canEdit: boolean;
  onChange: (chart: BoardChart) => void;
}

export const BoardChartSourceEditor = ({
  chart,
  dbState,
  canEdit,
  onChange,
}: BoardChartSourceEditorProps) => {
  const workspace = useWorkspace();
  const databasesQuery = useLiveQuery({
    type: 'node.list',
    userId: workspace.userId,
    filters: [{ field: ['type'], operator: 'eq', value: 'database' }],
    sorts: [],
  });
  const databases = (databasesQuery.data ?? [])
    .filter((node): node is LocalDatabaseNode => node.type === 'database')
    .sort((a, b) => a.name.localeCompare(b.name));

  const source = chart.source;
  const database = databases.find((d) => d.id === source?.databaseId);
  const fields = Object.values(database?.fields ?? dbState?.fields ?? {}).sort(
    (a, b) => compareString(a.index, b.index)
  );
  const groupable = fields.filter((f) =>
    BOARD_CHART_GROUP_TYPES.includes(f.type)
  );
  const measurable = fields.filter((f) =>
    BOARD_CHART_MEASURE_TYPES.includes(f.type)
  );
  const groupField = fields.find((f) => f.id === source?.groupBy);

  const setSource = (patch: Partial<BoardChartSource>) => {
    if (!source) {
      return;
    }
    const next: BoardChartSource = { ...source, ...patch };
    for (const key of Object.keys(patch) as (keyof BoardChartSource)[]) {
      if (patch[key] === undefined) {
        delete next[key];
      }
    }
    onChange({ ...chart, source: next });
  };

  // A new source starts on the first select field: status-like fields are
  // what people chart first, and a count needs nothing else.
  const pickDatabase = (databaseId: string) => {
    const picked = databases.find((d) => d.id === databaseId);
    const list = Object.values(picked?.fields ?? {}).sort((a, b) =>
      compareString(a.index, b.index)
    );
    const first =
      list.find((f) => f.type === 'select') ??
      list.find((f) => BOARD_CHART_GROUP_TYPES.includes(f.type));
    onChange({
      ...chart,
      source: {
        databaseId,
        groupBy: first?.id ?? SpecialId.Name,
        aggregate: 'count',
      },
    });
  };

  const table = dbState?.table;

  return (
    <div className="flex flex-col gap-2 text-xs">
      <label className="flex flex-col gap-0.5">
        <span className="text-muted-foreground">Database</span>
        <select
          className={SELECT_CLASS}
          value={source?.databaseId ?? ''}
          disabled={!canEdit}
          onChange={(e) => pickDatabase(e.target.value)}
        >
          <option value="" disabled>
            {databases.length === 0
              ? 'Loading databases…'
              : 'Choose a database…'}
          </option>
          {databases.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name || 'Untitled'}
            </option>
          ))}
          {source && !database && (
            <option value={source.databaseId}>
              {dbState?.databaseName ?? 'This database'}
            </option>
          )}
        </select>
      </label>

      {source && (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-muted-foreground">Group by</span>
              <select
                className={SELECT_CLASS}
                value={source.groupBy}
                disabled={!canEdit}
                onChange={(e) =>
                  setSource({ groupBy: e.target.value, dateBucket: undefined })
                }
              >
                <option value={SpecialId.Name}>Name</option>
                {groupable.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            {groupField && DATE_TYPES.includes(groupField.type) ? (
              <label className="flex flex-col gap-0.5">
                <span className="text-muted-foreground">Dates by</span>
                <select
                  className={SELECT_CLASS}
                  value={source.dateBucket ?? 'month'}
                  disabled={!canEdit}
                  onChange={(e) =>
                    setSource({
                      dateBucket: e.target
                        .value as BoardChartSource['dateBucket'],
                    })
                  }
                >
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </select>
              </label>
            ) : (
              <span />
            )}
            <label className="flex flex-col gap-0.5">
              <span className="text-muted-foreground">Measure</span>
              <select
                className={SELECT_CLASS}
                value={source.aggregate}
                disabled={!canEdit}
                onChange={(e) => {
                  const aggregate = e.target
                    .value as BoardChartSource['aggregate'];
                  setSource({
                    aggregate,
                    valueFieldIds:
                      aggregate === 'count'
                        ? undefined
                        : source.valueFieldIds?.length
                          ? source.valueFieldIds
                          : measurable[0]
                            ? [measurable[0].id]
                            : undefined,
                  });
                }}
              >
                <option value="count">Count of records</option>
                <option value="sum" disabled={measurable.length === 0}>
                  Sum of…
                </option>
                <option value="average" disabled={measurable.length === 0}>
                  Average of…
                </option>
              </select>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-muted-foreground">Order</span>
              <select
                className={SELECT_CLASS}
                value={source.sort ?? ''}
                disabled={!canEdit}
                onChange={(e) =>
                  setSource({
                    sort: (e.target.value || undefined) as
                      BoardChartSource['sort'] | undefined,
                  })
                }
              >
                <option value="">Automatic</option>
                <option value="value">Biggest first</option>
                <option value="label">By label</option>
              </select>
            </label>
          </div>

          {source.aggregate !== 'count' && (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-0.5 text-muted-foreground">
                Number fields (one series each)
              </legend>
              {measurable.map((f) => {
                const checked = source.valueFieldIds?.includes(f.id) ?? false;
                return (
                  <label key={f.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="accent-primary"
                      checked={checked}
                      disabled={!canEdit}
                      onChange={() =>
                        setSource({
                          valueFieldIds: checked
                            ? (source.valueFieldIds ?? []).filter(
                                (id) => id !== f.id
                              )
                            : [...(source.valueFieldIds ?? []), f.id],
                        })
                      }
                    />
                    {f.name}
                  </label>
                );
              })}
            </fieldset>
          )}

          <label className="flex items-center gap-2">
            <span className="text-muted-foreground">Show at most</span>
            <select
              className={`${SELECT_CLASS} w-20`}
              value={String(source.limit ?? 20)}
              disabled={!canEdit}
              onChange={(e) => setSource({ limit: Number(e.target.value) })}
            >
              {[5, 10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="text-muted-foreground">
              groups, the rest in Other
            </span>
          </label>

          {dbState?.error ? (
            <p className="text-red-600">⚠ {dbState.error}</p>
          ) : table ? (
            <div className="rounded-md border border-border">
              <p className="border-b border-border bg-muted/40 px-2 py-1 text-muted-foreground">
                {table.recordCount} records · {table.rows.length} groups
                {dbState?.loading ? ' · still loading…' : ''}
              </p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="px-2 py-0.5 font-medium">Group</th>
                    {table.series.map((s) => (
                      <th
                        key={s}
                        className="px-2 py-0.5 text-right font-medium"
                      >
                        {s}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.slice(0, 12).map((row) => (
                    <tr key={row.label} className="border-t border-border">
                      <td className="max-w-40 truncate px-2 py-0.5">
                        {row.label}
                      </td>
                      {row.values.map((v, i) => (
                        <td
                          key={i}
                          className="px-2 py-0.5 text-right tabular-nums"
                        >
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {table.rows.length > 12 && (
                <p className="px-2 py-1 text-muted-foreground">
                  … {table.rows.length - 12} more groups
                </p>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground">Loading the database…</p>
          )}

          {canEdit && table && table.rows.length > 0 && (
            <button
              type="button"
              title="Keep today's numbers as a typed table and stop reading the database"
              onClick={() => {
                const next: BoardChart = {
                  ...chart,
                  series: table.series,
                  rows: table.rows,
                };
                delete next.source;
                onChange(next);
              }}
              className="self-start rounded-md border border-border px-2 py-1 hover:bg-accent"
            >
              Copy into a typed table
            </button>
          )}
        </>
      )}

      <p className="text-[10px] leading-snug text-muted-foreground">
        The chart follows the database as records change. Relations and people
        cannot be grouped on yet, and the database&apos;s view filters do not
        apply.
      </p>
    </div>
  );
};
