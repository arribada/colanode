import { Plus } from 'lucide-react';

import { RecordTemplateMenu } from '@colanode/ui/components/records/record-template-menu';
import { useDatabase } from '@colanode/ui/contexts/database';
import { useDatabaseView } from '@colanode/ui/contexts/database-view';

// How long the new row is waited for: it shows up once the local database
// has answered the list again, a few frames after the insert.
const NEW_ROW_WAIT_MS = 2000;

// Puts the cursor in the name of the row that was just added, so that one
// can type straight away, and brings the row into view. The name cell opens
// its editor on a click, which is what this does once the row exists.
const editNameOfNewRow = (recordId: string) => {
  const startedAt = Date.now();
  const attempt = () => {
    const name = document.querySelector<HTMLElement>(
      `[data-testid="table-row-name-${recordId}"]`
    );
    if (name) {
      name.scrollIntoView({ block: 'nearest' });
      name.click();
      return;
    }

    if (Date.now() - startedAt < NEW_ROW_WAIT_MS) {
      requestAnimationFrame(attempt);
    }
  };

  requestAnimationFrame(attempt);
};

// "Add record" at the foot of a table adds a row, and that is all: the record
// is not opened in its window, which used to cover the table one was filling
// in. The row has an "Open" button for whoever wants the window.
export const TableViewRecordCreateRow = () => {
  const database = useDatabase();
  const view = useDatabaseView();

  if (!database.canCreateRecord) {
    return null;
  }

  const addRow = async () => {
    const recordId = await view.createRecord(undefined, { open: false });
    if (recordId) {
      editNameOfNewRow(recordId);
    }
  };

  return (
    <div className="animate-fade-in flex h-8 w-full flex-row items-center border-b">
      <button
        type="button"
        data-testid="table-record-create-button"
        className="flex h-8 flex-1 cursor-pointer flex-row items-center gap-1 pl-2 text-muted-foreground hover:bg-accent"
        onClick={() => void addRow()}
      >
        <Plus className="size-4" />
        <span className="text-sm">Add record</span>
      </button>
      <RecordTemplateMenu />
    </div>
  );
};
