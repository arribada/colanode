import {
  BoardChart,
  BoardChartTable,
  BoardElement,
  BoardScene,
  BoardVariable,
  BoardVariables,
  createFormulaContext,
  describeFormulaTokens,
  evaluateFormula,
  formatFormulaValue,
  FieldAttributes,
  FormulaContext,
  FormulaToken,
  hasFormulaTokens,
  renderFormulaText,
  resolveBoundBox,
} from '@colanode/core';
import {
  ChartLayout,
  evaluateChart,
  layoutChart,
} from '@colanode/ui/lib/board/chart';

// The canvas side of board variables: which box a bound element really has,
// and what its label says once its {{…}} tokens are computed.

export const formulaContextOf = (
  variables: BoardVariables | undefined
): FormulaContext => createFormulaContext(Object.values(variables ?? {}));

/** Variables in table order (fractional index, then name). */
export const orderedVariables = (
  variables: BoardVariables | undefined
): [string, BoardVariable][] =>
  Object.entries(variables ?? {}).sort(([, a], [, b]) => {
    const ia = a.index ?? '';
    const ib = b.index ?? '';
    if (ia !== ib) {
      return ia < ib ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * The scene with every bound width / height computed. Returns the same
 * object when nothing moved, so it can run on every local edit.
 *
 * The result is what gets persisted, which is safe: a bound height keeps the
 * bottom edge where it was (y + h is unchanged), so writing the computed box
 * back and computing it again gives the same box.
 */
export const resolveSceneBindings = (
  scene: BoardScene,
  ctx: FormulaContext
): BoardScene => {
  let next: BoardScene | null = null;
  for (const [id, el] of Object.entries(scene)) {
    if (!el.bindW && !el.bindH) {
      continue;
    }
    const box = resolveBoundBox(el, el, ctx);
    if (
      !close(box.x, el.x) ||
      !close(box.y, el.y) ||
      !close(box.w, el.w) ||
      !close(box.h, el.h)
    ) {
      next ??= { ...scene };
      next[id] = { ...el, x: box.x, y: box.y, w: box.w, h: box.h };
    }
  }
  return next ?? scene;
};

export interface VariableChip {
  name: string;
  display: string;
  error?: string;
  missing?: boolean;
}

/** What the canvas knows of the database a chart reads. */
export interface BoardChartDbState {
  loading: boolean;
  table?: BoardChartTable;
  error?: string;
  databaseName?: string;
  fields?: Record<string, FieldAttributes>;
}

export interface ElementDisplay {
  /** The element as drawn: labels with their tokens computed. */
  element: BoardElement;
  /** Hover text: each token's formula, result and inputs. */
  title?: string;
  /** For a `variable` element: what its chip shows. */
  variable?: VariableChip;
  /** For a `chart` element: where its marks and labels go. */
  chart?: ChartLayout;
}

const bindingLines = (el: BoardElement, ctx: FormulaContext): string[] => {
  const lines: string[] = [];
  for (const [label, src] of [
    ['Width', el.bindW],
    ['Height', el.bindH],
  ] as const) {
    if (!src?.trim()) {
      continue;
    }
    const r = evaluateFormula(src, ctx.lookup);
    lines.push(
      `${label} = ${src} → ${r.ok ? formatFormulaValue(r.value) : `#${r.error}: ${r.reason}`}`
    );
  }
  return lines;
};

/** What one variable shows on a chip, with its unit. */
export const variableChip = (
  variable: BoardVariable | undefined,
  ctx: FormulaContext
): VariableChip => {
  if (!variable) {
    return { name: 'Deleted variable', display: '—', missing: true };
  }
  const r = ctx.lookup(variable.name);
  if (!r.ok) {
    return { name: variable.name, display: `#${r.error}`, error: r.reason };
  }
  const display = formatFormulaValue(
    r.value,
    variable.unit ? { unit: variable.unit } : {}
  );
  return { name: variable.name, display };
};

export const displayElement = (
  el: BoardElement,
  ctx: FormulaContext,
  variables: BoardVariables | undefined,
  dbTables?: Record<string, BoardChartDbState>
): ElementDisplay => {
  const tokens: FormulaToken[] = [];
  let element = el;

  if (hasFormulaTokens(el.text)) {
    const r = renderFormulaText(el.text!, ctx);
    tokens.push(...r.tokens);
    element = { ...element, text: r.text };
  }
  const label = el.connector?.label;
  if (label && hasFormulaTokens(label)) {
    const r = renderFormulaText(label, ctx);
    tokens.push(...r.tokens);
    element = {
      ...element,
      connector: { ...element.connector, label: r.text },
    };
  }

  const lines = [
    ...(tokens.length > 0 ? [describeFormulaTokens(tokens, ctx)] : []),
    ...bindingLines(el, ctx),
  ];

  if (el.type === 'chart' && el.chart) {
    // A database-fed chart draws the table its database gives; the typed
    // rows stay stored for when the source is removed.
    const db = el.chart.source ? dbTables?.[el.id] : undefined;
    const shown: BoardChart = el.chart.source
      ? {
          ...el.chart,
          series: db?.table?.series ?? [],
          rows: db?.table?.rows ?? [],
        }
      : el.chart;
    const data = evaluateChart(shown, ctx);
    // The hover text is the chart's table: every value, readable without
    // matching colours, and the formulas that failed.
    const table = data.rows.slice(0, 25).map((row) => {
      const cells = row.cells.map((cell, i) =>
        data.series.length > 1
          ? `${data.series[i]} ${cell.display || '—'}`
          : cell.display || '—'
      );
      return `${row.label}: ${cells.join(' · ')}`;
    });
    if (data.rows.length > 25) {
      table.push(`… ${data.rows.length - 25} more rows`);
    }
    const lines = [
      ...(el.chart.title ? [el.chart.title] : []),
      ...(el.chart.source
        ? [
            `From ${db?.databaseName ?? 'a database'}${
              db?.table ? ` · ${db.table.recordCount} records` : ''
            }`,
          ]
        : []),
      ...table,
      ...data.errors.map((e) => `#ERR ${e}`),
    ];
    const layout = layoutChart(shown, data, el);
    if (el.chart.source && layout.empty) {
      const text = db?.error
        ? `⚠ ${db.error}`
        : !db || (db.loading && !db.table)
          ? 'Loading the database…'
          : 'No records to chart yet';
      const max = Math.max(8, Math.floor((el.w - 24) / 6));
      layout.empty.text =
        text.length > max ? `${text.slice(0, max - 1)}…` : text;
    }
    return {
      element,
      chart: layout,
      ...(lines.length > 0 ? { title: lines.join('\n') } : {}),
    };
  }

  if (el.type === 'variable') {
    const variable = el.variableId ? variables?.[el.variableId] : undefined;
    const chip = variableChip(variable, ctx);
    if (variable?.expression) {
      lines.push(`${variable.name} = ${variable.expression}`);
    }
    if (chip.error) {
      lines.push(chip.error);
    }
    if (variable?.note) {
      lines.push(variable.note);
    }
    return {
      element,
      variable: chip,
      ...(lines.length > 0 ? { title: lines.join('\n') } : {}),
    };
  }

  return lines.length > 0 ? { element, title: lines.join('\n') } : { element };
};
