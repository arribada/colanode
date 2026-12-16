import { MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import {
  BoardVariable,
  BoardVariables,
  boardVariableKey,
  formatFormulaValue,
  FormulaContext,
  isValidBoardVariableName,
} from '@colanode/core';
import { orderedVariables } from '@colanode/ui/lib/board/formulas';
import { cn } from '@colanode/ui/lib/utils';

interface BoardVariablesProps {
  variables: BoardVariables | undefined;
  ctx: FormulaContext;
  canEdit: boolean;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  /** The value cell as typed; the canvas decides number, text or formula. */
  onValue: (id: string, input: string) => void;
  onChange: (id: string, patch: { unit?: string; note?: string }) => void;
  onDelete: (id: string) => void;
  onPlace: (id: string) => void;
  onClose: () => void;
}

/** What a value cell shows when it is not being edited. */
export const variableInputText = (v: BoardVariable): string =>
  v.expression !== undefined && v.expression !== ''
    ? `=${v.expression}`
    : v.value === undefined
      ? ''
      : String(v.value);

/**
 * A cell that edits a draft and commits on Enter or when it loses focus, so
 * typing a long formula does not recompute the board — and fill the undo
 * history — at every keystroke. Escape puts the stored value back.
 */
export const Cell = ({
  value,
  onCommit,
  validate,
  disabled,
  placeholder,
  className,
  label,
}: {
  value: string;
  onCommit: (value: string) => void;
  validate?: (value: string) => string | null;
  disabled: boolean;
  placeholder?: string;
  className?: string;
  label: string;
}) => {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  // Escape blurs too; the flag keeps that blur from saving the draft.
  const cancelled = useRef(false);
  useEffect(() => {
    if (!focused) {
      setDraft(value);
    }
  }, [value, focused]);
  const error = validate && draft !== value ? validate(draft) : null;
  const commit = () => {
    if (draft !== value && !error) {
      onCommit(draft);
    }
  };
  return (
    <input
      type="text"
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={!!error}
      title={error ?? undefined}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        if (cancelled.current || error) {
          setDraft(value);
        } else {
          commit();
        }
        cancelled.current = false;
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
        if (e.key === 'Escape') {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      className={cn(
        'min-w-0 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs outline-none hover:border-border focus:border-primary disabled:hover:border-transparent',
        error && 'border-red-500 focus:border-red-500',
        className
      )}
    />
  );
};

export const BoardVariablesPanel = ({
  variables,
  ctx,
  canEdit,
  onAdd,
  onRename,
  onValue,
  onChange,
  onDelete,
  onPlace,
  onClose,
}: BoardVariablesProps) => {
  const [query, setQuery] = useState('');
  const rows = orderedVariables(variables);
  const q = query.trim().toLowerCase();
  const shown = q
    ? rows.filter(([, v]) =>
        [v.name, v.note ?? '', variableInputText(v)].some((s) =>
          s.toLowerCase().includes(q)
        )
      )
    : rows;

  const nameError = (id: string) => (name: string) => {
    const trimmed = name.trim();
    if (!isValidBoardVariableName(trimmed)) {
      return 'Letters, digits and _ only, not starting with a digit';
    }
    const taken = rows.some(
      ([other, v]) =>
        other !== id && boardVariableKey(v.name) === boardVariableKey(trimmed)
    );
    return taken ? `Another variable is already called ${trimmed}` : null;
  };

  return (
    <div className="pointer-events-auto absolute right-3 top-20 z-30 flex max-h-[70vh] w-[26rem] max-w-[calc(100vw-1.5rem)] flex-col rounded-lg border border-border bg-background/95 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span className="text-xs font-medium">
          Variables
          <span className="pl-1.5 text-muted-foreground">{rows.length}</span>
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-border px-1.5">
          <Search className="size-3 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Search"
            aria-label="Search variables"
            className="min-w-0 flex-1 bg-transparent py-0.5 text-xs outline-none"
          />
        </div>
        <div className="flex items-center gap-1">
          {canEdit && (
            <button
              type="button"
              onClick={onAdd}
              title="Add a variable"
              aria-label="Add a variable"
              className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Plus className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close variables"
            className="rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            ✕
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-3 py-4 text-xs leading-relaxed text-muted-foreground">
          No variables yet. Add one, then write{' '}
          <code className="rounded bg-muted px-1">{'{{name}}'}</code> in any
          text on the board to show its value there.
        </p>
      ) : (
        <ul className="flex-1 divide-y divide-border overflow-y-auto">
          {shown.map(([id, v]) => {
            const r = ctx.lookup(v.name);
            const result = r.ok
              ? formatFormulaValue(r.value, v.unit ? { unit: v.unit } : {})
              : `#${r.error}`;
            return (
              <li key={id} className="group flex flex-col gap-0.5 px-2 py-1.5">
                <div className="flex items-center gap-1">
                  <Cell
                    label="Name"
                    value={v.name}
                    disabled={!canEdit}
                    validate={nameError(id)}
                    onCommit={(name) => onRename(id, name.trim())}
                    className="w-32 shrink-0 font-mono"
                  />
                  <span className="text-xs text-muted-foreground">=</span>
                  <Cell
                    label="Value or formula"
                    value={variableInputText(v)}
                    disabled={!canEdit}
                    placeholder="160, 30%, units * price"
                    onCommit={(input) => onValue(id, input)}
                    className="flex-1 font-mono"
                  />
                  <span
                    title={r.ok ? undefined : r.reason}
                    className={cn(
                      'w-24 shrink-0 truncate text-right text-xs font-semibold tabular-nums',
                      !r.ok && 'text-red-600'
                    )}
                  >
                    {result}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Cell
                    label="Unit"
                    value={v.unit ?? ''}
                    disabled={!canEdit}
                    placeholder="unit"
                    onCommit={(unit) => onChange(id, { unit: unit.trim() })}
                    className="w-16 shrink-0 text-muted-foreground"
                  />
                  <Cell
                    label="Note"
                    value={v.note ?? ''}
                    disabled={!canEdit}
                    placeholder="note"
                    onCommit={(note) => onChange(id, { note: note.trim() })}
                    className="flex-1 text-muted-foreground"
                  />
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPlace(id)}
                        title="Put this variable on the board"
                        aria-label={`Put ${v.name} on the board`}
                        className="rounded p-0.5 text-muted-foreground opacity-60 hover:bg-accent hover:text-foreground group-hover:opacity-100"
                      >
                        <MapPin className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(id)}
                        title="Delete this variable"
                        aria-label={`Delete ${v.name}`}
                        className="rounded p-0.5 text-muted-foreground opacity-60 hover:bg-accent hover:text-red-600 group-hover:opacity-100"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
          {shown.length === 0 && (
            <li className="px-3 py-3 text-xs text-muted-foreground">
              No variable matches “{query}”.
            </li>
          )}
        </ul>
      )}

      <p className="border-t border-border px-3 py-1.5 text-[10px] leading-snug text-muted-foreground">
        In any text: <code>{'{{cost | £, 0}}'}</code>,{' '}
        <code>{'{{rev | k£, 1}}'}</code>, <code>{'{{rate | %, 0}}'}</code>.
        Formulas: + − × ÷ ( ), 30%, round, min, max, sum, if. Start a value with
        = to force a formula, with ' to force text.
      </p>
    </div>
  );
};
