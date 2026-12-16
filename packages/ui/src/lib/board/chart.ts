// ABOUTME: Geometry of a board chart element: scales, bars, lines, slices, legend
// ABOUTME: and labels, computed from its formula table. Pure, so it can be tested.
import {
  BoardChart,
  BoardChartCell,
  BoardChartData,
  boardChartFormat,
  evaluateBoardChart,
  formatFormulaValue,
} from '@colanode/core';

// The wiki's categorical order (styles/editor.css .viz-palette, light), as
// literal colours: the board is white in both themes, and an exported PNG or
// SVG has no stylesheet to resolve a CSS variable from. Validated on white
// with the dataviz checks: all pass, three slots under 3:1 contrast, which
// is why values are labelled and the data table sits in the chart panel.
export const CHART_PALETTE = [
  '#2a78d6',
  '#eb6834',
  '#1baf7a',
  '#eda100',
  '#e87ba4',
  '#008300',
  '#4a3aa7',
  '#e34948',
];

export const CHART_INK = {
  primary: '#1f2937',
  secondary: '#475569',
  muted: '#64748b',
  grid: '#e2e8f0',
  axis: '#94a3b8',
  surface: '#ffffff',
};

const PAD = 12;
const TITLE_SIZE = 13;
const TEXT_SIZE = 11;
const MAX_BAR = 24;
const GAP = 2;

const charWidth = (size: number) => size * 0.55;
const textWidth = (text: string, size: number) => text.length * charWidth(size);

const fit = (text: string, width: number, size: number): string => {
  const max = Math.floor(width / charWidth(size));
  if (max <= 1) {
    return '';
  }
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

// ---------------------------------------------------------------------------
// Values: computed in core, so the MCP tools read the same numbers.
// ---------------------------------------------------------------------------

export type ChartCell = BoardChartCell;
export type ChartData = BoardChartData;
export const evaluateChart = evaluateBoardChart;
export const chartFormat = boardChartFormat;

// ---------------------------------------------------------------------------
// Scale
// ---------------------------------------------------------------------------

/** Round ticks (1, 2 or 5 times a power of ten) covering [min, max]. */
export const niceTicks = (
  min: number,
  max: number,
  count = 4,
  // Every value is a whole number (a count of records, say): a step below 1
  // would print 0.25 records.
  integral = false
): { lo: number; hi: number; ticks: number[] } => {
  let lo = Math.min(0, min);
  let hi = Math.max(0, max);
  if (lo === hi) {
    hi = lo + 1;
  }
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const nice =
    [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ??
    10 * power;
  const step = integral ? Math.max(1, Math.ceil(nice)) : nice;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 1e6; v += step) {
    ticks.push(Math.round(v / step) * step);
  }
  return { lo, hi, ticks };
};

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export interface ChartText {
  x: number;
  y: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
  fill?: string;
  size?: number;
  weight?: number;
}

export interface ChartMark {
  d: string;
  color: string;
  title: string;
}

export interface ChartLine {
  d: string;
  area?: string;
  color: string;
  markers: { x: number; y: number; title: string }[];
}

export interface ChartLayout {
  texts: ChartText[];
  legend: { x: number; y: number; color: string; text: string }[];
  grid: { x1: number; y1: number; x2: number; y2: number }[];
  baseline?: { x1: number; y1: number; x2: number; y2: number };
  bars: ChartMark[];
  lines: ChartLine[];
  slices: ChartMark[];
  note?: { x: number; y: number; text: string; title: string };
  empty?: { x: number; y: number; text: string };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A column or bar with its data end rounded and the baseline end square.
 * `horizontal` grows rightward (or leftward when negative).
 */
const barPath = (
  base: number,
  end: number,
  across: number,
  thickness: number,
  horizontal: boolean
): string => {
  const length = Math.abs(end - base);
  const r = Math.min(4, thickness / 2, length);
  const dir = end < base ? -1 : 1;
  if (!horizontal) {
    // x across, y along. dir -1 = the bar goes up (smaller y).
    const x0 = across;
    const x1 = across + thickness;
    return [
      `M ${x0} ${base}`,
      `L ${x0} ${end - dir * r}`,
      `Q ${x0} ${end} ${x0 + r} ${end}`,
      `L ${x1 - r} ${end}`,
      `Q ${x1} ${end} ${x1} ${end - dir * r}`,
      `L ${x1} ${base} Z`,
    ].join(' ');
  }
  const y0 = across;
  const y1 = across + thickness;
  return [
    `M ${base} ${y0}`,
    `L ${end - dir * r} ${y0}`,
    `Q ${end} ${y0} ${end} ${y0 + r}`,
    `L ${end} ${y1 - r}`,
    `Q ${end} ${y1} ${end - dir * r} ${y1}`,
    `L ${base} ${y1} Z`,
  ].join(' ');
};

const rectPath = (x: number, y: number, w: number, h: number) =>
  `M ${x} ${y} h ${w} v ${h} h ${-w} Z`;

const legendRows = (
  items: { color: string; text: string }[],
  x: number,
  y: number,
  width: number
) => {
  const placed: ChartLayout['legend'] = [];
  let cx = x;
  let cy = y;
  for (const item of items) {
    const text = fit(item.text, width - 14, TEXT_SIZE);
    const w = 12 + textWidth(text, TEXT_SIZE) + 14;
    if (cx > x && cx + w > x + width) {
      cx = x;
      cy += 16;
    }
    placed.push({ x: cx, y: cy, color: item.color, text });
    cx += w;
  }
  return { placed, height: items.length > 0 ? cy - y + 16 : 0 };
};

/**
 * Where everything of a chart goes inside its element box. Series past the
 * eighth are not drawn (never a cycled or generated colour), and the note
 * at the bottom says so; so do cells that could not be computed.
 */
export const layoutChart = (
  chart: BoardChart,
  data: ChartData,
  box: Box
): ChartLayout => {
  const layout: ChartLayout = {
    texts: [],
    legend: [],
    grid: [],
    bars: [],
    lines: [],
    slices: [],
  };
  const format = chartFormat(chart);
  const fmt = (v: number) => formatFormulaValue(v, format);
  const left = box.x + PAD;
  const right = box.x + box.w - PAD;
  const width = Math.max(20, right - left);
  let top = box.y + PAD;
  let bottom = box.y + box.h - PAD;

  if (chart.title?.trim()) {
    layout.texts.push({
      x: left,
      y: top + TITLE_SIZE,
      text: fit(chart.title.trim(), width, TITLE_SIZE),
      anchor: 'start',
      size: TITLE_SIZE,
      weight: 600,
      fill: CHART_INK.primary,
    });
    top += TITLE_SIZE + 8;
  }

  const isPie = chart.kind === 'pie' || chart.kind === 'donut';
  const drawn = data.series.slice(0, CHART_PALETTE.length);
  const notes: string[] = [];
  if (!isPie && data.series.length > drawn.length) {
    notes.push(
      `${data.series.length - drawn.length} more series not drawn (8 at most)`
    );
  }
  if (data.errors.length > 0) {
    notes.push(
      `${data.errors.length} value${data.errors.length === 1 ? '' : 's'} not computed`
    );
  }
  if (notes.length > 0) {
    layout.note = {
      x: left,
      y: bottom,
      text: fit(`⚠ ${notes.join(' · ')}`, width, 10),
      title: data.errors.join('\n'),
    };
    bottom -= 14;
  }

  const rows = data.rows;
  if (rows.length === 0) {
    layout.empty = {
      x: box.x + box.w / 2,
      y: (top + bottom) / 2,
      text: 'No data yet: double-click to add rows',
    };
    return layout;
  }

  if (isPie) {
    // One slice per row, from the first series. Past eight, the smallest
    // fold into "Other" rather than taking generated colours.
    let slices = rows
      .map((row) => ({ label: row.label, value: row.cells[0]?.value ?? 0 }))
      .filter((s) => s.value > 0);
    if (slices.length > CHART_PALETTE.length) {
      const sorted = [...slices].sort((a, b) => b.value - a.value);
      const kept = sorted.slice(0, CHART_PALETTE.length - 1);
      const rest = sorted.slice(CHART_PALETTE.length - 1);
      slices = [
        ...slices.filter((s) => kept.includes(s)),
        { label: 'Other', value: rest.reduce((t, s) => t + s.value, 0) },
      ];
    }
    const total = slices.reduce((t, s) => t + s.value, 0);
    const legend = legendRows(
      slices.map((s, i) => ({ color: CHART_PALETTE[i]!, text: s.label })),
      left,
      top + 8,
      width
    );
    if (slices.length >= 2) {
      layout.legend = legend.placed;
      top += legend.height + 4;
    }
    if (total <= 0) {
      layout.empty = {
        x: box.x + box.w / 2,
        y: (top + bottom) / 2,
        text: 'Nothing above zero to show',
      };
      return layout;
    }
    const cx = box.x + box.w / 2;
    const cy = (top + bottom) / 2;
    const R = Math.max(8, Math.min(width, bottom - top) / 2 - 2);
    const inner = chart.kind === 'donut' ? R * 0.6 : 0;
    let angle = -Math.PI / 2;
    slices.forEach((slice, i) => {
      const share = slice.value / total;
      const sweep = share * Math.PI * 2;
      const a0 = angle;
      const a1 = angle + sweep;
      angle = a1;
      const color = CHART_PALETTE[i]!;
      const pt = (r: number, a: number) =>
        `${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}`;
      const large = sweep > Math.PI ? 1 : 0;
      let d: string;
      if (share >= 0.9999) {
        // A full circle cannot be one arc.
        d = inner
          ? `M ${pt(R, 0)} A ${R} ${R} 0 1 1 ${pt(R, Math.PI)} A ${R} ${R} 0 1 1 ${pt(R, 0)} M ${pt(inner, 0)} A ${inner} ${inner} 0 1 0 ${pt(inner, Math.PI)} A ${inner} ${inner} 0 1 0 ${pt(inner, 0)} Z`
          : `M ${pt(R, 0)} A ${R} ${R} 0 1 1 ${pt(R, Math.PI)} A ${R} ${R} 0 1 1 ${pt(R, 0)} Z`;
      } else if (inner) {
        d = `M ${pt(R, a0)} A ${R} ${R} 0 ${large} 1 ${pt(R, a1)} L ${pt(inner, a1)} A ${inner} ${inner} 0 ${large} 0 ${pt(inner, a0)} Z`;
      } else {
        d = `M ${cx} ${cy} L ${pt(R, a0)} A ${R} ${R} 0 ${large} 1 ${pt(R, a1)} Z`;
      }
      const pct = `${Math.round(share * 100)}%`;
      layout.slices.push({
        d,
        color,
        title: `${slice.label}: ${fmt(slice.value)} (${pct})`,
      });
      if (share >= 0.08 && R >= 40) {
        const mid = (a0 + a1) / 2;
        const lr = inner ? (R + inner) / 2 : R * 0.62;
        layout.texts.push({
          x: cx + lr * Math.cos(mid),
          y: cy + lr * Math.sin(mid) + 4,
          text: pct,
          anchor: 'middle',
          fill: labelInkOn(color),
          weight: 600,
        });
      }
    });
    if (inner && inner >= 28) {
      layout.texts.push({
        x: cx,
        y: cy + 5,
        text: fit(fmt(total), inner * 1.6, 14),
        anchor: 'middle',
        size: 14,
        weight: 600,
        fill: CHART_INK.primary,
      });
    }
    return layout;
  }

  if (drawn.length >= 2) {
    const legend = legendRows(
      drawn.map((name, i) => ({ color: CHART_PALETTE[i]!, text: name })),
      left,
      top + 8,
      width
    );
    layout.legend = legend.placed;
    top += legend.height + 4;
  }

  const stacked = chart.kind === 'stacked';
  const horizontal = chart.kind === 'hbar';
  const values: number[] = [];
  for (const row of rows) {
    if (stacked) {
      let pos = 0;
      let neg = 0;
      for (const cell of row.cells.slice(0, drawn.length)) {
        if (cell.value !== null) {
          if (cell.value >= 0) {
            pos += cell.value;
          } else {
            neg += cell.value;
          }
        }
      }
      values.push(pos, neg);
    } else {
      for (const cell of row.cells.slice(0, drawn.length)) {
        if (cell.value !== null) {
          values.push(cell.value);
        }
      }
    }
  }
  const { lo, hi, ticks } = niceTicks(
    Math.min(0, ...values),
    Math.max(0, ...values),
    4,
    values.every((v) => Number.isInteger(v))
  );
  const showValues = chart.valueLabels !== false;
  const n = rows.length;

  if (horizontal) {
    const catW = Math.min(
      width * 0.4,
      Math.max(...rows.map((r) => textWidth(r.label, TEXT_SIZE))) + 8
    );
    const tail = showValues
      ? Math.max(...values.map((v) => textWidth(fmt(v), TEXT_SIZE))) + 6
      : 8;
    const plot = {
      x: left + catW,
      y: top + 4,
      w: Math.max(10, width - catW - tail),
      h: Math.max(10, bottom - 16 - (top + 4)),
    };
    const sx = (v: number) => plot.x + ((v - lo) / (hi - lo)) * plot.w;
    for (const t of ticks) {
      const x = sx(t);
      layout.grid.push({ x1: x, y1: plot.y, x2: x, y2: plot.y + plot.h });
      layout.texts.push({
        x,
        y: plot.y + plot.h + 13,
        text: fmt(t),
        anchor: 'middle',
        fill: CHART_INK.muted,
      });
    }
    layout.baseline = {
      x1: sx(0),
      y1: plot.y,
      x2: sx(0),
      y2: plot.y + plot.h,
    };
    const band = plot.h / n;
    const k = drawn.length;
    const group = Math.min(band * 0.72, k * MAX_BAR + (k - 1) * GAP);
    const thick = Math.min(MAX_BAR, (group - (k - 1) * GAP) / k);
    rows.forEach((row, ri) => {
      const center = plot.y + band * (ri + 0.5);
      layout.texts.push({
        x: plot.x - 6,
        y: center + 4,
        text: fit(row.label, catW - 6, TEXT_SIZE),
        anchor: 'end',
        fill: CHART_INK.secondary,
      });
      const start = center - (k * thick + (k - 1) * GAP) / 2;
      row.cells.slice(0, k).forEach((cell, si) => {
        if (cell.value === null) {
          return;
        }
        const y = start + si * (thick + GAP);
        const end = sx(cell.value);
        layout.bars.push({
          d: barPath(sx(0), end, y, thick, true),
          color: CHART_PALETTE[si]!,
          title: `${data.series[si]} · ${row.label}: ${cell.display}`,
        });
        if (showValues) {
          layout.texts.push({
            x: cell.value >= 0 ? end + 4 : end - 4,
            y: y + thick / 2 + 4,
            text: cell.display,
            anchor: cell.value >= 0 ? 'start' : 'end',
            fill: CHART_INK.secondary,
          });
        }
      });
    });
    return layout;
  }

  // Vertical: bar, stacked, line, area.
  const yLabelW =
    Math.max(...ticks.map((t) => textWidth(fmt(t), TEXT_SIZE))) + 6;
  const headroom = showValues ? 14 : 4;
  const plot = {
    x: left + yLabelW,
    y: top + headroom,
    w: Math.max(10, width - yLabelW),
    h: Math.max(10, bottom - 16 - (top + headroom)),
  };
  const sy = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo)) * plot.h;
  for (const t of ticks) {
    const y = sy(t);
    layout.grid.push({ x1: plot.x, y1: y, x2: plot.x + plot.w, y2: y });
    layout.texts.push({
      x: plot.x - 6,
      y: y + 4,
      text: fmt(t),
      anchor: 'end',
      fill: CHART_INK.muted,
    });
  }
  const zero = sy(0);
  layout.baseline = { x1: plot.x, y1: zero, x2: plot.x + plot.w, y2: zero };
  const band = plot.w / n;
  rows.forEach((row, ri) => {
    layout.texts.push({
      x: plot.x + band * (ri + 0.5),
      y: plot.y + plot.h + 13,
      text: fit(row.label, band - 4, TEXT_SIZE),
      anchor: 'middle',
      fill: CHART_INK.secondary,
    });
  });

  const k = drawn.length;
  if (chart.kind === 'bar') {
    const group = Math.min(band * 0.72, k * MAX_BAR + (k - 1) * GAP);
    const thick = Math.min(MAX_BAR, (group - (k - 1) * GAP) / k);
    // A number on every bar turns into noise past a dozen.
    const labelBars = showValues && n * k <= 12;
    rows.forEach((row, ri) => {
      const center = plot.x + band * (ri + 0.5);
      const start = center - (k * thick + (k - 1) * GAP) / 2;
      row.cells.slice(0, k).forEach((cell, si) => {
        if (cell.value === null) {
          return;
        }
        const x = start + si * (thick + GAP);
        const end = sy(cell.value);
        layout.bars.push({
          d: barPath(zero, end, x, thick, false),
          color: CHART_PALETTE[si]!,
          title: `${data.series[si]} · ${row.label}: ${cell.display}`,
        });
        if (labelBars) {
          layout.texts.push({
            x: x + thick / 2,
            y: cell.value >= 0 ? end - 4 : end + 12,
            text: cell.display,
            anchor: 'middle',
            fill: CHART_INK.secondary,
          });
        }
      });
    });
    return layout;
  }

  if (stacked) {
    const thick = Math.min(MAX_BAR, band * 0.6);
    rows.forEach((row, ri) => {
      const x = plot.x + band * (ri + 0.5) - thick / 2;
      let pos = 0;
      let neg = 0;
      const cells = row.cells.slice(0, k);
      const lastPos = cells.reduce(
        (last, c, i) => (c.value !== null && c.value > 0 ? i : last),
        -1
      );
      const lastNeg = cells.reduce(
        (last, c, i) => (c.value !== null && c.value < 0 ? i : last),
        -1
      );
      cells.forEach((cell, si) => {
        if (cell.value === null || cell.value === 0) {
          return;
        }
        const from = cell.value > 0 ? pos : neg;
        const to = from + cell.value;
        if (cell.value > 0) {
          pos = to;
        } else {
          neg = to;
        }
        const outer = cell.value > 0 ? si === lastPos : si === lastNeg;
        // The 2 px of surface between segments: each one gives up a pixel
        // at each end that touches another segment.
        const atBase = from === 0;
        const y0 = sy(from) + (atBase ? 0 : cell.value > 0 ? -1 : 1);
        const y1 = sy(to) + (outer ? 0 : cell.value > 0 ? 1 : -1);
        layout.bars.push({
          d: outer
            ? barPath(y0, y1, x, thick, false)
            : rectPath(x, Math.min(y0, y1), thick, Math.abs(y1 - y0)),
          color: CHART_PALETTE[si]!,
          title: `${data.series[si]} · ${row.label}: ${cell.display}`,
        });
      });
      if (showValues && (pos !== 0 || neg !== 0)) {
        const total = pos + neg;
        layout.texts.push({
          x: x + thick / 2,
          y: total >= 0 ? sy(pos) - 4 : sy(neg) + 12,
          text: fmt(total),
          anchor: 'middle',
          fill: CHART_INK.secondary,
        });
      }
    });
    return layout;
  }

  // Line / area: one point per row at the band centre; a missing value
  // breaks the line rather than dropping to zero.
  const endLabels: number[] = [];
  drawn.forEach((name, si) => {
    const points = rows.map((row, ri) => {
      const v = row.cells[si]?.value ?? null;
      return v === null
        ? null
        : {
            x: plot.x + band * (ri + 0.5),
            y: sy(v),
            title: `${name} · ${row.label}: ${row.cells[si]!.display}`,
            display: row.cells[si]!.display,
          };
    });
    let d = '';
    let area = '';
    let run: { x: number; y: number }[] = [];
    const flush = () => {
      if (run.length > 0) {
        d +=
          run.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') +
          ' ';
        if (chart.kind === 'area' && run.length > 1) {
          area +=
            `M ${run[0]!.x} ${zero} ` +
            run.map((p) => `L ${p.x} ${p.y}`).join(' ') +
            ` L ${run[run.length - 1]!.x} ${zero} Z `;
        }
      }
      run = [];
    };
    for (const p of points) {
      if (p) {
        run.push(p);
      } else {
        flush();
      }
    }
    flush();
    const present = points.filter(
      (p): p is NonNullable<typeof p> => p !== null
    );
    layout.lines.push({
      d: d.trim(),
      ...(area ? { area: area.trim() } : {}),
      color: CHART_PALETTE[si]!,
      markers: present.map((p) => ({ x: p.x, y: p.y, title: p.title })),
    });
    // Value at the end of each line, unless it would sit on another one.
    const last = present[present.length - 1];
    if (
      showValues &&
      last &&
      endLabels.every((y) => Math.abs(y - last.y) >= 12)
    ) {
      endLabels.push(last.y);
      // To the right of the last point, where the line has already ended.
      layout.texts.push({
        x: last.x + 7,
        y: last.y + 4,
        text: last.display,
        anchor: 'start',
        fill: CHART_INK.secondary,
      });
    }
  });
  return layout;
};

/** White or ink on a filled colour, whichever reads. */
export const labelInkOn = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return lum > 0.4 ? CHART_INK.primary : '#ffffff';
};

/** A new chart, with a small sample so it shows what it is at once. */
export const sampleChart = (): BoardChart => ({
  kind: 'bar',
  title: 'Chart',
  series: ['Value'],
  rows: [
    { label: 'A', values: ['12'] },
    { label: 'B', values: ['20'] },
    { label: 'C', values: ['8'] },
  ],
});
