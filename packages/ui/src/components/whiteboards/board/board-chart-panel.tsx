// ABOUTME: Side panel that edits a board chart: its kind, title, unit, and the
// ABOUTME: table behind it (labels x series, each cell a formula), CSV import included.
import {
  ChartArea,
  ChartBar,
  ChartColumn,
  ChartColumnStacked,
  ChartLine,
  ChartPie,
  Donut,
  FileUp,
  Plus,
  Variable,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  BoardChart,
  BoardChartKind,
  BoardVariables,
  FormulaContext,
} from '@colanode/core';
import { BoardChartSourceEditor } from '@colanode/ui/components/whiteboards/board/board-chart-source';
import { Cell } from '@colanode/ui/components/whiteboards/board/board-variables';
import { evaluateChart } from '@colanode/ui/lib/board/chart';
import { parseChartCsv } from '@colanode/ui/lib/board/csv';
import {
  BoardChartDbState,
  orderedVariables,
} from '@colanode/ui/lib/board/formulas';
import { cn } from '@colanode/ui/lib/utils';

const KINDS: { kind: BoardChartKind; label: string; Icon: typeof ChartBar }[] =
  [
    { kind: 'bar', label: 'Bars', Icon: ChartColumn },
    { kind: 'stacked', label: 'Stacked bars', Icon: ChartColumnStacked },
    { kind: 'hbar', label: 'Horizontal bars', Icon: ChartBar },
    { kind: 'line', label: 'Lines', Icon: ChartLine },
    { kind: 'area', label: 'Area', Icon: ChartArea },
    { kind: 'pie', label: 'Pie', Icon: ChartPie },
    { kind: 'donut', label: 'Donut', Icon: Donut },
  ];

interface BoardChartPanelProps {
  chart: BoardChart;
  ctx: FormulaContext;
  variables: BoardVariables | undefined;
  canEdit: boolean;
  onChange: (chart: BoardChart) => void;
  onClose: () => void;
  // What the canvas has loaded of the database a chart reads.
  dbState?: BoardChartDbState;
}

const isPlainNumber = (src: string) =>
  /^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/.test(src);

export const BoardChartPanel = ({
  chart,
  ctx,
  variables,
  canEdit,
  onChange,
  onClose,
  dbState,
}: BoardChartPanelProps) => {
  // Where the numbers come from. Switching to the database does not save
  // anything until one is picked; switching back drops the source and the
  // typed table, kept all along, is drawn again.
  const [fromDatabase, setFromDatabase] = useState(!!chart.source);
  const fileRef = useRef<HTMLInputElement>(null);
  const [varsOpen, setVarsOpen] = useState(false);
  const data = evaluateChart(chart, ctx);
  const series = data.series;
  const isPie = chart.kind === 'pie' || chart.kind === 'donut';

  const update = (patch: Partial<BoardChart>) =>
    onChange({ ...chart, ...patch });

  const setCell = (ri: number, si: number, value: string) =>
    update({
      rows: chart.rows.map((row, i) => {
        if (i !== ri) {
          return row;
        }
        const values = [...row.values];
        while (values.length <= si) {
          values.push('');
        }
        values[si] = value.trim();
        return { ...row, values };
      }),
    });

  const addRow = (label = `Row ${chart.rows.length + 1}`, first = '') =>
    update({
      rows: [
        ...chart.rows,
        { label, values: series.map((_, i) => (i === 0 ? first : '')) },
      ],
      ...(chart.series.length === 0 ? { series } : {}),
    });

  const addSeries = () =>
    update({
      series: [...series, `Series ${series.length + 1}`],
      rows: chart.rows.map((row) => ({ ...row, values: [...row.values, ''] })),
    });

  const removeSeries = (si: number) =>
    update({
      series: series.filter((_, i) => i !== si),
      rows: chart.rows.map((row) => ({
        ...row,
        values: row.values.filter((_, i) => i !== si),
      })),
    });

  const importCsv = async (file: File) => {
    const table = parseChartCsv(await file.text());
    if (!table) {
      toast('That file has no rows to chart');
      return;
    }
    update(table);
    toast(`Imported ${table.rows.length} rows × ${table.series.length} series`);
  };

  const vars = orderedVariables(variables);

  return (
    <div className="pointer-events-auto absolute right-3 top-20 z-30 flex max-h-[75vh] w-[32rem] max-w-[calc(100vw-1.5rem)] flex-col rounded-lg border border-border bg-background/95 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-xs font-medium">Chart</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chart"
          className="rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          ✕
        </button>
      </div>

      <div className="flex flex-col gap-2 overflow-y-auto p-3">
        <div className="flex flex-wrap items-center gap-1">
          {KINDS.map(({ kind, label, Icon }) => (
            <button
              key={kind}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={chart.kind === kind}
              disabled={!canEdit}
              onClick={() => update({ kind })}
              className={cn(
                'rounded-md p-1.5 hover:bg-accent disabled:pointer-events-none',
                chart.kind === kind && 'bg-primary/10 text-primary'
              )}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_5rem_4rem] gap-1.5 text-xs">
          <div className="flex flex-col gap-0.5">
            <span className="text-muted-foreground">Title</span>
            <Cell
              label="Title"
              value={chart.title ?? ''}
              disabled={!canEdit}
              placeholder="Chart title"
              onCommit={(title) => update({ title: title.trim() || undefined })}
              className="border-border"
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-muted-foreground">Unit</span>
            <Cell
              label="Unit"
              value={chart.unit ?? ''}
              disabled={!canEdit}
              placeholder="£, k£, %"
              onCommit={(unit) => update({ unit: unit.trim() || undefined })}
              className="border-border"
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-muted-foreground">Decimals</span>
            <Cell
              label="Decimals"
              value={chart.decimals === undefined ? '' : String(chart.decimals)}
              disabled={!canEdit}
              placeholder="auto"
              validate={(v) =>
                v.trim() === '' || /^(10|\d)$/.test(v.trim())
                  ? null
                  : 'A whole number from 0 to 10'
              }
              onCommit={(v) =>
                update({
                  decimals: v.trim() === '' ? undefined : Number(v.trim()),
                })
              }
              className="border-border"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={chart.valueLabels !== false}
            disabled={!canEdit}
            onChange={(e) =>
              update({ valueLabels: e.target.checked ? undefined : false })
            }
            className="accent-primary"
          />
          Show values on the chart
        </label>

        <div
          role="radiogroup"
          aria-label="Data source"
          className="flex rounded-md border border-border p-0.5 text-xs"
        >
          {(
            [
              [false, 'Typed table'],
              [true, 'Wiki database'],
            ] as const
          ).map(([db, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={fromDatabase === db}
              disabled={!canEdit}
              onClick={() => {
                setFromDatabase(db);
                if (!db && chart.source) {
                  const next: BoardChart = { ...chart };
                  delete next.source;
                  onChange(next);
                }
              }}
              className={cn(
                'flex-1 rounded px-2 py-1 disabled:opacity-60',
                fromDatabase === db
                  ? 'bg-accent font-medium'
                  : 'text-muted-foreground hover:bg-accent/50'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {fromDatabase ? (
          <BoardChartSourceEditor
            chart={chart}
            dbState={dbState}
            canEdit={canEdit}
            onChange={onChange}
          />
        ) : (
          <>
            {isPie && series.length > 1 && (
              <p className="text-[11px] text-muted-foreground">
                A pie shows the first series only ({series[0]}).
              </p>
            )}

            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/40">
                    <th className="min-w-28 px-1 py-1 text-left font-medium text-muted-foreground">
                      Label
                    </th>
                    {series.map((name, si) => (
                      <th key={si} className="min-w-28 px-1 py-1 text-left">
                        <div className="flex items-center gap-0.5">
                          <Cell
                            label={`Series ${si + 1} name`}
                            value={name}
                            disabled={!canEdit}
                            onCommit={(v) =>
                              update({
                                series: series.map((s, i) =>
                                  i === si ? v.trim() || s : s
                                ),
                              })
                            }
                            className="flex-1 font-medium"
                          />
                          {canEdit && series.length > 1 && (
                            <button
                              type="button"
                              title="Remove this series"
                              aria-label={`Remove ${name}`}
                              onClick={() => removeSeries(si)}
                              className="rounded p-0.5 text-muted-foreground hover:text-red-600"
                            >
                              <X className="size-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                    {canEdit && (
                      <th className="w-7 px-1">
                        <button
                          type="button"
                          title="Add a series (a column)"
                          aria-label="Add a series"
                          onClick={addSeries}
                          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {chart.rows.map((row, ri) => (
                    <tr key={ri} className="border-t border-border">
                      <td className="px-1 py-0.5">
                        <Cell
                          label={`Row ${ri + 1} label`}
                          value={row.label}
                          disabled={!canEdit}
                          onCommit={(label) =>
                            update({
                              rows: chart.rows.map((r, i) =>
                                i === ri ? { ...r, label: label.trim() } : r
                              ),
                            })
                          }
                          className="w-full"
                        />
                      </td>
                      {series.map((_, si) => {
                        const src = row.values[si] ?? '';
                        const cell = data.rows[ri]?.cells[si];
                        return (
                          <td key={si} className="px-1 py-0.5 align-top">
                            <Cell
                              label={`${row.label} ${series[si]}`}
                              value={src}
                              disabled={!canEdit}
                              placeholder="0"
                              onCommit={(v) => setCell(ri, si, v)}
                              className={cn(
                                'w-full font-mono',
                                cell?.error && 'border-red-500'
                              )}
                            />
                            {cell?.error ? (
                              <span
                                className="block truncate px-1.5 text-[10px] text-red-600"
                                title={cell.error}
                              >
                                {cell.error}
                              </span>
                            ) : (
                              src &&
                              !isPlainNumber(src) && (
                                <span className="block truncate px-1.5 text-[10px] text-muted-foreground">
                                  = {cell?.display}
                                </span>
                              )
                            )}
                          </td>
                        );
                      })}
                      {canEdit && (
                        <td className="px-1 align-top">
                          <button
                            type="button"
                            title="Remove this row"
                            aria-label={`Remove ${row.label}`}
                            onClick={() =>
                              update({
                                rows: chart.rows.filter((_, i) => i !== ri),
                              })
                            }
                            className="mt-1 rounded p-0.5 text-muted-foreground hover:text-red-600"
                          >
                            <X className="size-3" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => addRow()}
                  className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
                >
                  <Plus className="size-3.5" /> Row
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setVarsOpen((o) => !o)}
                    disabled={vars.length === 0}
                    title={
                      vars.length === 0
                        ? 'This board has no variables yet'
                        : 'Add rows that read board variables'
                    }
                    className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent disabled:opacity-50"
                  >
                    <Variable className="size-3.5" /> From variables
                  </button>
                  {varsOpen && (
                    <div className="absolute left-0 top-full z-10 mt-1 max-h-56 w-56 overflow-y-auto rounded-md border border-border bg-background p-1 shadow-lg">
                      {vars.map(([id, v]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            addRow(v.name, v.name);
                            setVarsOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent"
                        >
                          <span className="truncate font-mono">{v.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  title="Replace the table with a CSV file: first row = series, first column = labels"
                  className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
                >
                  <FileUp className="size-3.5" /> Import CSV
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      void importCsv(file);
                    }
                  }}
                />
              </div>
            )}

            <p className="text-[10px] leading-snug text-muted-foreground">
              A cell takes a number, a percentage or a formula over the board
              variables (units * price), so the chart follows them. CSV: first
              row = series names, first column = labels; ; and , files both
              work.
            </p>
          </>
        )}
      </div>
    </div>
  );
};
