// ABOUTME: Floating bar shown while cells of a table are selected: how many,
// ABOUTME: with copy, clear contents and deselect, and the keys that do the same.
import { ClipboardCopy, Eraser, X } from 'lucide-react';
import { toast } from 'sonner';

import { useSplitPane } from '@colanode/ui/contexts/split-pane';
import { useTableCellRange } from '@colanode/ui/contexts/table-cell-range';
import { useTableSelection } from '@colanode/ui/contexts/table-selection';
import { cn } from '@colanode/ui/lib/utils';

const BUTTON_CLASS =
  'flex items-center gap-1.5 rounded-md px-2 py-1 text-sm hover:bg-accent';

// The selection is made with the keyboard held (Ctrl + press) and acted on
// with the keyboard too, which nothing on screen says. This bar is that
// something: it shows the selection exists and what can be done with it.
export const TableCellRangeBar = () => {
  const range = useTableCellRange();
  const selection = useTableSelection();
  const inSplitPane = useSplitPane() !== null;

  if (!range || !range.isActive || range.count === 0) {
    return null;
  }

  const count = range.count;
  // The bar of the ticked rows sits at the same place: go above it.
  const rowsTicked = (selection?.selectedIds.size ?? 0) > 0;

  return (
    <div
      data-testid="table-cell-range-bar"
      className={cn(
        'left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-lg border bg-background px-3 py-2 shadow-lg',
        rowsTicked ? 'bottom-20' : 'bottom-6',
        inSplitPane ? 'absolute' : 'fixed'
      )}
    >
      <span
        data-testid="table-cell-range-count"
        className="px-1 text-sm font-medium"
      >
        {count} cell{count > 1 ? 's' : ''} selected
      </span>
      <button
        type="button"
        title="Copy (Ctrl+C). Paste with Ctrl+V."
        data-testid="table-cell-range-copy"
        onClick={() => {
          range.copy();
          toast.success(`${count} cell${count > 1 ? 's' : ''} copied`);
        }}
        className={BUTTON_CLASS}
      >
        <ClipboardCopy className="size-4" />
        Copy
      </button>
      {range.canEdit && (
        <button
          type="button"
          title="Empty the selected cells (Delete)"
          data-testid="table-cell-range-clear"
          onClick={() => range.clearContents()}
          className={cn(
            BUTTON_CLASS,
            'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
          )}
        >
          <Eraser className="size-4" />
          Clear contents
        </button>
      )}
      <button
        type="button"
        title="Deselect (Esc)"
        data-testid="table-cell-range-deselect"
        onClick={() => range.clear()}
        className={cn(BUTTON_CLASS, 'text-muted-foreground')}
      >
        <X className="size-4" />
        Deselect
      </button>
    </div>
  );
};
