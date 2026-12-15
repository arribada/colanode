import { GripVertical, SquareArrowOutUpRight, Star, Trash2 } from 'lucide-react';
import React, { Fragment, useState } from 'react';
import { toast } from 'sonner';

import { LocalRecordNode } from '@colanode/client/types';
import { extractNodeRole, hasNodeRole } from '@colanode/core';
import { DropIndicator } from '@colanode/ui/components/databases/drop-indicator';
import { TableViewNameCell } from '@colanode/ui/components/databases/tables/table-view-name-cell';
import { CopyLinkAction } from '@colanode/ui/components/nodes/node-copy-link-action';
import { NodeDeleteDialog } from '@colanode/ui/components/nodes/node-delete-dialog';
import { RecordFieldValue } from '@colanode/ui/components/records/record-field-value';
import { RecordProvider } from '@colanode/ui/components/records/record-provider';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@colanode/ui/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@colanode/ui/components/ui/dropdown-menu';
import { Link } from '@colanode/ui/components/ui/link';
import { useDatabase } from '@colanode/ui/contexts/database';
import { useDatabaseView } from '@colanode/ui/contexts/database-view';
import {
  rangeModeOf,
  useTableCellRange,
} from '@colanode/ui/contexts/table-cell-range';
import { useTableFill } from '@colanode/ui/contexts/table-fill';
import { useTableSelection } from '@colanode/ui/contexts/table-selection';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import {
  useFavorites,
  useInvalidateFavorites,
} from '@colanode/ui/hooks/use-favorites';
import { useMutation } from '@colanode/ui/hooks/use-mutation';
import { useRecordDragDrop } from '@colanode/ui/hooks/use-record-reorder';
import { getRecordConditionalColorClass } from '@colanode/ui/lib/databases';
import { NAME_COL } from '@colanode/ui/lib/table-ranges';
import { cn } from '@colanode/ui/lib/utils';

// How a selected cell looks.
const RANGE_CLASS =
  'bg-blue-200/70 ring-1 ring-inset ring-blue-400 dark:bg-blue-800/50 dark:ring-blue-500';

interface TableViewRowProps {
  index: number;
  record: LocalRecordNode;
  // The rows as the table shows them: where a dropped row lands.
  ordered: readonly LocalRecordNode[];
}

export const TableViewRow = ({ index, record, ordered }: TableViewRowProps) => {
  const workspace = useWorkspace();
  const database = useDatabase();
  const view = useDatabaseView();
  const rowWraps = view.nameWrap || view.fields.some((f) => f.wrap);
  const selection = useTableSelection();
  const selected = selection?.isSelected(record.id) ?? false;
  const fill = useTableFill();
  const range = useTableCellRange();
  const canFill = database.canEdit && !database.isLocked;
  const role = extractNodeRole(record, workspace.userId) ?? database.role;
  const colorClass = getRecordConditionalColorClass(
    record,
    view.conditionalColors,
    database.fields,
    workspace.userId
  );

  // A press on a cell, the name included. With Ctrl (or Cmd) it starts a
  // rectangle that is added to the selection, with Shift as well it stretches
  // the last one; caught in the capture phase so that the cell's own editor
  // does not open, and the drag is then followed by the table (table-view.tsx).
  // A press with neither key is ordinary work on the cell: it drops the
  // selection, as clicking elsewhere does in a spreadsheet.
  const pressCell = (e: React.PointerEvent, col: number) => {
    const mode = rangeModeOf(e);
    if (mode) {
      e.preventDefault();
      e.stopPropagation();
      range?.beginAt(index, col, mode);
    } else if (range?.isActive) {
      range.clear();
    }
  };

  // The click that ends a selecting press. Left alone it reaches the cell,
  // which opens its editor or its menu: the name went into edit mode and
  // took the Delete key meant for the selection.
  const swallowSelectingClick = (e: React.MouseEvent) => {
    if (rangeModeOf(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Notion-style row quick-actions: a grip handle (left gutter, on row hover)
  // opens a dropdown, and a right-click anywhere on the row opens the same set
  // of actions via a context menu.
  const [rowMenuOpen, setRowMenuOpen] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // The grip also moves the row: drag it above or below another row.
  const dnd = useRecordDragDrop({ record, ordered, axis: 'vertical' });

  // Delete rights mirror record-settings.tsx: the creator, or anyone with an
  // editor (or higher) role on the record.
  const canDelete =
    record.createdBy === workspace.userId || hasNodeRole(role, 'editor');

  // Favorites: same shared live query + add/remove mutations as the page/record
  // star button (node-favorite-button.tsx), so every consumer stays in sync.
  const { data: favoriteIds } = useFavorites(workspace.userId);
  const invalidateFavorites = useInvalidateFavorites();
  const { mutate: mutateFavorite, isPending: isFavoritePending } = useMutation();
  const isFavorited = favoriteIds?.includes(record.id) ?? false;

  const toggleFavorite = () => {
    if (isFavoritePending) {
      return;
    }

    mutateFavorite({
      input: isFavorited
        ? {
            type: 'node.favorite.remove',
            userId: workspace.userId,
            nodeId: record.id,
          }
        : {
            type: 'node.favorite.add',
            userId: workspace.userId,
            nodeId: record.id,
          },
      onSuccess: () => {
        invalidateFavorites(workspace.userId);
      },
      onError: (error) => {
        toast.error(error.message);
      },
    });
  };

  return (
    <RecordProvider record={record} role={role}>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            ref={(node) => {
              dnd.elementRef.current = node;
              dnd.drop(node);
              dnd.preview(node);
            }}
            data-testid={`table-row-${record.id}`}
            className={cn(
              'group/row animate-fade-in relative flex flex-row gap-0.5 border-b transition-colors hover:bg-muted/30',
              // A wrapped column makes rows grow; every cell then stretches
              // to the row's height so the column lines stay unbroken.
              rowWraps ? 'items-stretch' : 'items-center',
              view.zebra && index % 2 === 1 && 'bg-muted/25',
              selected && 'bg-accent/40',
              dnd.isDragging && 'opacity-40',
              colorClass
            )}
          >
            <DropIndicator edge={dnd.dropEdge} axis="vertical" />
            <span
              className="flex shrink-0 items-center justify-center gap-0.5 text-sm text-muted-foreground"
              style={{ width: '30px', minWidth: '30px' }}
              title="Ctrl + click to select the whole row"
              // With Ctrl (or Cmd) the number in front of a row selects the
              // row as cells, name included. Caught before the grip and the
              // checkbox, whose own click is then swallowed below.
              onPointerDownCapture={(e) => {
                const mode = rangeModeOf(e);
                if (mode) {
                  e.preventDefault();
                  e.stopPropagation();
                  range?.selectRow(index, mode);
                }
              }}
              onClickCapture={swallowSelectingClick}
            >
              <span
                className={cn('group-hover/row:hidden', selected && 'hidden')}
              >
                {index + 1}
              </span>
              <DropdownMenu
                open={rowMenuOpen}
                onOpenChange={setRowMenuOpen}
                modal={false}
              >
                {/*
                  The grip drags the row and a click opens its actions. A Radix
                  trigger opens on pointer-down and cancels the native drag, so
                  the menu is opened by hand and anchored to an inert box.
                */}
                <div
                  ref={(node) => {
                    dnd.drag(node);
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label="Row actions"
                  aria-haspopup="menu"
                  aria-expanded={rowMenuOpen}
                  title={
                    dnd.canReorder
                      ? 'Drag to move, click for actions'
                      : (dnd.hint ?? 'Row actions')
                  }
                  data-testid={`table-row-actions-${record.id}`}
                  onClick={() => setRowMenuOpen(true)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setRowMenuOpen(true);
                    }
                  }}
                  className={cn(
                    'relative flex size-3.5 shrink-0 items-center justify-center rounded hover:bg-accent hover:text-foreground',
                    dnd.canReorder ? 'cursor-grab' : 'cursor-pointer',
                    'hidden group-hover/row:flex',
                    rowMenuOpen && 'flex'
                  )}
                >
                  <GripVertical className="size-3.5" />
                  <DropdownMenuTrigger asChild>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                    />
                  </DropdownMenuTrigger>
                </div>
                <DropdownMenuContent side="bottom" align="start" className="w-56">
                  <DropdownMenuItem asChild>
                    <Link
                      from="/workspace/$userId/$nodeId"
                      to="modal/$modalNodeId"
                      params={{ modalNodeId: record.id }}
                      data-testid={`table-row-menu-open-${record.id}`}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <SquareArrowOutUpRight className="size-4" />
                      Open
                    </Link>
                  </DropdownMenuItem>
                  <CopyLinkAction nodeId={record.id} item={DropdownMenuItem} />
                  <DropdownMenuItem
                    className="flex items-center gap-2 cursor-pointer"
                    onSelect={toggleFavorite}
                  >
                    <Star
                      className={cn(
                        'size-4',
                        isFavorited && 'fill-current text-yellow-500'
                      )}
                    />
                    {isFavorited ? 'Remove from Favorites' : 'Add to Favorites'}
                  </DropdownMenuItem>
                  {canDelete && (
                    <Fragment>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="flex items-center gap-2 cursor-pointer"
                        variant="destructive"
                        data-testid={`table-row-delete-${record.id}`}
                        onSelect={() => setShowDeleteDialog(true)}
                      >
                        <Trash2 className="size-4" />
                        Delete
                      </DropdownMenuItem>
                    </Fragment>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              <input
                type="checkbox"
                aria-label="Select row"
                checked={selected}
                onChange={() => selection?.toggle(record.id)}
                className={cn(
                  'size-3.5 shrink-0 cursor-pointer accent-blue-600',
                  !selected && 'hidden group-hover/row:block'
                )}
              />
            </span>
            <div
              data-cell-row={index}
              data-cell-col={NAME_COL}
              className={cn(
                'shrink-0 border-r overflow-hidden',
                rowWraps ? 'min-h-8' : 'h-8',
                (range?.isSelected(index, NAME_COL) ?? false) && RANGE_CLASS
              )}
              style={{ width: `${view.nameWidth}px`, minWidth: '300px' }}
              onPointerDownCapture={(e) => pressCell(e, NAME_COL)}
              onClickCapture={swallowSelectingClick}
            >
              <TableViewNameCell record={record} />
            </div>
            {view.fields.map((field, col) => {
              const inFillRange = fill?.isInFillRange(index, col) ?? false;
              const inRange = range?.isSelected(index, col) ?? false;
              return (
                <div
                  key={`row-${record.id}-${field.field.id}`}
                  data-cell-row={index}
                  data-cell-col={col}
                  className={cn(
                    'group/cell relative shrink-0 border-r p-1 overflow-hidden',
                    rowWraps ? 'min-h-8' : 'h-8',
                    // What the value components cut to one line, let it run.
                    field.wrap &&
                      '[&_.truncate]:whitespace-normal [&_.truncate]:break-words [&_.line-clamp-1]:line-clamp-none',
                    inFillRange && 'bg-blue-100/70 dark:bg-blue-900/40',
                    inRange && RANGE_CLASS
                  )}
                  style={{ width: `${field.width}px`, minWidth: `${field.width}px` }}
                  onPointerDownCapture={(e) => pressCell(e, col)}
                  onClickCapture={swallowSelectingClick}
                  onPointerEnter={() => fill?.enter(index, col)}
                >
                  <RecordFieldValue field={field.field} wrap={field.wrap} />
                  {canFill && (
                    <span
                      role="presentation"
                      title="Drag to fill — across rows and columns"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        fill?.start(index, col);
                      }}
                      className="absolute bottom-0 right-0 size-1.5 cursor-crosshair rounded-sm bg-blue-500 opacity-0 group-hover/cell:opacity-100"
                    />
                  )}
                </div>
              );
            })}
            <div className="w-8" />
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56">
          <ContextMenuItem asChild>
            <Link
              from="/workspace/$userId/$nodeId"
              to="modal/$modalNodeId"
              params={{ modalNodeId: record.id }}
              className="flex items-center gap-2 cursor-pointer"
            >
              <SquareArrowOutUpRight className="size-4" />
              Open
            </Link>
          </ContextMenuItem>
          <CopyLinkAction nodeId={record.id} item={ContextMenuItem} />
          <ContextMenuItem
            className="flex items-center gap-2 cursor-pointer"
            onSelect={toggleFavorite}
          >
            <Star
              className={cn(
                'size-4',
                isFavorited && 'fill-current text-yellow-500'
              )}
            />
            {isFavorited ? 'Remove from Favorites' : 'Add to Favorites'}
          </ContextMenuItem>
          {canDelete && (
            <Fragment>
              <ContextMenuSeparator />
              <ContextMenuItem
                className="flex items-center gap-2 cursor-pointer"
                variant="destructive"
                onSelect={() => setShowDeleteDialog(true)}
              >
                <Trash2 className="size-4" />
                Delete
              </ContextMenuItem>
            </Fragment>
          )}
        </ContextMenuContent>
      </ContextMenu>
      <NodeDeleteDialog
        id={record.id}
        title="Are you sure you want to delete this record?"
        description="This action cannot be undone. This record will no longer be accessible by you or others you've shared it with."
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
      />
    </RecordProvider>
  );
};
