import { describe, expect, it } from 'vitest';

import {
  createFormulaContext,
  evaluateFormula,
  formatFormulaValue,
  formulaTokenSyntaxErrors,
  formulaVariables,
  parseFormulaFormat,
  readVariableInput,
  renameFormulaVariable,
  renameFormulaVariableInText,
  renderFormulaText,
  resolveBoundBox,
} from './board-formula';

const ctxOf = (
  vars: Record<string, number | string>,
  exprs: Record<string, string> = {}
) =>
  createFormulaContext([
    ...Object.entries(vars).map(([name, value]) => ({ name, value })),
    ...Object.entries(exprs).map(([name, expression]) => ({
      name,
      expression,
    })),
  ]);

const value = (src: string, ctx = ctxOf({})) => {
  const r = evaluateFormula(src, ctx.lookup);
  return r.ok ? r.value : `#${r.error}: ${r.reason}`;
};

describe('evaluateFormula', () => {
  it('follows arithmetic precedence', () => {
    expect(value('1 + 2 * 3')).toBe(7);
    expect(value('(1 + 2) * 3')).toBe(9);
    expect(value('10 - 4 - 3')).toBe(3);
    expect(value('-2 * 3')).toBe(-6);
    expect(value('8 / 2 / 2')).toBe(2);
  });

  it('reads % as a postfix hundredth', () => {
    expect(value('30%')).toBeCloseTo(0.3);
    expect(value('200 * 15%')).toBeCloseTo(30);
  });

  it('has round, min, max, sum, if', () => {
    expect(value('round(3.14159, 2)')).toBe(3.14);
    expect(value('round(2.5)')).toBe(3);
    expect(value('min(4, 2, 8)')).toBe(2);
    expect(value('max(4, 2, 8)')).toBe(8);
    expect(value('sum(1, 2, 3)')).toBe(6);
    expect(value('if(2 > 1, "yes", "no")')).toBe('yes');
    expect(value('if(2 <= 1, 1, 0)')).toBe(0);
    expect(value('if(1 != 1, 1, 0)')).toBe(0);
    expect(value('if(1 = 1, 1, 0)')).toBe(1);
  });

  it('only computes the branch if() takes', () => {
    expect(value('if(1 > 0, 5, 1 / 0)')).toBe(5);
  });

  it('reads variables whatever their case', () => {
    const ctx = ctxOf({ Scute_Cost: 160 });
    expect(value('scute_cost * 2', ctx)).toBe(320);
  });

  it('explains what went wrong', () => {
    expect(value('1 / 0')).toBe('#ERR: division by zero');
    expect(value('nope + 1')).toBe('#ERR: unknown variable "nope"');
    expect(value('1 +')).toMatch(/^#ERR: the formula ends too early/);
    expect(value('foo(1)')).toBe('#ERR: unknown function "foo"');
    expect(value('name * 2', ctxOf({ name: 'Scute' }))).toBe(
      '#ERR: "name" is text, not a number'
    );
  });
});

describe('createFormulaContext', () => {
  it('computes a variable from others (acceptance: rev = units * price)', () => {
    const ctx = ctxOf({ units: 100, price: 525 }, { rev: 'units * price' });
    expect(ctx.lookup('rev')).toEqual({ ok: true, value: 52500 });
    expect(formatFormulaValue(52500)).toBe('52,500');
  });

  it('marks both sides of a cycle #CYCLE (acceptance)', () => {
    const ctx = ctxOf({}, { a: 'b + 1', b: 'a + 1' });
    expect(ctx.lookup('a')).toMatchObject({ ok: false, error: 'CYCLE' });
    expect(ctx.lookup('b')).toMatchObject({ ok: false, error: 'CYCLE' });
  });

  it('marks a variable defined from itself #CYCLE', () => {
    const ctx = ctxOf({}, { a: 'a * 2' });
    expect(ctx.lookup('a')).toMatchObject({ ok: false, error: 'CYCLE' });
  });

  it('gives #ERR, not #CYCLE, to a variable that only reads a cycle', () => {
    const ctx = ctxOf({}, { a: 'b + 1', b: 'a + 1', c: 'a * 2' });
    expect(ctx.lookup('c')).toMatchObject({ ok: false, error: 'ERR' });
    expect(ctx.lookup('a')).toMatchObject({ ok: false, error: 'CYCLE' });
  });

  it('computes chains in any order', () => {
    const ctx = ctxOf({ c: 2 }, { a: 'b * 10', b: 'c + 1' });
    expect(ctx.lookup('a')).toEqual({ ok: true, value: 30 });
  });

  it('refuses two variables with the same name', () => {
    const ctx = createFormulaContext([
      { name: 'x', value: 1 },
      { name: 'X', value: 2 },
    ]);
    expect(ctx.lookup('x')).toMatchObject({ ok: false, error: 'ERR' });
  });
});

describe('formatFormulaValue', () => {
  it('formats currency, thousands and percent', () => {
    expect(formatFormulaValue(145, parseFormulaFormat('£, 0'))).toBe('£145');
    expect(formatFormulaValue(52500, parseFormulaFormat('£, 0'))).toBe(
      '£52,500'
    );
    expect(formatFormulaValue(52500, parseFormulaFormat('k£, 1'))).toBe(
      '52.5k£'
    );
    expect(formatFormulaValue(0.3, parseFormulaFormat('%, 0'))).toBe('30%');
    expect(formatFormulaValue(12, parseFormulaFormat('units'))).toBe(
      '12 units'
    );
    expect(formatFormulaValue(-145, parseFormulaFormat('£, 0'))).toBe('-£145');
    expect(formatFormulaValue(1 / 3)).toBe('0.33');
    expect(formatFormulaValue(2.5, parseFormulaFormat('2'))).toBe('2.50');
  });

  it('does not scale a unit that only starts with k', () => {
    expect(formatFormulaValue(12, parseFormulaFormat('kg'))).toBe('12 kg');
  });
});

describe('renderFormulaText', () => {
  it('updates every token when the variable changes (acceptance)', () => {
    const text = 'Cost {{cost | £, 0}}';
    expect(renderFormulaText(text, ctxOf({ cost: 160 })).text).toBe(
      'Cost £160'
    );
    expect(renderFormulaText(text, ctxOf({ cost: 145 })).text).toBe(
      'Cost £145'
    );
  });

  it('shows #ERR for a bad token and keeps the rest (acceptance)', () => {
    const r = renderFormulaText('Total: {{missing * 2}} per unit', ctxOf({}));
    expect(r.text).toBe('Total: #ERR per unit');
    expect(r.tokens[0]).toMatchObject({
      ok: false,
      reason: 'unknown variable "missing"',
    });
  });

  it('lists the variables a token reads', () => {
    const r = renderFormulaText('{{a * b + a}}', ctxOf({ a: 1, b: 2 }));
    expect(r.tokens[0]!.variables).toEqual(['a', 'b']);
    expect(formulaVariables('a * B + A')).toEqual(['a', 'B']);
  });

  it('leaves text without tokens alone', () => {
    expect(renderFormulaText('no {tokens} here', ctxOf({})).text).toBe(
      'no {tokens} here'
    );
  });

  it('reports token syntax errors by token', () => {
    expect(formulaTokenSyntaxErrors('ok {{1+1}} bad {{2 *}}')).toEqual([
      '{{2 *}}: the formula ends too early',
    ]);
  });
});

describe('resolveBoundBox', () => {
  it('grows a bar upward from its baseline (acceptance)', () => {
    const box = { x: 0, y: 100, w: 40, h: 50 }; // baseline at y = 150
    const small = resolveBoundBox(
      box,
      { bindH: 'rev / 1000 * 3' },
      ctxOf({ units: 100, price: 525 }, { rev: 'units * price' })
    );
    expect(small.h).toBeCloseTo(157.5);
    expect(small.y + small.h).toBeCloseTo(150);
    const big = resolveBoundBox(
      small,
      { bindH: 'rev / 1000 * 3' },
      ctxOf({ units: 200, price: 525 }, { rev: 'units * price' })
    );
    expect(big.h).toBeCloseTo(315);
    expect(big.y + big.h).toBeCloseTo(150);
  });

  it('keeps the stored size when the formula fails', () => {
    const r = resolveBoundBox(
      { x: 1, y: 2, w: 3, h: 4 },
      { bindW: 'nope' },
      ctxOf({})
    );
    expect(r).toMatchObject({ x: 1, y: 2, w: 3, h: 4 });
    expect(r.errors).toEqual(['width: unknown variable "nope"']);
  });
});

describe('readVariableInput', () => {
  const known = new Set(['units', 'price']);
  it('reads numbers, percentages, formulas and text', () => {
    expect(readVariableInput('1,250', known)).toEqual({ value: 1250 });
    expect(readVariableInput('30%', known)).toEqual({ value: 0.3 });
    expect(readVariableInput('units * price', known)).toEqual({
      expression: 'units * price',
    });
    expect(readVariableInput('=other * 2', known)).toEqual({
      expression: 'other * 2',
    });
    expect(readVariableInput('Scute tag', known)).toEqual({
      value: 'Scute tag',
    });
    expect(readVariableInput('Scute', known)).toEqual({ value: 'Scute' });
    expect(readVariableInput("'units", known)).toEqual({ value: 'units' });
  });
});

describe('renameFormulaVariable', () => {
  it('renames references, whatever their case, and nothing else', () => {
    expect(
      renameFormulaVariable('Cost * 2 + cost_x + max(cost, 1)', 'cost', 'price')
    ).toBe('price * 2 + cost_x + max(price, 1)');
    expect(
      renameFormulaVariable('if(a = "cost", cost, 1e5)', 'cost', 'p')
    ).toBe('if(a = "cost", p, 1e5)');
    expect(renameFormulaVariable('sum(1) + sum', 'sum', 'total')).toBe(
      'sum(1) + total'
    );
  });

  it('renames inside tokens and keeps their format and the text around', () => {
    expect(
      renameFormulaVariableInText(
        'Cost {{cost | £, 0}} and {{cost*2}} (cost)',
        'cost',
        'unit_cost'
      )
    ).toBe('Cost {{unit_cost | £, 0}} and {{unit_cost*2}} (cost)');
  });
});
