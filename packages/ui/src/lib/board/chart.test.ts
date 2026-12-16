import { describe, expect, it } from 'vitest';

import { BoardChart, createFormulaContext } from '@colanode/core';

import {
  CHART_PALETTE,
  evaluateChart,
  labelInkOn,
  layoutChart,
  niceTicks,
} from './chart';

const ctx = createFormulaContext([
  { name: 'units', value: 100 },
  { name: 'price', value: 525 },
]);

const box = { x: 0, y: 0, w: 420, h: 280 };

const chart = (over: Partial<BoardChart> = {}): BoardChart => ({
  kind: 'bar',
  series: ['Cost'],
  rows: [
    { label: 'A', values: ['10'] },
    { label: 'B', values: ['20'] },
  ],
  ...over,
});

const heights = (d: string) => {
  // The y values of a vertical bar path: base first, data end second.
  const ys = [...d.matchAll(/[ML] [\d.-]+ ([\d.-]+)/g)].map((m) =>
    Number(m[1])
  );
  return ys;
};

describe('niceTicks', () => {
  it('covers the data with round steps from zero', () => {
    expect(niceTicks(0, 52500)).toEqual({
      lo: 0,
      hi: 60000,
      ticks: [0, 20000, 40000, 60000],
    });
    expect(niceTicks(-12, 30).lo).toBeLessThanOrEqual(-12);
    expect(niceTicks(0, 0)).toMatchObject({ lo: 0, hi: 1 });
  });

  it('never steps below 1 when every value is whole', () => {
    expect(niceTicks(0, 1, 4, true).ticks).toEqual([0, 1]);
    expect(niceTicks(0, 3, 4, true).ticks).toEqual([0, 1, 2, 3]);
    expect(niceTicks(0, 1).ticks).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

describe('evaluateChart', () => {
  it('computes formula cells and reports the ones that fail', () => {
    const data = evaluateChart(
      chart({
        unit: '£',
        decimals: 0,
        rows: [
          { label: 'Revenue', values: ['units * price'] },
          { label: 'Bad', values: ['nope'] },
          { label: 'Empty', values: [''] },
        ],
      }),
      ctx
    );
    expect(data.rows[0]!.cells[0]).toEqual({
      value: 52500,
      display: '£52,500',
    });
    expect(data.rows[1]!.cells[0]!.value).toBeNull();
    expect(data.rows[2]!.cells[0]).toEqual({ value: null, display: '' });
    expect(data.errors).toEqual(['Bad · Cost: unknown variable "nope"']);
  });
});

describe('layoutChart', () => {
  it('draws bars proportional to their values, from one baseline', () => {
    const c = chart();
    const layout = layoutChart(c, evaluateChart(c, ctx), box);
    expect(layout.bars).toHaveLength(2);
    const [a, b] = layout.bars.map((bar) => heights(bar.d));
    const base = layout.baseline!.y1;
    expect(a![0]).toBeCloseTo(base);
    expect(b![0]).toBeCloseTo(base);
    // B (20) reaches twice as high above the baseline as A (10). The data end
    // is the corner point after the rounded curve's start.
    const topOf = (d: string) => Number(/Q [\d.-]+ ([\d.-]+)/.exec(d)![1]);
    expect(base - topOf(layout.bars[1]!.d)).toBeCloseTo(
      2 * (base - topOf(layout.bars[0]!.d))
    );
    expect(layout.legend).toHaveLength(0); // one series: the title names it
  });

  it('keeps bars at most 24 wide and gives each series its fixed colour', () => {
    const c = chart({
      series: ['Cost', 'Price'],
      rows: [{ label: 'A', values: ['1', '2'] }],
    });
    const layout = layoutChart(c, evaluateChart(c, ctx), { ...box, w: 2000 });
    expect(layout.bars.map((b) => b.color)).toEqual(CHART_PALETTE.slice(0, 2));
    for (const bar of layout.bars) {
      const xs = [...bar.d.matchAll(/[ML] ([\d.-]+) /g)].map((m) =>
        Number(m[1])
      );
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(24.001);
    }
    expect(layout.legend.map((l) => l.text)).toEqual(['Cost', 'Price']);
  });

  it('stacks series and labels the total', () => {
    const c = chart({
      kind: 'stacked',
      series: ['Parts', 'Labour'],
      rows: [{ label: 'Scute', values: ['100', '60'] }],
    });
    const layout = layoutChart(c, evaluateChart(c, ctx), box);
    expect(layout.bars).toHaveLength(2);
    expect(layout.texts.some((t) => t.text === '160')).toBe(true);
  });

  it('breaks a line where a value is missing instead of dropping to zero', () => {
    const c = chart({
      kind: 'line',
      rows: [
        { label: 'Jan', values: ['1'] },
        { label: 'Feb', values: [''] },
        { label: 'Mar', values: ['3'] },
      ],
    });
    const layout = layoutChart(c, evaluateChart(c, ctx), box);
    expect(layout.lines[0]!.markers).toHaveLength(2);
    expect(layout.lines[0]!.d.match(/M/g)).toHaveLength(2);
  });

  it('fills an area chart down to the baseline', () => {
    const c = chart({ kind: 'area' });
    const layout = layoutChart(c, evaluateChart(c, ctx), box);
    expect(layout.lines[0]!.area).toBeDefined();
  });

  it('cuts a pie in shares of the first series, with percentages', () => {
    const c = chart({
      kind: 'donut',
      series: ['Share', 'Ignored'],
      rows: [
        { label: 'A', values: ['1', '9'] },
        { label: 'B', values: ['3', '9'] },
      ],
    });
    const layout = layoutChart(c, evaluateChart(c, ctx), box);
    expect(layout.slices.map((s) => s.title)).toEqual([
      'A: 1 (25%)',
      'B: 3 (75%)',
    ]);
    expect(layout.texts.map((t) => t.text)).toEqual(
      expect.arrayContaining(['25%', '75%', '4'])
    );
  });

  it('folds pie slices past eight into Other, never a ninth colour', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({
      label: `S${i}`,
      values: [String(10 - i)],
    }));
    const c = chart({ kind: 'pie', rows });
    const layout = layoutChart(c, evaluateChart(c, ctx), box);
    expect(layout.slices).toHaveLength(8);
    expect(layout.slices[7]!.title).toMatch(/^Other/);
  });

  it('draws eight series at most and says how many it left out', () => {
    const series = Array.from({ length: 10 }, (_, i) => `S${i}`);
    const c = chart({
      series,
      rows: [{ label: 'A', values: series.map(() => '1') }],
    });
    const layout = layoutChart(c, evaluateChart(c, ctx), box);
    expect(layout.bars).toHaveLength(8);
    expect(layout.note?.text).toMatch(/2 more series not drawn/);
  });

  it('says when there is nothing to draw', () => {
    const c = chart({ rows: [] });
    expect(layoutChart(c, evaluateChart(c, ctx), box).empty).toBeDefined();
  });
});

describe('labelInkOn', () => {
  it('puts ink on light fills and white on dark ones', () => {
    expect(labelInkOn('#eda100')).toBe('#1f2937');
    expect(labelInkOn('#4a3aa7')).toBe('#ffffff');
  });
});
