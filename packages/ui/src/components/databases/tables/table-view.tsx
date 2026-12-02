import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { LocalRecordNode } from '@colanode/client/types';
import { FieldValue } from '@colanode/core';
import { ViewFilterButton } from '@colanode/ui/components/databases/search/view-filter-button';
import { ViewQuickSearch } from '@colanode/ui/components/databases/search/view-quick-search';
import { ViewSearchBar } from '@colanode/ui/components/databases/search/view-search-bar';
import { ViewSortButton } from '@colanode/ui/components/databases/search/view-sort-button';
import { TableCellRangeBar } from '@colanode/ui/components/databases/tables/table-cell-range-bar';
import { TableSelectionBar } from '@colanode/ui/components/databases/tables/table-selection-bar';
import { TableViewBody } from '@colanode/ui/components/databases/tables/table-view-body';
import { TableViewHeader } from '@colanode/ui/components/databases/tables/table-view-header';
import { TableViewRecordCreateRow } from '@colanode/ui/components/databases/tables/table-view-record-create-row';
import { TableViewSummaryRow } from '@colanode/ui/components/databases/tables/table-view-summary-row';
import { ViewFullscreenButton } from '@colanode/ui/components/databases/view-fullscreen-button';
import { ViewSettingsPopover } from '@colanode/ui/components/databases/view-settings-popover';
import { ViewTabs } from '@colanode/ui/components/databases/view-tabs';
import { useDatabase } from '@colanode/ui/contexts/database';
import { useDatabaseView } from '@colanode/ui/contexts/database-view';
import { TableCellRangeContext } from '@colanode/ui/contexts/table-cell-range';
import {
  TableFillContext,
  TableFillState,
} from '@colanode/ui/contexts/table-fill';
import { TableSelectionContext } from '@colanode/ui/contexts/table-selection';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { COMPUTED_FIELD_TYPES } from '@colanode/ui/lib/databases';
import {
  CellRange,
  ColumnInfo,
  CopiedCells,
  NAME_COL,
  RangeMode,
  RowEdits,
  TableSize,
  clearEdits,
  copyCells,
  dragToCell,
  isCellInRanges,
  normalizeNewLines,
  parseTsv,
  pasteCopiedEdits,
  pasteTextEdits,
  pressCell,
  pressColumn,
  pressRow,
  rangeBounds,
  selectionGrid,
} from '@colanode/ui/lib/table-ranges';

export const TableView = () => {
  const workspace = useWorkspace();
  const database = useDatabase();
  const view = useDatabaseView();

  // --- multi-row selection --------------------------------------------------
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loadedIds, setLoadedIdsState] = useState<string[]>([]);

  const setLoadedIds = useCallback((ids: string[]) => {
    setLoadedIdsState((prev) =>
      prev.length === ids.length && prev.every((v, i) => v === ids[i])
        ? prev
        : ids
    );
  }, []);

  const toggle = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => setSelectedIds(new Set()), []);

  const allSelected = useMemo(
    () => loadedIds.length > 0 && loadedIds.every((id) => selectedIds.has(id)),
    [loadedIds, selectedIds]
  );

  const toggleAll = useCallback(() => {
    setSelectedIds((prev) => {
      const everySelected =
        loadedIds.length > 0 && loadedIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (everySelected) {
        loadedIds.forEach((id) => next.delete(id));
      } else {
        loadedIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, [loadedIds]);

  const isSelected = useCallback(
    (id: string) => selectedIds.has(id),
    [selectedIds]
  );

  const selectionValue = useMemo(
    () => ({
      selectedIds,
      loadedIds,
      allSelected,
      setLoadedIds,
      toggle,
      toggleAll,
      clear,
      isSelected,
    }),
    [
      selectedIds,
      loadedIds,
      allSelected,
      setLoadedIds,
      toggle,
      toggleAll,
      clear,
      isSelected,
    ]
  );

  // Shared refs — records + ordered columns, kept fresh without re-rendering.
  const recordsRef = useRef<LocalRecordNode[]>([]);
  const setRecords = useCallback((records: LocalRecordNode[]) => {
    recordsRef.current = records;
  }, []);
  const columnsRef = useRef(view.fields);
  columnsRef.current = view.fields;

  // --- drag-fill (2D) -------------------------------------------------------
  const [fill, setFill] = useState<TableFillState | null>(null);

  const startFill = useCallback((row: number, col: number) => {
    setFill({
      sourceRow: row,
      sourceCol: col,
      currentRow: row,
      currentCol: col,
    });
  }, []);

  const enterFill = useCallback((row: number, col: number) => {
    setFill((prev) =>
      prev ? { ...prev, currentRow: row, currentCol: col } : prev
    );
  }, []);

  const isInFillRange = useCallback(
    (row: number, col: number) => {
      if (!fill) {
        return false;
      }
      const r0 = Math.min(fill.sourceRow, fill.currentRow);
      const r1 = Math.max(fill.sourceRow, fill.currentRow);
      const c0 = Math.min(fill.sourceCol, fill.currentCol);
      const c1 = Math.max(fill.sourceCol, fill.currentCol);
      return row >= r0 && row <= r1 && col >= c0 && col <= c1;
    },
    [fill]
  );

  const endFill = useCallback(() => {
    setFill((f) => {
      if (
        !f ||
        (f.currentRow === f.sourceRow && f.currentCol === f.sourceCol)
      ) {
        return null;
      }
      const records = recordsRef.current;
      const cols = columnsRef.current;
      const sourceField = cols[f.sourceCol]?.field;
      if (!sourceField) {
        return null;
      }
      const value = records[f.sourceRow]?.fields?.[sourceField.id];
      const r0 = Math.min(f.sourceRow, f.currentRow);
      const r1 = Math.max(f.sourceRow, f.currentRow);
      const c0 = Math.min(f.sourceCol, f.currentCol);
      const c1 = Math.max(f.sourceCol, f.currentCol);
      for (let r = r0; r <= r1 && r < records.length; r++) {
        for (let c = c0; c <= c1 && c < cols.length; c++) {
          if (r === f.sourceRow && c === f.sourceCol) {
            continue;
          }
          const targetField = cols[c]?.field;
          if (!targetField || targetField.type !== sourceField.type) {
            continue;
          }
          const target = records[r];
          if (!target) {
            continue;
          }
          workspace.collections.nodes.update(target.id, (draft) => {
            if (draft.type !== 'record') {
              return;
            }
            if (value === undefined) {
              delete draft.fields[targetField.id];
            } else {
              draft.fields[targetField.id] = JSON.parse(JSON.stringify(value));
            }
          });
        }
      }
      return null;
    });
  }, [workspace]);

  useEffect(() => {
    if (!fill) {
      return;
    }
    window.addEventListener('pointerup', endFill);
    return () => window.removeEventListener('pointerup', endFill);
  }, [fill, endFill]);

  const fillValue = useMemo(
    () => ({
      fill,
      setRecords,
      start: startFill,
      enter: enterFill,
      isInFillRange,
    }),
    [fill, setRecords, startFill, enterFill, isInFillRange]
  );

  // --- cell selection: several rectangles at once ----------------------------
  // Ctrl (Cmd) + press starts a rectangle and keeps the ones already there,
  // Shift with it stretches the last one, a press on a column header or on a
  // row number takes the whole column or row. The rules are in
  // lib/table-ranges; this only holds the state and talks to the page.
  const [ranges, setRanges] = useState<CellRange[]>([]);
  const rangesRef = useRef<CellRange[]>([]);
  rangesRef.current = ranges;
  const clipboardRef = useRef<CopiedCells | null>(null);
  const canEditCells = database.canEdit && !database.isLocked;

  const tableSize = useCallback(
    (): TableSize => ({
      rowCount: recordsRef.current.length,
      colCount: columnsRef.current.length,
    }),
    []
  );

  const columnInfos = useCallback(
    (): ColumnInfo[] =>
      columnsRef.current.map((column) => {
        const field = column.field;
        const options =
          field.type === 'select' || field.type === 'multi_select'
            ? field.options
            : undefined;
        return {
          fieldId: field.id,
          type: field.type,
          optionNames: options
            ? Object.fromEntries(
                Object.entries(options).map(([id, option]) => [id, option.name])
              )
            : undefined,
        };
      }),
    []
  );

  // A drag is followed from the window, resolving the cell under the pointer
  // by its data-cell-* markers: robust whatever the cells do with the events.
  const trackDrag = useCallback(() => {
    const onMove = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cell =
        el instanceof Element
          ? (el.closest('[data-cell-row]') as HTMLElement | null)
          : null;
      if (!cell) {
        return;
      }
      const row = Number(cell.getAttribute('data-cell-row'));
      const col = Number(cell.getAttribute('data-cell-col'));
      if (!Number.isFinite(row) || !Number.isFinite(col)) {
        return;
      }
      setRanges((prev) => {
        const last = prev[prev.length - 1];
        if (!last || (last.focus.row === row && last.focus.col === col)) {
          return prev;
        }
        return dragToCell(prev, { row, col });
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  const beginAt = useCallback(
    (row: number, col: number, mode: RangeMode) => {
      setRanges((prev) => pressCell(prev, { row, col }, mode));
      trackDrag();
    },
    [trackDrag]
  );

  const selectColumn = useCallback(
    (col: number, mode: RangeMode) => {
      setRanges((prev) => pressColumn(prev, col, tableSize(), mode));
    },
    [tableSize]
  );

  const selectRow = useCallback(
    (row: number, mode: RangeMode) => {
      setRanges((prev) => pressRow(prev, row, tableSize(), mode));
    },
    [tableSize]
  );

  const clearRange = useCallback(() => setRanges([]), []);

  const isCellSelected = useCallback(
    (row: number, col: number) => isCellInRanges(ranges, row, col),
    [ranges]
  );

  const selectedCount = useMemo(
    () => selectionGrid(ranges, tableSize()).count,
    [ranges, tableSize]
  );

  const readCell = useCallback(
    (row: number, col: number): FieldValue | undefined => {
      const record = recordsRef.current[row];
      if (!record) {
        return undefined;
      }
      if (col === NAME_COL) {
        return record.name ? { type: 'text', value: record.name } : undefined;
      }
      const field = columnsRef.current[col]?.field;
      return field ? record.fields?.[field.id] : undefined;
    },
    []
  );

  // One change per row, so the cells of a row land together and a large paste
  // is a handful of sync operations rather than one per cell.
  const applyEdits = useCallback(
    (edits: RowEdits) => {
      const records = recordsRef.current;
      for (const [row, list] of edits) {
        const target = records[row];
        if (!target || list.length === 0) {
          continue;
        }
        workspace.collections.nodes.update(target.id, (draft) => {
          if (draft.type !== 'record') {
            return;
          }
          for (const edit of list) {
            if (edit.kind === 'name') {
              draft.name = edit.text;
            } else if (edit.value === undefined) {
              delete draft.fields[edit.fieldId];
            } else {
              draft.fields[edit.fieldId] = edit.value;
            }
          }
        });
      }
    },
    [workspace]
  );

  const copyRange = useCallback(() => {
    const grid = selectionGrid(rangesRef.current, tableSize());
    if (grid.count === 0) {
      return;
    }
    const copied = copyCells(grid, columnInfos(), readCell);
    clipboardRef.current = copied;
    try {
      void navigator.clipboard?.writeText(copied.tsv);
    } catch {
      // clipboard may be unavailable; internal buffer still works
    }
  }, [tableSize, columnInfos, readCell]);

  const pasteRange = useCallback(async () => {
    const active = rangesRef.current[rangesRef.current.length - 1];
    if (!active || !canEditCells) {
      return;
    }
    // The paste lands on the top-left corner of the last rectangle selected.
    const bounds = rangeBounds(active);
    const start = { row: bounds.r0, col: bounds.c0 };
    const buf = clipboardRef.current;

    // Prefer the system clipboard when it holds something else than our own
    // copy (a paste from a spreadsheet or another app). Our own copy is
    // recognised by its text, and then the richer internal values are used.
    let external: string[][] | null = null;
    try {
      const text = await navigator.clipboard?.readText();
      if (text && (!buf || normalizeNewLines(text) !== buf.tsv)) {
        external = parseTsv(text);
      }
    } catch {
      // Clipboard may reject (permissions/focus); fall back to the buffer.
    }

    if (external) {
      applyEdits(pasteTextEdits(external, start, columnInfos(), tableSize()));
    } else if (buf) {
      applyEdits(pasteCopiedEdits(buf, start, columnInfos(), tableSize()));
    }
  }, [canEditCells, applyEdits, columnInfos, tableSize]);

  const clearContents = useCallback(() => {
    if (!canEditCells) {
      return false;
    }
    const grid = selectionGrid(rangesRef.current, tableSize());
    applyEdits(clearEdits(grid, columnInfos(), COMPUTED_FIELD_TYPES));
    return true;
  }, [canEditCells, applyEdits, columnInfos, tableSize]);

  const hasRanges = ranges.length > 0;
  useEffect(() => {
    if (!hasRanges) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const editing =
        !!active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'c' && !editing) {
        copyRange();
      } else if (mod && e.key.toLowerCase() === 'v' && !editing) {
        e.preventDefault();
        void pasteRange();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !editing) {
        e.preventDefault();
        clearContents();
      } else if (e.key === 'Escape') {
        clearRange();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasRanges, copyRange, pasteRange, clearContents, clearRange]);

  const rangeValue = useMemo(
    () => ({
      ranges,
      isActive: ranges.length > 0,
      count: selectedCount,
      beginAt,
      selectColumn,
      selectRow,
      isSelected: isCellSelected,
      copy: copyRange,
      clearContents,
      canEdit: canEditCells,
      clear: clearRange,
    }),
    [
      ranges,
      selectedCount,
      beginAt,
      selectColumn,
      selectRow,
      isCellSelected,
      copyRange,
      clearContents,
      canEditCells,
      clearRange,
    ]
  );

  return (
    <TableSelectionContext.Provider value={selectionValue}>
      <TableFillContext.Provider value={fillValue}>
        <TableCellRangeContext.Provider value={rangeValue}>
          <Fragment>
            <div className="sticky top-0 left-0 z-30 flex w-full min-w-0 max-w-full flex-row justify-between border-b bg-background">
              <ViewTabs />
              <div className="sticky right-0 flex shrink-0 flex-row items-center justify-end bg-background pl-2">
                <div className="invisible flex flex-row items-center group-hover/database:visible">
                  <ViewFullscreenButton />
                  <ViewSettingsPopover />
                </div>
                <ViewQuickSearch />
                <ViewSortButton />
                <ViewFilterButton />
              </div>
            </div>
            <ViewSearchBar />
            <div
              className={`mt-2 w-full min-w-full max-w-full overflow-auto pr-5 ${
                fill || hasRanges ? 'select-none' : ''
              }`}
            >
              <TableViewHeader />
              <TableViewBody />
              <TableViewRecordCreateRow />
              <TableViewSummaryRow />
            </div>
            <TableSelectionBar />
            <TableCellRangeBar />
          </Fragment>
        </TableCellRangeContext.Provider>
      </TableFillContext.Provider>
    </TableSelectionContext.Provider>
  );
};
