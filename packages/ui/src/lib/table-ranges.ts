// ABOUTME: The cell selection of a database table: several rectangles at once
// ABOUTME: (cells, whole rows, whole columns) and what copy, paste and clear do with them.
import { FieldValue } from '@colanode/core';
import { parseNumberLoose } from '@colanode/ui/editor/views/table-sort';

// The name of a record is not a field, but it is the first column of the
// table and people select it like any other. It gets a column number of its
// own, in front of the fields, which are numbered from 0.
export const NAME_COL = -1;
export const NAME_TYPE = 'name';

export interface CellPos {
  row: number;
  col: number;
}

// A rectangle, kept as the cell where it was started and the cell it was
// dragged to: extending it later moves the second and leaves the first.
export interface CellRange {
  anchor: CellPos;
  focus: CellPos;
}

// How a press changes the selection: start over, add a rectangle to the
// ones already there, or stretch the last one.
export type RangeMode = 'replace' | 'add' | 'extend';

export interface TableSize {
  rowCount: number;
  colCount: number;
}

export const rangeBounds = (range: CellRange) => ({
  r0: Math.min(range.anchor.row, range.focus.row),
  r1: Math.max(range.anchor.row, range.focus.row),
  c0: Math.min(range.anchor.col, range.focus.col),
  c1: Math.max(range.anchor.col, range.focus.col),
});

export const isCellInRanges = (
  ranges: readonly CellRange[],
  row: number,
  col: number
): boolean =>
  ranges.some((range) => {
    const { r0, r1, c0, c1 } = rangeBounds(range);
    return row >= r0 && row <= r1 && col >= c0 && col <= c1;
  });

const withLast = (
  ranges: readonly CellRange[],
  build: (last: CellRange) => CellRange
): CellRange[] => {
  const last = ranges[ranges.length - 1];
  return last ? [...ranges.slice(0, -1), build(last)] : [];
};

const place = (
  ranges: readonly CellRange[],
  fresh: CellRange,
  mode: RangeMode
): CellRange[] => (mode === 'add' ? [...ranges, fresh] : [fresh]);

// A press on a cell.
export const pressCell = (
  ranges: readonly CellRange[],
  pos: CellPos,
  mode: RangeMode
): CellRange[] => {
  if (mode === 'extend' && ranges.length > 0) {
    return withLast(ranges, (last) => ({ anchor: last.anchor, focus: pos }));
  }

  return place(ranges, { anchor: pos, focus: pos }, mode);
};

// The pointer moved over another cell while the button is still down.
export const dragToCell = (
  ranges: readonly CellRange[],
  pos: CellPos
): CellRange[] =>
  withLast(ranges, (last) => ({ anchor: last.anchor, focus: pos }));

// A press on a column header: the whole column, top to bottom. Extending
// takes every column between the last one pressed and this one.
export const pressColumn = (
  ranges: readonly CellRange[],
  col: number,
  size: TableSize,
  mode: RangeMode
): CellRange[] => {
  if (size.rowCount <= 0) {
    return [...ranges];
  }

  const bottom = size.rowCount - 1;
  if (mode === 'extend' && ranges.length > 0) {
    return withLast(ranges, (last) => ({
      anchor: { row: 0, col: last.anchor.col },
      focus: { row: bottom, col },
    }));
  }

  return place(
    ranges,
    { anchor: { row: 0, col }, focus: { row: bottom, col } },
    mode
  );
};

// A press on the number in front of a row: the whole row, name included.
export const pressRow = (
  ranges: readonly CellRange[],
  row: number,
  size: TableSize,
  mode: RangeMode
): CellRange[] => {
  const right = size.colCount - 1;
  if (mode === 'extend' && ranges.length > 0) {
    return withLast(ranges, (last) => ({
      anchor: { row: last.anchor.row, col: NAME_COL },
      focus: { row, col: right },
    }));
  }

  return place(
    ranges,
    { anchor: { row, col: NAME_COL }, focus: { row, col: right } },
    mode
  );
};

// The selection seen as one grid: the rows and the columns that hold at least
// one selected cell, in order, and which crossings are selected. Two blocks
// far apart come out side by side, the way a spreadsheet copies them.
export interface SelectionGrid {
  rows: number[];
  cols: number[];
  count: number;
  has: (row: number, col: number) => boolean;
}

export const selectionGrid = (
  ranges: readonly CellRange[],
  size: TableSize
): SelectionGrid => {
  const cells = new Set<string>();
  const rows = new Set<number>();
  const cols = new Set<number>();

  for (const range of ranges) {
    const { r0, r1, c0, c1 } = rangeBounds(range);
    const top = Math.max(r0, 0);
    const bottom = Math.min(r1, size.rowCount - 1);
    const left = Math.max(c0, NAME_COL);
    const right = Math.min(c1, size.colCount - 1);
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        cells.add(`${row}:${col}`);
        rows.add(row);
        cols.add(col);
      }
    }
  }

  const ascending = (a: number, b: number) => a - b;
  return {
    rows: Array.from(rows).sort(ascending),
    cols: Array.from(cols).sort(ascending),
    count: cells.size,
    has: (row, col) => cells.has(`${row}:${col}`),
  };
};

// ---------------------------------------------------------------- values

export const cellToText = (value: FieldValue | undefined): string => {
  if (value === undefined) {
    return '';
  }

  const inner = (value as { value?: unknown }).value;
  if (inner === null || inner === undefined) {
    return '';
  }

  return typeof inner === 'object' ? JSON.stringify(inner) : String(inner);
};

// A clipboard text as a grid of strings: rows on new lines (CRLF tolerated),
// columns on tabs; one trailing new line is ignored.
export const normalizeNewLines = (text: string): string =>
  text.replace(/\r\n?/g, '\n');

export const parseTsv = (text: string): string[][] =>
  normalizeNewLines(text)
    .replace(/\n$/, '')
    .split('\n')
    .map((line) => line.split('\t'));

// One pasted string as the value of a field of this type. `undefined` empties
// the cell; 'skip' leaves it alone, for the kinds a plain string cannot be
// turned into without guessing (dates, selects, relations, ...).
export const coerceCell = (
  raw: string,
  type: string
): FieldValue | undefined | 'skip' => {
  const trimmed = raw.trim();
  switch (type) {
    case 'number': {
      if (trimmed === '') {
        return undefined;
      }
      const parsed = parseNumberLoose(trimmed);
      return parsed !== null ? { type: 'number', value: parsed } : 'skip';
    }
    case 'text':
      return trimmed === '' ? undefined : { type: 'text', value: trimmed };
    case 'email':
    case 'phone':
    case 'url':
      return trimmed === '' ? undefined : { type: 'string', value: trimmed };
    default:
      return 'skip';
  }
};

// What a cell says to someone reading it outside the wiki. A select holds the
// id of its option, which means nothing in a spreadsheet: its name is given
// instead. The id stays what is pasted back inside the table.
export const cellToDisplayText = (
  value: FieldValue | undefined,
  column: ColumnInfo | undefined
): string => {
  const names = column?.optionNames;
  const inner = (value as { value?: unknown } | undefined)?.value;
  if (!names || inner === null || inner === undefined) {
    return cellToText(value);
  }

  if (Array.isArray(inner)) {
    return inner.map((id) => names[String(id)] ?? String(id)).join(', ');
  }

  return typeof inner === 'string'
    ? (names[inner] ?? inner)
    : cellToText(value);
};

// ---------------------------------------------------------------- edits

// What a table needs to know of a field column to write into it.
export interface ColumnInfo {
  fieldId: string;
  type: string;
  // For a select or a multi-select: the name of each option, by id.
  optionNames?: Record<string, string>;
}

export type CellEdit =
  | { kind: 'name'; text: string }
  | { kind: 'field'; fieldId: string; value: FieldValue | undefined };

// row number -> what to write in that row. One entry per row, so a row is
// written in a single change rather than cell by cell.
export type RowEdits = Map<number, CellEdit[]>;

const push = (edits: RowEdits, row: number, edit: CellEdit) => {
  const list = edits.get(row);
  if (list) {
    list.push(edit);
  } else {
    edits.set(row, [edit]);
  }
};

// Emptying every selected cell. Columns the table computes by itself are left
// out: there is nothing in them to remove.
export const clearEdits = (
  grid: SelectionGrid,
  columns: readonly ColumnInfo[],
  computedTypes: ReadonlySet<string>
): RowEdits => {
  const edits: RowEdits = new Map();
  for (const row of grid.rows) {
    for (const col of grid.cols) {
      if (!grid.has(row, col)) {
        continue;
      }

      if (col === NAME_COL) {
        push(edits, row, { kind: 'name', text: '' });
        continue;
      }

      const column = columns[col];
      if (!column || computedTypes.has(column.type)) {
        continue;
      }

      push(edits, row, {
        kind: 'field',
        fieldId: column.fieldId,
        value: undefined,
      });
    }
  }

  return edits;
};

// What a copy keeps: the values of the selection as one grid, the kind of
// each of its columns, and which crossings were really selected (a hole is
// not an empty cell, and pasting must not empty what lies under it).
export interface CopiedCells {
  values: (FieldValue | undefined)[][];
  mask: boolean[][];
  types: string[];
  tsv: string;
}

export const copyCells = (
  grid: SelectionGrid,
  columns: readonly ColumnInfo[],
  read: (row: number, col: number) => FieldValue | undefined
): CopiedCells => {
  const types = grid.cols.map((col) =>
    col === NAME_COL ? NAME_TYPE : (columns[col]?.type ?? '')
  );
  const values: (FieldValue | undefined)[][] = [];
  const mask: boolean[][] = [];
  const lines: string[] = [];

  for (const row of grid.rows) {
    const rowValues: (FieldValue | undefined)[] = [];
    const rowMask: boolean[] = [];
    const texts: string[] = [];
    for (const col of grid.cols) {
      const selected = grid.has(row, col);
      const value = selected ? read(row, col) : undefined;
      rowValues.push(value);
      rowMask.push(selected);
      texts.push(
        cellToDisplayText(value, col === NAME_COL ? undefined : columns[col])
      );
    }
    values.push(rowValues);
    mask.push(rowMask);
    lines.push(texts.join('\t'));
  }

  return { values, mask, types, tsv: lines.join('\n') };
};

const editFromText = (
  raw: string,
  col: number,
  columns: readonly ColumnInfo[]
): CellEdit | null => {
  if (col === NAME_COL) {
    return { kind: 'name', text: raw.trim() };
  }

  const column = columns[col];
  if (!column) {
    return null;
  }

  const value = coerceCell(raw, column.type);
  return value === 'skip'
    ? null
    : { kind: 'field', fieldId: column.fieldId, value };
};

// Pasting a grid of plain strings (from a spreadsheet, another app) with its
// top-left corner on `start`. What falls outside the table is dropped.
export const pasteTextEdits = (
  text: readonly (readonly string[])[],
  start: CellPos,
  columns: readonly ColumnInfo[],
  size: TableSize
): RowEdits => {
  const edits: RowEdits = new Map();
  text.forEach((line, i) => {
    const row = start.row + i;
    if (row < 0 || row >= size.rowCount) {
      return;
    }

    line.forEach((raw, j) => {
      const edit = editFromText(raw, start.col + j, columns);
      if (edit) {
        push(edits, row, edit);
      }
    });
  });

  return edits;
};

// Pasting what this table copied. A value goes as it is into a column of the
// same kind, which is what keeps a select or a date intact; into a column of
// another kind it goes as its text, when that kind can take a text.
export const pasteCopiedEdits = (
  copied: CopiedCells,
  start: CellPos,
  columns: readonly ColumnInfo[],
  size: TableSize
): RowEdits => {
  const edits: RowEdits = new Map();
  copied.values.forEach((line, i) => {
    const row = start.row + i;
    if (row < 0 || row >= size.rowCount) {
      return;
    }

    line.forEach((value, j) => {
      if (!copied.mask[i]?.[j]) {
        return;
      }

      const col = start.col + j;
      const column = col === NAME_COL ? null : columns[col];
      if (column && column.type === copied.types[j]) {
        push(edits, row, {
          kind: 'field',
          fieldId: column.fieldId,
          value:
            value === undefined ? undefined : JSON.parse(JSON.stringify(value)),
        });
        return;
      }

      const edit = editFromText(cellToText(value), col, columns);
      if (edit) {
        push(edits, row, edit);
      }
    });
  });

  return edits;
};
