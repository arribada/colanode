import {
  BoardElement,
  BoardScene,
  BoardVariable,
  BoardVariables,
  createFormulaContext,
  describeFormulaTokens,
  evaluateFormula,
  formatFormulaValue,
  FormulaContext,
  FormulaToken,
  hasFormulaTokens,
  renderFormulaText,
  resolveBoundBox,
} from '@colanode/core';

// The canvas side of board variables: which box a bound element really has,
// and what its label says once its {{…}} tokens are computed.

export const formulaContextOf = (
  variables: BoardVariables | undefined
): FormulaContext => createFormulaContext(Object.values(variables ?? {}));

/** Variables in table order (fractional index, then name). */
export const orderedVariables = (
  variables: BoardVariables | undefined
): [string, BoardVariable][] =>
  Object.entries(variables ?? {}).sort(([, a], [, b]) => {
    const ia = a.index ?? '';
    const ib = b.index ?? '';
    if (ia !== ib) {
      return ia < ib ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * The scene with every bound width / height computed. Returns the same
 * object when nothing moved, so it can run on every local edit.
 *
 * The result is what gets persisted, which is safe: a bound height keeps the
 * bottom edge where it was (y + h is unchanged), so writing the computed box
 * back and computing it again gives the same box.
 */
export const resolveSceneBindings = (
  scene: BoardScene,
  ctx: FormulaContext
): BoardScene => {
  let next: BoardScene | null = null;
  for (const [id, el] of Object.entries(scene)) {
    if (!el.bindW && !el.bindH) {
      continue;
    }
    const box = resolveBoundBox(el, el, ctx);
    if (
      !close(box.x, el.x) ||
      !close(box.y, el.y) ||
      !close(box.w, el.w) ||
      !close(box.h, el.h)
    ) {
      next ??= { ...scene };
      next[id] = { ...el, x: box.x, y: box.y, w: box.w, h: box.h };
    }
  }
  return next ?? scene;
};

export interface VariableChip {
  name: string;
  display: string;
  error?: string;
  missing?: boolean;
}

export interface ElementDisplay {
  /** The element as drawn: labels with their tokens computed. */
  element: BoardElement;
  /** Hover text: each token's formula, result and inputs. */
  title?: string;
  /** For a `variable` element: what its chip shows. */
  variable?: VariableChip;
}

const bindingLines = (el: BoardElement, ctx: FormulaContext): string[] => {
  const lines: string[] = [];
  for (const [label, src] of [
    ['Width', el.bindW],
    ['Height', el.bindH],
  ] as const) {
    if (!src?.trim()) {
      continue;
    }
    const r = evaluateFormula(src, ctx.lookup);
    lines.push(
      `${label} = ${src} → ${r.ok ? formatFormulaValue(r.value) : `#${r.error}: ${r.reason}`}`
    );
  }
  return lines;
};

/** What one variable shows on a chip, with its unit. */
export const variableChip = (
  variable: BoardVariable | undefined,
  ctx: FormulaContext
): VariableChip => {
  if (!variable) {
    return { name: 'Deleted variable', display: '—', missing: true };
  }
  const r = ctx.lookup(variable.name);
  if (!r.ok) {
    return { name: variable.name, display: `#${r.error}`, error: r.reason };
  }
  const display = formatFormulaValue(
    r.value,
    variable.unit ? { unit: variable.unit } : {}
  );
  return { name: variable.name, display };
};

export const displayElement = (
  el: BoardElement,
  ctx: FormulaContext,
  variables: BoardVariables | undefined
): ElementDisplay => {
  const tokens: FormulaToken[] = [];
  let element = el;

  if (hasFormulaTokens(el.text)) {
    const r = renderFormulaText(el.text!, ctx);
    tokens.push(...r.tokens);
    element = { ...element, text: r.text };
  }
  const label = el.connector?.label;
  if (label && hasFormulaTokens(label)) {
    const r = renderFormulaText(label, ctx);
    tokens.push(...r.tokens);
    element = {
      ...element,
      connector: { ...element.connector, label: r.text },
    };
  }

  const lines = [
    ...(tokens.length > 0 ? [describeFormulaTokens(tokens, ctx)] : []),
    ...bindingLines(el, ctx),
  ];

  if (el.type === 'variable') {
    const variable = el.variableId ? variables?.[el.variableId] : undefined;
    const chip = variableChip(variable, ctx);
    if (variable?.expression) {
      lines.push(`${variable.name} = ${variable.expression}`);
    }
    if (chip.error) {
      lines.push(chip.error);
    }
    if (variable?.note) {
      lines.push(variable.note);
    }
    return {
      element,
      variable: chip,
      ...(lines.length > 0 ? { title: lines.join('\n') } : {}),
    };
  }

  return lines.length > 0 ? { element, title: lines.join('\n') } : { element };
};
