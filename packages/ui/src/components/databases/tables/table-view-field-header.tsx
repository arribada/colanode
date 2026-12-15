import { debounceStrategy, usePacedMutations } from '@tanstack/react-db';
import {
  ArrowDownAz,
  ArrowDownZa,
  Check,
  EyeOff,
  Filter,
  Trash2,
  WrapText,
} from 'lucide-react';
import { Resizable } from 're-resizable';
import { Fragment, useCallback, useRef, useState } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { toast } from 'sonner';

import { LocalNode, ViewField } from '@colanode/client/types';
import {
  compareString,
  FieldAttributes,
  FieldType,
  generateFractionalIndex,
  generateId,
  IdType,
  RelationFieldAttributes,
} from '@colanode/core';
import { DatabaseSelect } from '@colanode/ui/components/databases/database-select';
import { FieldDateRange } from '@colanode/ui/components/databases/fields/field-date-range';
import { FieldDeleteDialog } from '@colanode/ui/components/databases/fields/field-delete-dialog';
import { FieldIcon } from '@colanode/ui/components/databases/fields/field-icon';
import { FieldNumberFormat } from '@colanode/ui/components/databases/fields/field-number-format';
import { FieldRenameInput } from '@colanode/ui/components/databases/fields/field-rename-input';
import { FieldTypeSelect } from '@colanode/ui/components/databases/fields/field-type-select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@colanode/ui/components/ui/alert-dialog';
import { Checkbox } from '@colanode/ui/components/ui/checkbox';
import { Input } from '@colanode/ui/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@colanode/ui/components/ui/popover';
import { Separator } from '@colanode/ui/components/ui/separator';
import { useDatabase } from '@colanode/ui/contexts/database';
import { useDatabaseView } from '@colanode/ui/contexts/database-view';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import {
  generateViewFieldIndex,
  isFilterableField,
  isSortableField,
} from '@colanode/ui/lib/databases';
import { applyNodeTransaction } from '@colanode/ui/lib/nodes';
import { cn } from '@colanode/ui/lib/utils';

// Wide enough to read a long value on one line in a full-screen table; past
// this, "Wrap text" is the better tool.
export const MAX_COLUMN_WIDTH = 1600;

// Types safe to switch an EXISTING field to from the header: plain value types
// whose base {id,name,index,type} shape is valid and that need no extra config
// the header can't collect. Computed/system types (formula, rollup, autonumber,
// created/updated_at/by) and relation (needs a target db) are set at creation.
const CHANGEABLE_FIELD_TYPES = new Set<FieldType>([
  'text',
  'number',
  'date',
  'boolean',
  'url',
  'email',
  'phone',
  'rating',
  'select',
  'multi_select',
  'collaborator',
  'file',
  // A field can be changed TO relation: it starts with no target, and the
  // header's relation section below lets the user pick the target database.
  'relation',
]);

interface TableViewFieldHeaderProps {
  viewField: ViewField;
}

export const TableViewFieldHeader = ({
  viewField,
}: TableViewFieldHeaderProps) => {
  const workspace = useWorkspace();
  const database = useDatabase();
  const view = useDatabaseView();

  // Ask before switching type -- it is destructive (drops type-specific config
  // and can orphan existing values), so it goes through a confirmation dialog.
  const requestChangeFieldType = (newType: FieldType) => {
    if (newType === viewField.field.type) {
      return;
    }
    if (!CHANGEABLE_FIELD_TYPES.has(newType)) {
      toast.error('This field type can only be set when the field is created.');
      return;
    }
    setPendingType(newType);
  };

  const applyChangeFieldType = (newType: FieldType) => {
    // Changing a bidirectional relation to any other type strands the mirror
    // field on the target database (its relatedFieldId still points here). Clear
    // that back-pointer before we drop the relation config below.
    const previous = viewField.field;
    if (
      previous.type === 'relation' &&
      previous.relatedFieldId &&
      previous.databaseId
    ) {
      clearReverseRelation(previous.databaseId, previous.relatedFieldId);
    }
    // Rewrite the field to the new type's base shape (dropping any type-specific
    // config). Existing record values are left in place -- the new renderer
    // reinterprets or ignores incompatible ones, and re-editing a cell fixes it.
    workspace.collections.nodes.update(database.id, (draft) => {
      if (draft.type !== 'database') {
        return;
      }
      const current = draft.fields[viewField.field.id];
      if (!current) {
        return;
      }
      draft.fields[viewField.field.id] = {
        id: current.id,
        name: current.name,
        index: current.index,
        type: newType,
      } as FieldAttributes;
    });
    setPendingType(null);
    setOpenPopover(false);
  };

  const changeRatingMax = (max: number) => {
    if (Number.isNaN(max)) {
      return;
    }
    const clamped = Math.min(10, Math.max(1, Math.round(max)));
    workspace.collections.nodes.update(database.id, (draft) => {
      if (draft.type !== 'database') {
        return;
      }
      const current = draft.fields[viewField.field.id];
      if (!current || current.type !== 'rating') {
        return;
      }
      current.max = clamped;
    });
  };

  const changeAutonumberPrefix = (prefix: string) => {
    workspace.collections.nodes.update(database.id, (draft) => {
      if (draft.type !== 'database') {
        return;
      }
      const current = draft.fields[viewField.field.id];
      if (!current || current.type !== 'autonumber') {
        return;
      }
      current.prefix = prefix;
    });
  };

  // Clear the mirror field's back-pointer on `targetDatabaseId` so a reverse
  // relation never dangles at a field that was deleted, re-typed, or is no
  // longer its counterpart (used on delete / type-change / retarget).
  const clearReverseRelation = (
    targetDatabaseId: string,
    reverseFieldId: string
  ) => {
    // Guard: collection.update throws on an unknown key. If the target database
    // isn't loaded (trashed / not yet synced) skip the reverse cleanup rather
    // than aborting the primary delete/change/retarget that follows.
    if (!workspace.collections.nodes.has(targetDatabaseId)) {
      return;
    }
    workspace.collections.nodes.update(targetDatabaseId, (draft) => {
      if (draft.type !== 'database') {
        return;
      }
      const reverse = draft.fields[reverseFieldId];
      if (reverse && reverse.type === 'relation') {
        reverse.relatedFieldId = null;
      }
    });
  };

  const changeRelationTarget = (databaseId: string) => {
    const current = viewField.field;
    // Retargeting a bidirectional relation orphans the reverse field that lives
    // on the OLD target database: it keeps pointing here, but this field now
    // links elsewhere. Unlink the old mirror and reset this side to
    // non-bidirectional (the user can re-enable it to build a fresh mirror on
    // the new target).
    if (
      current.type === 'relation' &&
      current.relatedFieldId &&
      current.databaseId &&
      current.databaseId !== databaseId
    ) {
      clearReverseRelation(current.databaseId, current.relatedFieldId);
    }

    workspace.collections.nodes.update(database.id, (draft) => {
      if (draft.type !== 'database') {
        return;
      }
      const draftField = draft.fields[viewField.field.id];
      if (!draftField || draftField.type !== 'relation') {
        return;
      }
      draftField.databaseId = databaseId;
      // Drop the stale mirror link if we just retargeted away from it.
      if (
        current.type === 'relation' &&
        current.relatedFieldId &&
        current.databaseId &&
        current.databaseId !== databaseId
      ) {
        draftField.relatedFieldId = null;
      }
    });
  };

  // Toggle bidirectionality for the current relation field. Enabling it creates
  // a mirrored relation field on the target database (named after this database)
  // and links the two via relatedFieldId. Disabling only unlinks THIS side (it
  // leaves the reverse field in place so its existing values are not lost).
  const changeRelationBidirectional = (enabled: boolean) => {
    const current = viewField.field;
    if (current.type !== 'relation') {
      return;
    }
    const targetDatabaseId = current.databaseId;

    if (!enabled) {
      // Unlink BOTH sides, otherwise editing the reverse field keeps mirroring
      // back onto this one even though the checkbox now reads "off".
      workspace.collections.nodes.update(database.id, (draft) => {
        if (draft.type !== 'database') {
          return;
        }
        const field = draft.fields[current.id];
        if (!field || field.type !== 'relation') {
          return;
        }
        field.relatedFieldId = null;
      });
      if (targetDatabaseId && current.relatedFieldId) {
        const reverseId = current.relatedFieldId;
        workspace.collections.nodes.update(targetDatabaseId, (draft) => {
          if (draft.type !== 'database') {
            return;
          }
          const rf = draft.fields[reverseId];
          if (rf && rf.type === 'relation') {
            rf.relatedFieldId = null;
          }
        });
      }
      return;
    }

    if (!targetDatabaseId) {
      toast.error('Pick a related database first.');
      return;
    }

    // Reuse an existing reverse field (avoids duplicate reverse columns when
    // bidirectional is toggled off then on again).
    const reverseFieldId = current.relatedFieldId ?? generateId(IdType.Field);
    workspace.collections.nodes.update(database.id, (draft) => {
      if (draft.type !== 'database') {
        return;
      }
      const field = draft.fields[current.id];
      if (!field || field.type !== 'relation') {
        return;
      }
      field.relatedFieldId = reverseFieldId;
    });
    workspace.collections.nodes.update(targetDatabaseId, (draft) => {
      if (draft.type !== 'database') {
        return;
      }
      const existingReverse = draft.fields[reverseFieldId];
      if (existingReverse) {
        if (existingReverse.type === 'relation') {
          existingReverse.relatedFieldId = current.id;
        }
        return;
      }
      const maxIndex = Object.values(draft.fields)
        .map((field) => field.index)
        .sort((a, b) => -compareString(a, b))[0];
      const reverseField: RelationFieldAttributes = {
        id: reverseFieldId,
        type: 'relation',
        name: database.name,
        index: generateFractionalIndex(maxIndex, null),
        databaseId: database.id,
        relatedFieldId: current.id,
      };
      draft.fields[reverseFieldId] = reverseField;
    });
  };

  const [openPopover, setOpenPopover] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [pendingType, setPendingType] = useState<FieldType | null>(null);

  const resize = usePacedMutations<number, LocalNode>({
    onMutate: (value) => {
      workspace.collections.nodes.update(view.id, (draft) => {
        if (draft.type !== 'database_view') {
          return;
        }

        const fieldId = viewField.field.id;
        const draftField = draft.fields?.[fieldId];
        if (draftField && draftField.width === value) {
          return;
        }

        if (draftField) {
          draftField.width = value;
          return;
        }

        draft.fields = {
          ...draft.fields,
          [fieldId]: {
            id: fieldId,
            width: value,
          },
        };
      });
    },
    mutationFn: async ({ transaction }) => {
      await applyNodeTransaction(workspace.userId, transaction);
    },
    strategy: debounceStrategy({ wait: 500 }),
  });

  const hide = useCallback(() => {
    workspace.collections.nodes.update(view.id, (draft) => {
      if (draft.type !== 'database_view') {
        return;
      }

      const fieldId = viewField.field.id;
      const draftField = draft.fields?.[fieldId];
      if (draftField && draftField.display === false) {
        return;
      }

      if (draftField) {
        draftField.display = false;
        return;
      }

      draft.fields = {
        ...draft.fields,
        [fieldId]: {
          id: fieldId,
          display: false,
        },
      };
    });
  }, [view.id]);

  const toggleWrap = useCallback(() => {
    const next = !viewField.wrap;
    workspace.collections.nodes.update(view.id, (draft) => {
      if (draft.type !== 'database_view') {
        return;
      }

      const fieldId = viewField.field.id;
      const draftField = draft.fields?.[fieldId];
      if (draftField) {
        draftField.wrap = next;
        return;
      }

      draft.fields = {
        ...draft.fields,
        [fieldId]: {
          id: fieldId,
          wrap: next,
        },
      };
    });
    setOpenPopover(false);
  }, [view.id, viewField.wrap]);

  const move = useCallback(
    (after: string) => {
      workspace.collections.nodes.update(view.id, (draft) => {
        if (draft.type !== 'database_view') {
          return;
        }

        const newIndex = generateViewFieldIndex(
          database.fields,
          Object.values(draft.fields ?? {}),
          viewField.field.id,
          after
        );

        if (newIndex === null) {
          return;
        }

        const fieldId = viewField.field.id;
        const draftField = draft.fields?.[fieldId];
        if (draftField && draftField.index === newIndex) {
          return;
        }

        if (draftField) {
          draftField.index = newIndex;
          return;
        }

        draft.fields = {
          ...draft.fields,
          [fieldId]: {
            id: fieldId,
            index: newIndex,
          },
        };
      });
    },
    [view.id]
  );

  const [, dragRef] = useDrag<ViewField>({
    type: 'table-field-header',
    item: viewField,
    canDrag: () => database.canEdit && !database.isLocked,
    end: (_item, monitor) => {
      const dropResult = monitor.getDropResult<{ after: string }>();
      if (!dropResult?.after) return;

      move(dropResult.after);
    },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  const [dropMonitor, dropRef] = useDrop({
    accept: 'table-field-header',
    drop: () => ({
      after: viewField.field.id,
    }),
    collect: (monitor) => ({
      isOver: monitor.isOver(),
      canDrop: monitor.canDrop(),
    }),
  });

  const divRef = useRef<HTMLDivElement>(null);
  const dragDropRef = dragRef(dropRef(divRef));

  const canFilter = isFilterableField(viewField.field);
  const canSort = isSortableField(viewField.field);

  return (
    <Fragment>
      <Resizable
        defaultSize={{
          width: `${viewField.width}px`,
          height: '2rem',
        }}
        minWidth={100}
        maxWidth={MAX_COLUMN_WIDTH}
        size={{
          width: `${viewField.width}px`,
          height: '2rem',
        }}
        enable={{
          bottom: false,
          bottomLeft: false,
          bottomRight: false,
          left: false,
          right: database.canEdit && !database.isLocked,
          top: false,
          topLeft: false,
          topRight: false,
        }}
        handleClasses={{
          right:
          'cn-col-resize-handle opacity-0 hover:opacity-100 bg-blue-300 dark:bg-blue-900',
        }}
        handleStyles={{
          right: {
            width: '8px',
            right: '-4px',
          },
        }}
        onResize={(_e, _direction, ref) => {
          const newWidth = ref.offsetWidth;
          resize(newWidth);
        }}
      >
        <Popover modal={true} open={openPopover} onOpenChange={setOpenPopover}>
          <PopoverTrigger asChild>
            <div
              className={cn(
                'cn-table-field-header flex h-8 w-full cursor-pointer flex-row items-center gap-1 p-1 text-sm hover:bg-accent',
                dropMonitor.isOver && dropMonitor.canDrop
                  ? 'border-r-2 border-blue-300 dark:border-blue-900'
                  : 'border-r'
              )}
              ref={dragDropRef as React.LegacyRef<HTMLDivElement>}
            >
              <FieldIcon type={viewField.field.type} className="size-4" />
              <p>{viewField.field.name}</p>
            </div>
          </PopoverTrigger>
          <PopoverContent className="ml-1 flex w-72 flex-col gap-1 p-2 text-sm">
            <FieldRenameInput field={viewField.field} />
            {database.canEdit && !database.isLocked && (
              <div className="p-1">
                <FieldTypeSelect
                  value={viewField.field.type}
                  onChange={requestChangeFieldType}
                  types={[...CHANGEABLE_FIELD_TYPES, viewField.field.type]}
                />
              </div>
            )}
            <Separator />
            {viewField.field.type === 'number' && (
              <Fragment>
                <FieldNumberFormat field={viewField.field} />
                <Separator />
              </Fragment>
            )}
            {viewField.field.type === 'date' && (
              <Fragment>
                <FieldDateRange field={viewField.field} />
                <Separator />
              </Fragment>
            )}
            {viewField.field.type === 'rating' &&
              database.canEdit &&
              !database.isLocked && (
                <Fragment>
                  <div className="flex items-center justify-between gap-2 p-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      Number of stars
                    </span>
                    <Input
                      type="number"
                      min={1}
                      max={10}
                      className="h-7 w-16"
                      value={
                        ('max' in viewField.field
                          ? viewField.field.max
                          : undefined) ?? 5
                      }
                      onChange={(event) =>
                        changeRatingMax(parseInt(event.target.value, 10))
                      }
                    />
                  </div>
                  <Separator />
                </Fragment>
              )}
            {viewField.field.type === 'autonumber' &&
              database.canEdit &&
              !database.isLocked && (
                <Fragment>
                  <div className="flex items-center justify-between gap-2 p-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      Prefix
                    </span>
                    <Input
                      type="text"
                      className="h-7 w-28"
                      placeholder="e.g. REQ-"
                      value={
                        ('prefix' in viewField.field
                          ? viewField.field.prefix
                          : undefined) ?? ''
                      }
                      onChange={(event) =>
                        changeAutonumberPrefix(event.target.value)
                      }
                    />
                  </div>
                  <Separator />
                </Fragment>
              )}
            {viewField.field.type === 'relation' &&
              database.canEdit &&
              !database.isLocked && (
                <Fragment>
                  <div className="flex flex-col gap-1 p-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      Related database
                    </span>
                    <DatabaseSelect
                      id={viewField.field.databaseId ?? null}
                      onChange={changeRelationTarget}
                    />
                    <div className="mt-1 flex items-center gap-2">
                      <Checkbox
                        id={`relation-bidirectional-${viewField.field.id}`}
                        checked={!!viewField.field.relatedFieldId}
                        onCheckedChange={(checked) =>
                          changeRelationBidirectional(checked === true)
                        }
                      />
                      <label
                        htmlFor={`relation-bidirectional-${viewField.field.id}`}
                        className="cursor-pointer text-xs text-muted-foreground"
                      >
                        Bidirectional
                      </label>
                    </div>
                  </div>
                  <Separator />
                </Fragment>
              )}
            {canSort && (
              <Fragment>
                <button
                  type="button"
                  className="flex cursor-pointer flex-row items-center gap-2 p-1 hover:bg-accent rounded-sm"
                  onClick={() => {
                    view.initFieldSort(viewField.field.id, 'asc');
                    setOpenPopover(false);
                  }}
                >
                  <ArrowDownAz className="size-4" />
                  <span>Sort ascending</span>
                </button>

                <button
                  type="button"
                  className="flex cursor-pointer flex-row items-center gap-2 p-1 hover:bg-accent rounded-sm"
                  onClick={() => {
                    view.initFieldSort(viewField.field.id, 'desc');
                    setOpenPopover(false);
                  }}
                >
                  <ArrowDownZa className="size-4" />
                  <span>Sort descending</span>
                </button>
              </Fragment>
            )}
            {canFilter && (
              <button
                type="button"
                className="flex cursor-pointer flex-row items-center gap-2 p-1 hover:bg-accent rounded-sm"
                onClick={() => {
                  view.initFieldFilter(viewField.field.id);
                  setOpenPopover(false);
                }}
              >
                <Filter className="size-4" />
                <span>Filter</span>
              </button>
            )}
            <Separator />
            {database.canEdit && (
              <button
                type="button"
                className="flex cursor-pointer flex-row items-center gap-2 p-1 hover:bg-accent rounded-sm"
                onClick={toggleWrap}
              >
                <WrapText className="size-4" />
                <span className="flex-1 text-left">Wrap text</span>
                {viewField.wrap && <Check className="size-4" />}
              </button>
            )}
            {database.canEdit && (
              <button
                type="button"
                className="flex cursor-pointer flex-row items-center gap-2 p-1 hover:bg-accent rounded-sm"
                onClick={hide}
              >
                <EyeOff className="size-4" />
                <span>Hide in view</span>
              </button>
            )}
            {database.canEdit && (
              <button
                type="button"
                className="flex cursor-pointer flex-row items-center gap-2 p-1 hover:bg-accent rounded-sm"
                onClick={() => {
                  setShowDeleteDialog(true);
                }}
              >
                <Trash2 className="size-4" />
                <span>Delete field</span>
              </button>
            )}
          </PopoverContent>
        </Popover>
      </Resizable>
      {showDeleteDialog && (
        <FieldDeleteDialog
          id={viewField.field.id}
          open={showDeleteDialog}
          onOpenChange={setShowDeleteDialog}
        />
      )}
      {pendingType && (
        <AlertDialog
          open
          onOpenChange={(next) => {
            if (!next) {
              setPendingType(null);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Change field type?</AlertDialogTitle>
              <AlertDialogDescription>
                Type-specific settings (such as select options or the number
                format) will be removed, and existing values in this column may
                not display correctly until they are re-entered.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => applyChangeFieldType(pendingType)}
              >
                Change type
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Fragment>
  );
};
