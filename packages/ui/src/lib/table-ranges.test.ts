import { describe, expect, it } from 'vitest';

import { FieldValue } from '@colanode/core';
import {
  CellRange,
  ColumnInfo,
  NAME_COL,
  clearEdits,
  coerceCell,
  copyCells,
  dragToCell,
  isCellInRanges,
  parseTsv,
  pasteCopiedEdits,
  pasteTextEdits,
  pressCell,
  pressColumn,
  pressRow,
  selectionGrid,
} from '@colanode/ui/lib/table-ranges';

const range = (r0: number, c0: number, r1: number, c1: number): CellRange => ({
  anchor: { row: r0, col: c0 },
  focus: { row: r1, col: c1 },
});

// A table of 5 rows with the name and three fields: text, number, select.
const size = { rowCount: 5, colCount: 3 };
const columns: ColumnInfo[] = [
  { fieldId: 'f-text', type: 'text' },
  { fieldId: 'f-num', type: 'number' },
  { fieldId: 'f-sel', type: 'select' },
];
const COMPUTED = new Set(['created_at', 'formula']);

const text = (value: string): FieldValue => ({ type: 'text', value });
const num = (value: number): FieldValue => ({ type: 'number', value });
const sel = (value: string): FieldValue => ({ type: 'string', value });

describe('pressing cells', () => {
  it('starts over on a plain selection, adds with Ctrl, stretches with Shift', () => {
    const first = pressCell([], { row: 1, col: 0 }, 'add');
    expect(first).toEqual([range(1, 0, 1, 0)]);

    const dragged = dragToCell(first, { row: 2, col: 1 });
    expect(dragged).toEqual([range(1, 0, 2, 1)]);

    const second = pressCell(dragged, { row: 4, col: 2 }, 'add');
    expect(second).toEqual([range(1, 0, 2, 1), range(4, 2, 4, 2)]);

    const stretched = pressCell(second, { row: 3, col: 1 }, 'extend');
    expect(stretched).toEqual([range(1, 0, 2, 1), range(4, 2, 3, 1)]);

    expect(pressCell(stretched, { row: 0, col: 0 }, 'replace')).toEqual([
      range(0, 0, 0, 0),
    ]);
  });

  it('keeps the earlier rectangles untouched while the last one is dragged', () => {
    const ranges = [range(0, 0, 0, 0), range(3, 1, 3, 1)];
    expect(dragToCell(ranges, { row: 4, col: 2 })).toEqual([
      range(0, 0, 0, 0),
      range(3, 1, 4, 2),
    ]);
  });

  it('has nothing to stretch or drag when nothing is selected', () => {
    expect(pressCell([], { row: 2, col: 1 }, 'extend')).toEqual([
      range(2, 1, 2, 1),
    ]);
    expect(dragToCell([], { row: 2, col: 1 })).toEqual([]);
  });

  it('knows a cell is selected whichever way the rectangle was dragged', () => {
    const backwards = [range(3, 2, 1, 0)];
    expect(isCellInRanges(backwards, 2, 1)).toBe(true);
    expect(isCellInRanges(backwards, 1, 0)).toBe(true);
    expect(isCellInRanges(backwards, 0, 1)).toBe(false);
    expect(isCellInRanges(backwards, 2, NAME_COL)).toBe(false);
  });
});

describe('whole rows and columns', () => {
  it('takes a column from the first row to the last', () => {
    expect(pressColumn([], 1, size, 'add')).toEqual([range(0, 1, 4, 1)]);
  });

  it('adds a second, separate column with Ctrl', () => {
    const one = pressColumn([], 0, size, 'add');
    expect(pressColumn(one, 2, size, 'add')).toEqual([
      range(0, 0, 4, 0),
      range(0, 2, 4, 2),
    ]);
  });

  it('takes every column in between with Shift', () => {
    const one = pressColumn([], NAME_COL, size, 'add');
    const upTo = pressColumn(one, 1, size, 'extend');
    expect(upTo).toEqual([range(0, NAME_COL, 4, 1)]);
    expect(selectionGrid(upTo, size).cols).toEqual([NAME_COL, 0, 1]);
  });

  it('selects nothing in a table with no row', () => {
    expect(pressColumn([], 1, { rowCount: 0, colCount: 3 }, 'add')).toEqual([]);
  });

  it('takes a row with its name, and several rows with Shift', () => {
    const one = pressRow([], 1, size, 'add');
    expect(one).toEqual([range(1, NAME_COL, 1, 2)]);

    const three = pressRow(one, 3, size, 'extend');
    expect(selectionGrid(three, size).rows).toEqual([1, 2, 3]);
    expect(selectionGrid(three, size).count).toBe(12);
  });

  it('holds a group of rows and a group of columns at the same time', () => {
    const rows = pressRow(pressRow([], 0, size, 'add'), 1, size, 'extend');
    const both = pressColumn(rows, 2, size, 'add');
    const grid = selectionGrid(both, size);

    expect(grid.has(0, NAME_COL)).toBe(true);
    expect(grid.has(1, 1)).toBe(true);
    expect(grid.has(4, 2)).toBe(true);
    expect(grid.has(4, 1)).toBe(false);
    // 2 rows x 4 columns, plus the 3 other rows of the last column
    expect(grid.count).toBe(11);
  });
});

describe('selectionGrid', () => {
  it('counts a cell once when two rectangles overlap', () => {
    const grid = selectionGrid([range(0, 0, 1, 1), range(1, 1, 2, 2)], size);
    expect(grid.count).toBe(7);
  });

  it('leaves out what lies outside the table', () => {
    const grid = selectionGrid([range(3, 1, 9, 7)], size);
    expect(grid.rows).toEqual([3, 4]);
    expect(grid.cols).toEqual([1, 2]);
    expect(grid.count).toBe(4);
  });

  it('puts two blocks far apart side by side, holes included', () => {
    const grid = selectionGrid([range(0, 0, 0, 0), range(3, 2, 3, 2)], size);
    expect(grid.rows).toEqual([0, 3]);
    expect(grid.cols).toEqual([0, 2]);
    expect(grid.has(0, 2)).toBe(false);
    expect(grid.count).toBe(2);
  });
});

describe('clearEdits', () => {
  it('empties the fields and the name, one entry per row', () => {
    const grid = selectionGrid([range(1, NAME_COL, 2, 1)], size);
    const edits = clearEdits(grid, columns, COMPUTED);

    expect(Array.from(edits.keys())).toEqual([1, 2]);
    expect(edits.get(1)).toEqual([
      { kind: 'name', text: '' },
      { kind: 'field', fieldId: 'f-text', value: undefined },
      { kind: 'field', fieldId: 'f-num', value: undefined },
    ]);
  });

  it('touches only the selected cells of several rectangles', () => {
    const grid = selectionGrid([range(0, 0, 0, 0), range(3, 2, 3, 2)], size);
    const edits = clearEdits(grid, columns, COMPUTED);

    expect(edits.get(0)).toEqual([
      { kind: 'field', fieldId: 'f-text', value: undefined },
    ]);
    expect(edits.get(3)).toEqual([
      { kind: 'field', fieldId: 'f-sel', value: undefined },
    ]);
    expect(edits.size).toBe(2);
  });

  it('leaves alone the columns the table works out by itself', () => {
    const computed: ColumnInfo[] = [
      { fieldId: 'f-made', type: 'created_at' },
      { fieldId: 'f-text', type: 'text' },
    ];
    const grid = selectionGrid([range(0, 0, 0, 1)], {
      rowCount: 1,
      colCount: 2,
    });

    expect(clearEdits(grid, computed, COMPUTED).get(0)).toEqual([
      { kind: 'field', fieldId: 'f-text', value: undefined },
    ]);
  });
});

describe('copy', () => {
  const data: Record<string, FieldValue | undefined> = {
    '0:-1': text('Alpha'),
    '0:0': text('note a'),
    '0:1': num(12),
    '0:2': sel('opt-1'),
    '3:-1': text('Delta'),
    '3:1': num(3.5),
  };
  const read = (row: number, col: number) => data[`${row}:${col}`];

  it('writes rows on lines and columns on tabs', () => {
    const grid = selectionGrid([range(0, NAME_COL, 0, 1)], size);
    expect(copyCells(grid, columns, read).tsv).toBe('Alpha\tnote a\t12');
  });

  it('gives a select by the name of its option, not by its id', () => {
    const named: ColumnInfo[] = [
      columns[0]!,
      columns[1]!,
      {
        fieldId: 'f-sel',
        type: 'select',
        optionNames: { 'opt-1': 'WWF YanaRiba' },
      },
    ];
    const grid = selectionGrid([range(0, 1, 0, 2)], size);
    const copied = copyCells(grid, named, read);

    expect(copied.tsv).toBe('12	WWF YanaRiba');
    // what is pasted back inside the table is still the option itself
    expect(copied.values[0]?.[1]).toEqual(sel('opt-1'));
  });

  it('names every option of a multi-select, and keeps an unknown id as it is', () => {
    const multi: ColumnInfo[] = [
      {
        fieldId: 'f-multi',
        type: 'multi_select',
        optionNames: { a: 'Argos', b: 'LoRa' },
      },
    ];
    const grid = selectionGrid([range(0, 0, 0, 0)], {
      rowCount: 1,
      colCount: 1,
    });
    const copied = copyCells(grid, multi, () => ({
      type: 'string_array',
      value: ['a', 'b', 'gone'],
    }));

    expect(copied.tsv).toBe('Argos, LoRa, gone');
  });

  it('copies two separate blocks as one grid with empty holes', () => {
    const grid = selectionGrid(
      [range(0, NAME_COL, 0, NAME_COL), range(3, 1, 3, 1)],
      size
    );
    const copied = copyCells(grid, columns, read);

    expect(copied.tsv).toBe('Alpha\t\n\t3.5');
    expect(copied.mask).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(copied.types).toEqual(['name', 'number']);
  });
});

describe('paste', () => {
  it('pastes text from elsewhere, turning it into the kind of each column', () => {
    const edits = pasteTextEdits(
      [
        ['Name A', 'some text', '1 234,5', 'ignored'],
        ['Name B', '', 'abc', 'ignored'],
      ],
      { row: 1, col: NAME_COL },
      columns,
      size
    );

    expect(edits.get(1)).toEqual([
      { kind: 'name', text: 'Name A' },
      { kind: 'field', fieldId: 'f-text', value: text('some text') },
      { kind: 'field', fieldId: 'f-num', value: num(1234.5) },
    ]);
    // an empty text empties the cell, "abc" is no number and a select is not
    // guessed from a string: both are left as they are
    expect(edits.get(2)).toEqual([
      { kind: 'name', text: 'Name B' },
      { kind: 'field', fieldId: 'f-text', value: undefined },
    ]);
  });

  it('drops what would fall under the last row or right of the last column', () => {
    const edits = pasteTextEdits(
      [
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
      ],
      { row: 3, col: 2 },
      columns,
      size
    );
    expect(edits.size).toBe(0);

    const inside = pasteTextEdits(
      [['x'], ['y'], ['z']],
      { row: 3, col: 0 },
      columns,
      size
    );
    expect(Array.from(inside.keys())).toEqual([3, 4]);
  });

  it('keeps a value whole when it goes into a column of the same kind', () => {
    const copied = copyCells(
      selectionGrid([range(0, 2, 0, 2)], size),
      columns,
      () => sel('opt-1')
    );
    const edits = pasteCopiedEdits(copied, { row: 4, col: 2 }, columns, size);

    expect(edits.get(4)).toEqual([
      { kind: 'field', fieldId: 'f-sel', value: sel('opt-1') },
    ]);
  });

  it('pastes a name into a text column and a text into the name', () => {
    const fromName = copyCells(
      selectionGrid([range(0, NAME_COL, 0, NAME_COL)], size),
      columns,
      () => text('Alpha')
    );
    expect(
      pasteCopiedEdits(fromName, { row: 2, col: 0 }, columns, size).get(2)
    ).toEqual([{ kind: 'field', fieldId: 'f-text', value: text('Alpha') }]);

    const fromText = copyCells(
      selectionGrid([range(0, 0, 0, 0)], size),
      columns,
      () => text('note a')
    );
    expect(
      pasteCopiedEdits(fromText, { row: 2, col: NAME_COL }, columns, size).get(
        2
      )
    ).toEqual([{ kind: 'name', text: 'note a' }]);
  });

  it('does not empty what lies under a hole of the copied grid', () => {
    const copied = copyCells(
      selectionGrid([range(0, 0, 0, 0), range(1, 1, 1, 1)], size),
      columns,
      (row) => (row === 0 ? text('a') : num(2))
    );
    const edits = pasteCopiedEdits(copied, { row: 2, col: 0 }, columns, size);

    expect(edits.get(2)).toEqual([
      { kind: 'field', fieldId: 'f-text', value: text('a') },
    ]);
    expect(edits.get(3)).toEqual([
      { kind: 'field', fieldId: 'f-num', value: num(2) },
    ]);
  });

  it('does not push a select value into a column of another kind', () => {
    const copied = copyCells(
      selectionGrid([range(0, 2, 0, 2)], size),
      columns,
      () => sel('opt-1')
    );
    // into the number column: "opt-1" is not a number
    expect(
      pasteCopiedEdits(copied, { row: 1, col: 1 }, columns, size).size
    ).toBe(0);
  });
});

describe('text helpers', () => {
  it('reads a clipboard grid whatever its line ends', () => {
    expect(parseTsv('a\tb\r\nc\td\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('turns a string into the value of the column, or leaves the cell alone', () => {
    expect(coerceCell(' hello ', 'text')).toEqual(text('hello'));
    expect(coerceCell('', 'text')).toBeUndefined();
    expect(coerceCell('42', 'number')).toEqual(num(42));
    expect(coerceCell('n/a', 'number')).toBe('skip');
    expect(coerceCell('a@b.c', 'email')).toEqual({
      type: 'string',
      value: 'a@b.c',
    });
    expect(coerceCell('2026-01-01', 'date')).toBe('skip');
    expect(coerceCell('anything', 'select')).toBe('skip');
  });
});
