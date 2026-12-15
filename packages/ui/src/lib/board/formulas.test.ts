import { describe, expect, it } from 'vitest';

import { BoardElement, BoardVariables } from '@colanode/core';

import {
  displayElement,
  formulaContextOf,
  orderedVariables,
  resolveSceneBindings,
} from './formulas';

const vars: BoardVariables = {
  v1: { name: 'units', value: 100, index: 'a1' },
  v2: { name: 'price', value: 525, index: 'a2' },
  v3: { name: 'rev', expression: 'units * price', unit: '£', index: 'a3' },
};

const box = (over: Partial<BoardElement> = {}): BoardElement => ({
  id: 'e1',
  type: 'rect',
  x: 0,
  y: 100,
  w: 40,
  h: 50,
  z: 'a0',
  style: {},
  ...over,
});

describe('resolveSceneBindings', () => {
  it('sizes a bound bar and keeps its baseline', () => {
    const scene = { e1: box({ bindH: 'rev / 1000 * 3' }) };
    const out = resolveSceneBindings(scene, formulaContextOf(vars));
    expect(out.e1!.h).toBeCloseTo(157.5);
    expect(out.e1!.y + out.e1!.h).toBeCloseTo(150);
  });

  it('returns the same scene when nothing is bound or nothing moved', () => {
    const ctx = formulaContextOf(vars);
    const plain = { e1: box() };
    expect(resolveSceneBindings(plain, ctx)).toBe(plain);
    const once = resolveSceneBindings(
      { e1: box({ bindH: 'rev / 1000' }) },
      ctx
    );
    expect(resolveSceneBindings(once, ctx)).toBe(once);
  });
});

describe('displayElement', () => {
  it('computes tokens in text and connector labels, and explains them', () => {
    const ctx = formulaContextOf(vars);
    const shown = displayElement(
      box({ text: 'Revenue {{rev | k£, 1}}' }),
      ctx,
      vars
    );
    expect(shown.element.text).toBe('Revenue 52.5k£');
    expect(shown.title).toContain('rev | k£, 1 → 52.5k£');
    expect(shown.title).toContain('rev = 52,500');

    const line = displayElement(
      box({ type: 'connector', connector: { label: '{{units}} units' } }),
      ctx,
      vars
    );
    expect(line.element.connector?.label).toBe('100 units');
  });

  it('leaves an element without tokens untouched', () => {
    const el = box({ text: 'Plain' });
    const shown = displayElement(el, formulaContextOf(vars), vars);
    expect(shown.element).toBe(el);
    expect(shown.title).toBeUndefined();
  });

  it('shows a variable chip with its unit, or says it is gone', () => {
    const ctx = formulaContextOf(vars);
    const chip = displayElement(
      box({ type: 'variable', variableId: 'v3' }),
      ctx,
      vars
    );
    expect(chip.variable).toEqual({ name: 'rev', display: '£52,500' });
    expect(chip.title).toContain('rev = units * price');
    const gone = displayElement(
      box({ type: 'variable', variableId: 'nope' }),
      ctx,
      vars
    );
    expect(gone.variable?.missing).toBe(true);
  });
});

describe('orderedVariables', () => {
  it('follows the table order', () => {
    expect(orderedVariables(vars).map(([, v]) => v.name)).toEqual([
      'units',
      'price',
      'rev',
    ]);
  });
});
