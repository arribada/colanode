// Board element factories, palette, z-order and connector resolution. Bridges
// the pure geometry / fractional-index helpers with the core BoardElement type.

import {
  BoardElement,
  BoardElementStyle,
  BoardElementType,
  BoardScene,
} from '@colanode/core';
import {
  generateKeyBetween,
  keyAfterAll,
  keyBeforeAll,
} from '@colanode/ui/lib/board/fractional-index';
import {
  Anchor,
  anchorPoint,
  avoidWaypoints,
  nearestAnchor,
  Point,
  Rect,
} from '@colanode/ui/lib/board/geometry';

export const STICKY_COLORS = [
  '#fff7ae',
  '#ffd6e7',
  '#cfe8ff',
  '#d5f5e3',
  '#e9d8fd',
  '#ffe0b2',
  '#e5e7eb',
];

export const SHAPE_FILLS = [
  '#ffffff',
  '#dbeafe',
  '#dcfce7',
  '#fef9c3',
  '#fee2e2',
  '#f3e8ff',
  '#e2e8f0',
];

// Text needs a different range from strokes: mostly dark, readable on the pale
// fills the board uses, plus white for a dark shape.
export const TEXT_COLORS = [
  '#1f2937',
  '#475569',
  '#1d4ed8',
  '#15803d',
  '#b91c1c',
  '#7e22ce',
  '#b45309',
  '#ffffff',
];

export const STROKE_COLORS = [
  '#0f172a',
  '#334155',
  '#2563eb',
  '#16a34a',
  '#dc2626',
  '#9333ea',
  '#ea580c',
];

export const DEFAULT_STROKE = '#334155';
export const DEFAULT_TEXT_COLOR = '#1f2937';

interface ElementDefault {
  w: number;
  h: number;
  style: BoardElementStyle;
  text?: string;
}

export const ELEMENT_DEFAULTS: Record<BoardElementType, ElementDefault> = {
  sticky: {
    w: 180,
    h: 140,
    style: {
      fill: STICKY_COLORS[0],
      color: DEFAULT_TEXT_COLOR,
      fontSize: 16,
    },
  },
  rect: {
    w: 160,
    h: 100,
    style: {
      fill: '#ffffff',
      stroke: DEFAULT_STROKE,
      strokeWidth: 2,
      color: DEFAULT_TEXT_COLOR,
      fontSize: 15,
    },
  },
  ellipse: {
    w: 150,
    h: 120,
    style: {
      fill: '#ffffff',
      stroke: DEFAULT_STROKE,
      strokeWidth: 2,
      color: DEFAULT_TEXT_COLOR,
      fontSize: 15,
    },
  },
  diamond: {
    w: 150,
    h: 120,
    style: {
      fill: '#ffffff',
      stroke: DEFAULT_STROKE,
      strokeWidth: 2,
      color: DEFAULT_TEXT_COLOR,
      fontSize: 15,
    },
  },
  text: {
    w: 200,
    h: 40,
    style: { color: DEFAULT_TEXT_COLOR, fontSize: 20 },
  },
  connector: {
    w: 0,
    h: 0,
    style: { stroke: DEFAULT_STROKE, strokeWidth: 2 },
  },
  freehand: {
    w: 0,
    h: 0,
    style: { stroke: DEFAULT_STROKE, strokeWidth: 3 },
  },
  frame: {
    w: 480,
    h: 320,
    style: { fill: 'transparent', stroke: '#94a3b8', strokeWidth: 2 },
    text: 'Frame',
  },
  mindmap: {
    w: 170,
    h: 52,
    style: {
      fill: '#eef2ff',
      stroke: '#6366f1',
      strokeWidth: 2,
      color: '#1e1b4b',
      fontSize: 15,
    },
  },
  image: {
    w: 240,
    h: 180,
    style: {},
  },
  // Head, three rows and the footer line — the size a poll is born at, so it
  // does not need resizing before the first question fits.
  poll: {
    w: 260,
    h: 34 + 3 * 30 + 20,
    style: { fill: '#ffffff', stroke: '#334155', strokeWidth: 2 },
  },
  nodeCard: {
    w: 300,
    h: 260,
    style: {
      fill: '#ffffff',
      stroke: '#cbd5e1',
      strokeWidth: 1,
      color: DEFAULT_TEXT_COLOR,
      fontSize: 14,
    },
  },
  // A library SVG icon dropped on the board. Square by default; `style.fill` is
  // reused as the icon's colour (see board-element), so a fresh icon reads as a
  // slate silhouette that the Fill picker then recolours.
  icon: {
    w: 96,
    h: 96,
    style: { fill: DEFAULT_STROKE },
  },
  // A chart: room for a title, a legend, axes and a handful of bars.
  chart: {
    w: 420,
    h: 280,
    style: { fill: '#ffffff', stroke: '#e2e8f0', strokeWidth: 1 },
  },
  // A board variable's chip: name above, value below.
  variable: {
    w: 200,
    h: 76,
    style: { fill: '#ffffff', stroke: '#cbd5e1', strokeWidth: 1.5 },
  },
};

export const defaultForType = (type: BoardElementType): ElementDefault =>
  ELEMENT_DEFAULTS[type];

let idCounter = 0;
export const createElementId = (): string => {
  idCounter = (idCounter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `el${Date.now().toString(36)}${idCounter.toString(36)}${rand}`;
};

export interface CreateElementInput {
  type: BoardElementType;
  x: number;
  y: number;
  w?: number;
  h?: number;
  z: string;
  style?: Partial<BoardElementStyle>;
  text?: string;
  points?: number[][];
  frameId?: string;
  fileId?: string;
  nodeId?: string;
  nodeName?: string;
  variableId?: string;
}

export const createElement = (input: CreateElementInput): BoardElement => {
  const def = ELEMENT_DEFAULTS[input.type];
  return {
    id: createElementId(),
    type: input.type,
    x: input.x,
    y: input.y,
    w: input.w ?? def.w,
    h: input.h ?? def.h,
    z: input.z,
    style: { ...def.style, ...input.style },
    ...(input.text !== undefined || def.text !== undefined
      ? { text: input.text ?? def.text }
      : {}),
    ...(input.points ? { points: input.points } : {}),
    ...(input.frameId ? { frameId: input.frameId } : {}),
    ...(input.fileId ? { fileId: input.fileId } : {}),
    ...(input.nodeId ? { nodeId: input.nodeId } : {}),
    ...(input.nodeName ? { nodeName: input.nodeName } : {}),
    ...(input.variableId ? { variableId: input.variableId } : {}),
  };
};

export const elementRect = (el: BoardElement): Rect => ({
  x: el.x,
  y: el.y,
  w: el.w,
  h: el.h,
});

/** Elements sorted back-to-front by their fractional z key. */
export const sortedElements = (scene: BoardScene): BoardElement[] =>
  Object.values(scene).sort((a, b) =>
    a.z < b.z ? -1 : a.z > b.z ? 1 : 0
  );

export const zKeys = (scene: BoardScene): string[] =>
  Object.values(scene).map((el) => el.z);

/** A z key that paints on top of everything currently in the scene. */
export const topZ = (scene: BoardScene): string => keyAfterAll(zKeys(scene));

/** A z key that paints below everything currently in the scene. */
export const bottomZ = (scene: BoardScene): string =>
  keyBeforeAll(zKeys(scene));

export const zBetween = (a: string | null, b: string | null): string =>
  generateKeyBetween(a, b);

/** Resolve a connector's endpoints in scene coordinates. */
export const resolveConnectorEndpoints = (
  el: BoardElement,
  scene: BoardScene
): { start: Point; end: Point } => {
  const c = el.connector ?? {};
  const pts = el.points ?? [
    [el.x, el.y],
    [el.x + (el.w || 100), el.y + (el.h || 0)],
  ];
  let start: Point = { x: pts[0]?.[0] ?? el.x, y: pts[0]?.[1] ?? el.y };
  let end: Point = {
    x: pts[1]?.[0] ?? el.x + 100,
    y: pts[1]?.[1] ?? el.y,
  };

  const fromEl = c.fromId ? scene[c.fromId] : undefined;
  const toEl = c.toId ? scene[c.toId] : undefined;

  if (toEl) {
    const rect = elementRect(toEl);
    const anchor = (c.toAnchor as Anchor | undefined) ?? nearestAnchor(rect, start);
    end = anchorPoint(rect, anchor);
  }
  if (fromEl) {
    const rect = elementRect(fromEl);
    const anchor =
      (c.fromAnchor as Anchor | undefined) ?? nearestAnchor(rect, end);
    start = anchorPoint(rect, anchor);
  }
  if (toEl && !c.toAnchor) {
    const rect = elementRect(toEl);
    end = anchorPoint(rect, nearestAnchor(rect, start));
  }

  return { start, end };
};

export interface FramePreset {
  id: string;
  label: string;
  w: number;
  h: number;
}

/**
 * Frame sizes worth having one click away. A frame is nearly always a slide, a
 * sheet or a screen, and guessing those proportions by dragging is hopeless.
 *
 * Sizes are in board units, which are pixels at 100% zoom, so a 16:9 frame
 * exported at 1x is exactly 1920x1080.
 */
export const FRAME_PRESETS: FramePreset[] = [
  { id: 'ratio-16-9', label: '16:9', w: 1920, h: 1080 },
  { id: 'ratio-4-3', label: '4:3', w: 1440, h: 1080 },
  { id: 'ratio-1-1', label: '1:1', w: 1080, h: 1080 },
  { id: 'a4-landscape', label: 'A4 landscape', w: 1123, h: 794 },
  { id: 'a4-portrait', label: 'A4 portrait', w: 794, h: 1123 },
  { id: 'phone', label: 'Phone', w: 390, h: 844 },
];

/**
 * Frames in reading order: left to right within a row, rows top to bottom.
 *
 * Sorting by y then x is the obvious approach and it is wrong — two frames
 * placed side by side are never aligned to the pixel, so a few pixels of
 * difference in y would order them vertically instead of horizontally. Frames
 * are banded into rows first: two frames share a row when they overlap
 * vertically by more than half the shorter one.
 */
/**
 * The z key that puts `id` one place further forward, or null when it is
 * already at the front.
 *
 * One step, not all the way: with three overlapping shapes, "bring to front"
 * is the wrong tool twice out of three times.
 */
export const zKeyForStep = (
  scene: BoardScene,
  id: string,
  direction: 'up' | 'down'
): string | null => {
  const ordered = sortedElements(scene);
  const index = ordered.findIndex((el) => el.id === id);
  if (index < 0) {
    return null;
  }
  if (direction === 'up') {
    const next = ordered[index + 1];
    if (!next) {
      return null;
    }
    // Between the neighbour and the one beyond it, so the two swap places.
    const after = ordered[index + 2];
    return generateKeyBetween(next.z, after ? after.z : null);
  }
  const prev = ordered[index - 1];
  if (!prev) {
    return null;
  }
  const before = ordered[index - 2];
  return generateKeyBetween(before ? before.z : null, prev.z);
};

export const frameOrder = (scene: BoardScene): BoardElement[] => {
  const frames = Object.values(scene)
    .filter((el) => el.type === 'frame')
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const rows: BoardElement[][] = [];
  for (const frame of frames) {
    const row = rows.find((r) =>
      r.some((other) => {
        const overlap =
          Math.min(other.y + other.h, frame.y + frame.h) -
          Math.max(other.y, frame.y);
        return overlap > Math.min(other.h, frame.h) / 2;
      })
    );
    if (row) {
      row.push(frame);
    } else {
      rows.push([frame]);
    }
  }

  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
};

/** Ids of elements that belong to a frame (explicit frameId or contained). */
export const frameChildIds = (
  scene: BoardScene,
  frameId: string
): string[] => {
  const frame = scene[frameId];
  if (!frame) {
    return [];
  }
  const fRect = elementRect(frame);
  const ids: string[] = [];
  for (const el of Object.values(scene)) {
    if (el.id === frameId || el.type === 'frame') {
      continue;
    }
    if (el.frameId === frameId) {
      ids.push(el.id);
      continue;
    }
    // geometric containment for elements without an explicit frame binding
    if (
      !el.frameId &&
      el.x >= fRect.x &&
      el.y >= fRect.y &&
      el.x + el.w <= fRect.x + fRect.w &&
      el.y + el.h <= fRect.y + fRect.h
    ) {
      ids.push(el.id);
    }
  }
  return ids;
};

// Shape types a routed line should steer around. Thin or container-like things
// (frames, text, icons, other lines, ink) are deliberately not obstacles.
const OBSTACLE_TYPES: BoardElementType[] = [
  'rect',
  'sticky',
  'ellipse',
  'diamond',
  'mindmap',
  'image',
  'nodeCard',
  'poll',
  'variable',
  'chart',
];

/**
 * Interior waypoints for an obstacle-avoiding ('avoid') connector: the detour
 * points it needs to step around every bodied shape except the two it links.
 * Returns [] for any other routing. Obstacles are limited to those near the
 * start->end box so a big board stays cheap to route.
 */
export const connectorAvoidBends = (
  el: BoardElement,
  scene: BoardScene
): Point[] => {
  if (el.type !== 'connector' || el.connector?.routing !== 'avoid') {
    return [];
  }
  const { start, end } = resolveConnectorEndpoints(el, scene);
  const fromId = el.connector?.fromId;
  const toId = el.connector?.toId;
  const pad = 240;
  const bx0 = Math.min(start.x, end.x) - pad;
  const by0 = Math.min(start.y, end.y) - pad;
  const bx1 = Math.max(start.x, end.x) + pad;
  const by1 = Math.max(start.y, end.y) + pad;
  const obstacles: Rect[] = [];
  for (const s of Object.values(scene)) {
    if (
      !OBSTACLE_TYPES.includes(s.type) ||
      s.id === fromId ||
      s.id === toId ||
      (s.rotation ?? 0) !== 0
    ) {
      continue;
    }
    const r = elementRect(s);
    if (r.x > bx1 || r.x + r.w < bx0 || r.y > by1 || r.y + r.h < by0) {
      continue;
    }
    obstacles.push(r);
    if (obstacles.length >= 28) {
      break;
    }
  }
  return avoidWaypoints(start, end, obstacles).slice(1, -1);
};
