// ABOUTME: Reads a CSV file into a board chart's table: first row = series names,
// ABOUTME: first column = row labels. Handles quotes, ; or tab files and decimal commas.
import { BoardChart } from '@colanode/core';

/** The delimiter that splits the header line into the most columns. */
const detectDelimiter = (firstLine: string): string => {
  const candidates = [',', ';', '\t'];
  let best = ',';
  let bestCount = -1;
  for (const d of candidates) {
    const count = splitLine(firstLine, d).length;
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
};

const splitLine = (line: string, delimiter: string): string[] => {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === delimiter) {
      cells.push(cell);
      cell = '';
    } else {
      cell += c;
    }
  }
  cells.push(cell);
  return cells.map((s) => s.trim());
};

/**
 * A cell as a chart formula. Spreadsheet exports write "1 250,5", "€12",
 * "30 %"; those become 1250.5, 12 and 30%. Anything else is kept as typed
 * (a formula, or text the chart will report as not a number).
 */
export const csvCellToFormula = (raw: string, delimiter: string): string => {
  const s = raw.trim();
  if (s === '') {
    return '';
  }
  let v = s.replace(/^[£$€¥]\s*/, '').replace(/\s*[£$€¥]$/, '');
  v = v.replace(/[\s\u00a0\u202f]/g, '');
  const percent = v.endsWith('%');
  if (percent) {
    v = v.slice(0, -1);
  }
  // In a ; or tab file the comma is the decimal mark (French, German
  // exports); in a , file it can only be a thousands separator inside quotes.
  v =
    delimiter === ','
      ? v.replace(/,/g, '')
      : v.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(v)) {
    return percent ? `${v}%` : v;
  }
  return s;
};

/** The table of a CSV text, ready for a chart; null when there is no data. */
export const parseChartCsv = (
  text: string
): Pick<BoardChart, 'series' | 'rows'> | null => {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '');
  if (lines.length === 0) {
    return null;
  }
  const delimiter = detectDelimiter(lines[0]!);
  const table = lines.map((l) => splitLine(l, delimiter));
  const header = table[0]!;
  const width = Math.max(...table.map((r) => r.length));
  if (width < 2) {
    // One column: values only, labelled by their position.
    return {
      series: [header[0] || 'Value'],
      rows: table.slice(1).map((r, i) => ({
        label: String(i + 1),
        values: [csvCellToFormula(r[0] ?? '', delimiter)],
      })),
    };
  }
  const series = Array.from(
    { length: width - 1 },
    (_, i) => header[i + 1] || `Series ${i + 1}`
  );
  const rows = table.slice(1).map((r) => ({
    label: r[0] ?? '',
    values: series.map((_, i) => csvCellToFormula(r[i + 1] ?? '', delimiter)),
  }));
  return rows.length > 0 ? { series, rows } : null;
};
