// ABOUTME: Computes the table behind a board chart (each cell a formula over the
// ABOUTME: board variables). Shared by the canvas and the server's MCP tools.
import {
  evaluateFormula,
  formatFormulaValue,
  FormulaContext,
  FormulaFormat,
  formulaSyntaxError,
} from '@colanode/core/lib/board-formula';
import type { BoardChart } from '@colanode/core/registry/nodes/whiteboard';

export interface BoardChartCell {
  value: number | null;
  display: string;
  error?: string;
}

export interface BoardChartData {
  series: string[];
  rows: { label: string; cells: BoardChartCell[] }[];
  errors: string[];
}

export const boardChartFormat = (chart: BoardChart): FormulaFormat => ({
  ...(chart.unit ? { unit: chart.unit } : {}),
  ...(chart.decimals !== undefined ? { decimals: chart.decimals } : {}),
});

/** Every cell computed. A cell that fails or is not a number is left out. */
export const evaluateBoardChart = (
  chart: BoardChart,
  ctx: FormulaContext
): BoardChartData => {
  const format = boardChartFormat(chart);
  const series = chart.series.length > 0 ? chart.series : ['Value'];
  const errors: string[] = [];
  const rows = chart.rows.map((row) => ({
    label: row.label,
    cells: series.map((name, i): BoardChartCell => {
      const src = (row.values[i] ?? '').trim();
      if (src === '') {
        return { value: null, display: '' };
      }
      const r = evaluateFormula(src, ctx.lookup);
      if (!r.ok) {
        errors.push(`${row.label} · ${name}: ${r.reason}`);
        return { value: null, display: '#ERR', error: r.reason };
      }
      if (typeof r.value !== 'number') {
        const reason = `"${src}" is not a number`;
        errors.push(`${row.label} · ${name}: ${reason}`);
        return { value: null, display: '#ERR', error: reason };
      }
      return { value: r.value, display: formatFormulaValue(r.value, format) };
    }),
  }));
  return { series, rows, errors };
};

/** The cells that do not parse, one line each naming the row and series. */
export const boardChartSyntaxErrors = (chart: BoardChart): string[] => {
  const series = chart.series.length > 0 ? chart.series : ['Value'];
  const errors: string[] = [];
  chart.rows.forEach((row) => {
    row.values.forEach((src, i) => {
      if (src.trim() === '') {
        return;
      }
      const error = formulaSyntaxError(src);
      if (error) {
        errors.push(
          `${row.label} · ${series[i] ?? `column ${i + 1}`}: ${error}`
        );
      }
    });
  });
  return errors;
};
