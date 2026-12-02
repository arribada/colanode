import { Plus } from 'lucide-react';
import React from 'react';

import { FieldCreatePopover } from '@colanode/ui/components/databases/fields/field-create-popover';
import { TableViewFieldHeader } from '@colanode/ui/components/databases/tables/table-view-field-header';
import { TableViewNameHeader } from '@colanode/ui/components/databases/tables/table-view-name-header';
import { useDatabase } from '@colanode/ui/contexts/database';
import { useDatabaseView } from '@colanode/ui/contexts/database-view';
import {
  rangeModeOf,
  useTableCellRange,
} from '@colanode/ui/contexts/table-cell-range';
import { useTableSelection } from '@colanode/ui/contexts/table-selection';
import { NAME_COL } from '@colanode/ui/lib/table-ranges';

export const TableViewHeader = () => {
  const database = useDatabase();
  const view = useDatabaseView();
  const selection = useTableSelection();
  const range = useTableCellRange();

  // With Ctrl (or Cmd) a press on a column header selects the whole column as
  // cells, and with Shift as well every column up to it. Caught before the
  // header's own menu, whose click is then swallowed. The wrapper takes no
  // room of its own (display: contents), so the layout of the row is untouched.
  const columnPress = (col: number) => ({
    title: 'Ctrl + click to select the whole column',
    onPointerDownCapture: (e: React.PointerEvent) => {
      const mode = rangeModeOf(e);
      if (mode) {
        e.preventDefault();
        e.stopPropagation();
        range?.selectColumn(col, mode);
      }
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (rangeModeOf(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  });

  return (
    <div className="flex flex-row items-center gap-0.5">
      <div
        className="flex items-center justify-center"
        style={{ width: '30px', minWidth: '30px' }}
      >
        {selection && selection.loadedIds.length > 0 && (
          <input
            type="checkbox"
            aria-label="Select all rows"
            checked={selection.allSelected}
            onChange={selection.toggleAll}
            className="size-3.5 cursor-pointer accent-blue-600"
          />
        )}
      </div>
      <div className="contents" {...columnPress(NAME_COL)}>
        <TableViewNameHeader />
      </div>
      {view.fields.map((field, col) => {
        return (
          <div className="contents" key={field.field.id} {...columnPress(col)}>
            <TableViewFieldHeader viewField={field} />
          </div>
        );
      })}
      {database.canEdit && !database.isLocked && (
        <FieldCreatePopover
          button={<Plus className="ml-2 size-4 cursor-pointer" />}
        />
      )}
    </div>
  );
};
