import isHotkey from 'is-hotkey';
import { SquareArrowOutUpRight } from 'lucide-react';
import React, { Fragment } from 'react';

import { RecordNode } from '@colanode/core';
import { Link } from '@colanode/ui/components/ui/link';
import { useDatabaseView } from '@colanode/ui/contexts/database-view';
import { useRecord } from '@colanode/ui/contexts/record';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { cn } from '@colanode/ui/lib/utils';

interface NameEditorProps {
  initialValue: string;
  onSave: (value: string) => void;
  onCancel: () => void;
}

const NameEditor = ({ initialValue, onSave, onCancel }: NameEditorProps) => {
  const [value, setValue] = React.useState(initialValue ?? '');
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleBlur = () => {
    if (value === initialValue) {
      onCancel();
    } else {
      onSave(value);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isHotkey('enter', e)) {
      e.preventDefault();
      onSave(value);
    } else if (isHotkey('esc', e)) {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <input
      ref={inputRef}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      aria-label="Record name"
      className="flex h-full w-full cursor-text flex-row items-center gap-1 p-1 text-sm"
    />
  );
};

interface TableViewNameCellProps {
  record: RecordNode;
}

export const TableViewNameCell = ({ record }: TableViewNameCellProps) => {
  const workspace = useWorkspace();
  const recordContext = useRecord();
  const view = useDatabaseView();
  const [isEditing, setIsEditing] = React.useState(false);

  const canEdit = recordContext.canEdit;
  const hasName = record.name && record.name.length > 0;

  const handleSave = (newName: string) => {
    // Always leave edit mode, even on a no-op save (Enter on an unchanged name).
    setIsEditing(false);
    if (!canEdit || newName === record.name) return;

    const nodes = workspace.collections.nodes;
    nodes.update(record.id, (draft) => {
      if (draft.type !== 'record') {
        return;
      }
      draft.name = newName;
    });
  };

  return (
    <div className="group relative flex h-full w-full items-center">
      {isEditing ? (
        <NameEditor
          initialValue={record.name ?? ''}
          onSave={handleSave}
          onCancel={() => setIsEditing(false)}
        />
      ) : (
        <Fragment>
          <button
            type="button"
            onClick={() => canEdit && setIsEditing(true)}
            data-testid={`table-row-name-${record.id}`}
            className="flex h-full w-full cursor-pointer flex-row items-center gap-1 p-1 text-sm"
          >
            {hasName ? (
              <span
                className={cn(
                  view.nameWrap
                    ? 'whitespace-normal break-words text-left'
                    : 'truncate'
                )}
              >
                {record.name}
              </span>
            ) : (
              <span className="text-muted-foreground">Unnamed</span>
            )}
          </button>
          <Link
            from="/workspace/$userId/$nodeId"
            to="modal/$modalNodeId"
            params={{ modalNodeId: record.id }}
            data-testid={`table-row-open-${record.id}`}
            className="absolute right-2 flex h-6 cursor-pointer flex-row items-center gap-1 rounded-md border p-1 text-sm text-muted-foreground opacity-0 hover:bg-accent group-hover:opacity-100"
          >
            <SquareArrowOutUpRight className="mr-1 size-4" /> <p>Open</p>
          </Link>
        </Fragment>
      )}
    </div>
  );
};
