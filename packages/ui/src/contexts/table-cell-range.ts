// ABOUTME: Context for the cell selection of a table view: several rectangles
// ABOUTME: at once (cells, whole rows, whole columns), to copy, paste or empty.
import { createContext, useContext } from 'react';

import { CellRange, RangeMode } from '@colanode/ui/lib/table-ranges';

export type {
  CellPos,
  CellRange,
  RangeMode,
} from '@colanode/ui/lib/table-ranges';

export interface TableCellRangeContextValue {
  ranges: readonly CellRange[];
  isActive: boolean;
  // How many distinct cells the rectangles cover.
  count: number;
  // A press on a cell (the name is column NAME_COL). The drag that follows is
  // tracked by the table itself.
  beginAt: (row: number, col: number, mode: RangeMode) => void;
  // A press on a column header, or on the number in front of a row.
  selectColumn: (col: number, mode: RangeMode) => void;
  selectRow: (row: number, mode: RangeMode) => void;
  isSelected: (row: number, col: number) => boolean;
  copy: () => void;
  // Empties every selected cell. False when the table cannot be edited.
  clearContents: () => boolean;
  canEdit: boolean;
  clear: () => void;
}

export const TableCellRangeContext =
  createContext<TableCellRangeContextValue | null>(null);

export const useTableCellRange = () => useContext(TableCellRangeContext);

// What a press means for the selection, read from the keys held with it:
// Ctrl (Cmd on a Mac) adds a rectangle, Shift stretches the last one. A press
// with neither is not a selection gesture at all, hence null.
export const rangeModeOf = (event: {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): RangeMode | null => {
  if (event.shiftKey && (event.ctrlKey || event.metaKey)) {
    return 'extend';
  }
  if (event.ctrlKey || event.metaKey) {
    return 'add';
  }
  return null;
};
