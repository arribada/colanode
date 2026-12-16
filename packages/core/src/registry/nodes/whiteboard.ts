import { z } from 'zod/v4';

import { extractNodeRole } from '@colanode/core/lib/nodes';
import { hasNodeRole } from '@colanode/core/lib/permissions';
import { NodeModel } from '@colanode/core/registry/nodes/core';

// Native board engine (Miro / AFFiNE-edgeless style). The scene is a record
// keyed by element id so that per-element edits produce element-level Y.Map
// diffs through the existing node.update CRDT sync — concurrent edits to
// different elements (or different fields of one element) merge cleanly.

export const boardElementTypeSchema = z.enum([
  'sticky',
  'rect',
  'ellipse',
  'diamond',
  'text',
  'connector',
  'freehand',
  'frame',
  'mindmap',
  'image',
  'icon',
  'nodeCard',
  'poll',
  // A board variable shown on the canvas: its name and value in a chip,
  // editable in place. Points at the variable by `variableId`.
  'variable',
  // A chart drawn from its own small table (rows x series) whose cells are
  // formulas over the board variables.
  'chart',
]);

export type BoardElementType = z.infer<typeof boardElementTypeSchema>;

// Where a connector attaches to an element. Either a named side — the legacy
// form, still the convenient default — or a point normalised inside the
// element's own bounding box, so { x: 1, y: 0.37 } is 37 % down the right
// edge. The named form cannot express an arbitrary edge position, which is
// what Miro stores and what users expect when they drop an arrow on a border.
export const boardAnchorSchema = z.union([
  z.string(),
  z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
  }),
]);

export type BoardAnchor = z.infer<typeof boardAnchorSchema>;

// Named anchors expressed in the same normalised space, so the resolver has a
// single code path.
const NAMED_ANCHORS: Record<string, { x: number; y: number }> = {
  top: { x: 0.5, y: 0 },
  right: { x: 1, y: 0.5 },
  bottom: { x: 0.5, y: 1 },
  left: { x: 0, y: 0.5 },
  center: { x: 0.5, y: 0.5 },
};

/**
 * Resolves an anchor against an element box to an absolute scene point.
 * An unknown or absent anchor falls back to the element centre, which is what
 * the canvas did before anchors existed.
 */
export const resolveBoardAnchor = (
  anchor: BoardAnchor | undefined,
  box: { x: number; y: number; w: number; h: number }
): { x: number; y: number } => {
  const unit =
    typeof anchor === 'string'
      ? (NAMED_ANCHORS[anchor] ?? NAMED_ANCHORS.center!)
      : (anchor ?? NAMED_ANCHORS.center!);

  return {
    x: box.x + box.w * unit.x,
    y: box.y + box.h * unit.y,
  };
};

/**
 * Converts an absolute scene point into a normalised anchor on an element,
 * clamped to the box. Used when the user drops a connector end on a border:
 * the exact position is kept instead of being rounded to the nearest side.
 */
export const pointToBoardAnchor = (
  point: { x: number; y: number },
  box: { x: number; y: number; w: number; h: number }
): { x: number; y: number } => {
  const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  return {
    x: clamp(box.w === 0 ? 0.5 : (point.x - box.x) / box.w),
    y: clamp(box.h === 0 ? 0.5 : (point.y - box.y) / box.h),
  };
};

export const boardElementStyleSchema = z.object({
  fill: z.string().optional(),
  stroke: z.string().optional(),
  strokeWidth: z.number().optional(),
  strokeStyle: z.enum(['solid', 'dashed', 'dotted']).optional(),
  fontSize: z.number().optional(),
  // When true the label font auto-scales to fill the element box; when false
  // (or unset) `fontSize` is used as a fixed, user-picked size.
  fontAuto: z.boolean().optional(),
  color: z.string().optional(),
  fontWeight: z.string().optional(),
  // The Text panel's I / U / S buttons. Bold has no field of its own: it is
  // `fontWeight`, which templates and imports were already writing.
  fontStyle: z.enum(['normal', 'italic']).optional(),
  underline: z.boolean().optional(),
  strikethrough: z.boolean().optional(),
  // 'mono' renders the label in a monospace face with its spacing kept, which
  // is what makes pasted code readable. Absent = the board's normal face.
  fontFamily: z.enum(['sans', 'mono']).optional(),
  // Where the label sits in the element's box. Absent keeps the old
  // behaviour, which was centred for shapes and top-left for sticky notes.
  textAlign: z.enum(['left', 'center', 'right']).optional(),
  verticalAlign: z.enum(['top', 'middle', 'bottom']).optional(),
  opacity: z.number().optional(),
});

export type BoardElementStyle = z.infer<typeof boardElementStyleSchema>;

export const boardConnectorSchema = z.object({
  fromId: z.string().optional(),
  toId: z.string().optional(),
  fromAnchor: boardAnchorSchema.optional(),
  toAnchor: boardAnchorSchema.optional(),
  // Kept: they are what every existing connector uses, and a head type of
  // undefined falls back to reading them.
  arrowStart: z.boolean().optional(),
  arrowEnd: z.boolean().optional(),
  // Shape of each head, chosen independently. 'none' is an explicit "no head"
  // that outranks the boolean above.
  arrowStartType: z
    .enum(['none', 'arrow', 'triangle', 'circle', 'diamond'])
    .optional(),
  arrowEndType: z
    .enum(['none', 'arrow', 'triangle', 'circle', 'diamond'])
    .optional(),
  label: z.string().optional(),
  // Where the label sits ALONG the wire, 0..1 (0 = start, 1 = end). Absent =
  // the routed midpoint. Set by dragging the label.
  labelT: z.number().min(0).max(1).optional(),
  // Free 2-D offset of the label from its along-wire anchor, in scene units.
  // Set by dragging the label off the wire; a dashed leader is drawn back to
  // the anchor when the label sits clear of it. Absent = pinned on the wire.
  labelDx: z.number().optional(),
  labelDy: z.number().optional(),
  // Line shape: straight segment (default), an orthogonal rounded elbow, or a
  // quadratic curve. Optional + backward-compatible — absent reads as
  // 'straight'.
  routing: z.enum(['straight', 'elbow', 'curved', 'avoid']).optional(),
  // A single reshape waypoint in SCENE coordinates: the elbow corner / curve
  // control point the user dragged. Absent = auto-routed.
  bend: z.object({ x: z.number(), y: z.number() }).optional(),
  // Multiple reshape waypoints in SCENE coordinates. When present these
  // supersede the legacy single `bend`. Absent = auto-routed / legacy.
  bends: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
  // Hop over the lines this one crosses instead of drawing an ambiguous X.
  // Opt-in: a board of parallel lines does not want hops everywhere.
  jumps: z.boolean().optional(),
  // What the line MEANS. Absent = a plain connector, which is what every
  // existing line is.
  kind: z.enum(['blocks', 'dependsOn', 'relatesTo']).optional(),
});

export const boardDependencyKind = boardConnectorSchema.shape.kind;

export type BoardConnector = z.infer<typeof boardConnectorSchema>;

export const boardChartKindSchema = z.enum([
  'bar',
  'stacked',
  'hbar',
  'line',
  'area',
  'pie',
  'donut',
]);

export type BoardChartKind = z.infer<typeof boardChartKindSchema>;

// A chart fed by a wiki database instead of its own table: records grouped
// by one field, each group counted or summed / averaged over number fields
// (one series per field). Computed by lib/board-chart-database.ts.
export const boardChartSourceSchema = z.object({
  databaseId: z.string(),
  // A field id, or "name" for the record name.
  groupBy: z.string(),
  // For a date field: how days are grouped. Absent = month.
  dateBucket: z.enum(['day', 'week', 'month', 'year']).optional(),
  aggregate: z.enum(['count', 'sum', 'average']).default('count'),
  valueFieldIds: z.array(z.string()).optional(),
  // Absent = by label for dates, biggest first otherwise.
  sort: z.enum(['value', 'label']).optional(),
  // Groups shown before the rest fold into "Other". Absent = 20.
  limit: z.number().int().min(2).max(100).optional(),
});

export type BoardChartSource = z.infer<typeof boardChartSourceSchema>;

export const boardChartSchema = z.object({
  kind: boardChartKindSchema,
  title: z.string().optional(),
  // One name per value column. A pie or donut reads the first one only.
  series: z.array(z.string()).default([]),
  // One row per category: its label and one cell per series. A cell is a
  // formula (board-formula.ts): "120", "30%", "cost * units", a variable name.
  rows: z
    .array(z.object({ label: z.string(), values: z.array(z.string()) }))
    .default([]),
  // How values read on the axis, labels and tooltips: "£", "k£", "%", "kg".
  unit: z.string().optional(),
  decimals: z.number().int().min(0).max(10).optional(),
  // Value printed at the end of each bar / last point. Absent = on.
  valueLabels: z.boolean().optional(),
  // When set, the table comes from this database; `series` and `rows` are
  // kept aside for when the source is removed.
  source: boardChartSourceSchema.optional(),
});

export type BoardChart = z.infer<typeof boardChartSchema>;

export const boardPollSchema = z.object({
  options: z.array(z.string()).default([]),
  // userId -> the option indexes that person chose. A map rather than a
  // count, so a vote can be changed and withdrawn, and so the same person
  // voting twice is impossible by construction rather than by checking.
  votes: z.record(z.string(), z.array(z.number())).default({}),
  // More than one choice each.
  multiple: z.boolean().optional(),
  // Counts stay hidden until the facilitator reveals them: a room shown a
  // running tally converges on whoever voted first.
  revealed: z.boolean().optional(),
});

export type BoardPoll = z.infer<typeof boardPollSchema>;

export const boardMindmapSchema = z.object({
  parentId: z.string().optional(),
  collapsed: z.boolean().optional(),
  // Which way the tree grows away from its root. Read off the ROOT only — a
  // child pointing elsewhere would tear the layout in half. Absent = 'right',
  // which is how every existing map was laid out.
  direction: z.enum(['right', 'left', 'down', 'up']).optional(),
});

export type BoardMindmap = z.infer<typeof boardMindmapSchema>;

export const boardElementSchema = z.object({
  id: z.string(),
  type: boardElementTypeSchema,
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  rotation: z.number().optional(),
  // fractional-index string used for stable z ordering; lexicographic sort
  // of these strings yields paint order (back to front).
  z: z.string(),
  style: boardElementStyleSchema,
  text: z.string().optional(),
  points: z.array(z.array(z.number())).optional(),
  // Named outline drawn over the element's box — 'hexagon', 'cylinder' and so
  // on. A plain string, NOT an enum: a board written by a newer client can
  // carry a shape this one has never heard of, and rejecting the element
  // outright would lose it. An unknown name simply falls back to the base
  // rectangle. Absent = the element's own default outline.
  shape: z.string().optional(),
  // Taken out of the way without being deleted. Still listed in the layers
  // panel — invisible and forgotten are different things.
  hidden: z.boolean().optional(),
  // A short chip in the element's corner: a story point, an estimate, a
  // reference. Free text rather than a number — "3", "XL" and "REQ-14" are
  // the same feature, and a field that only takes digits sends people back to
  // stacking a second sticky on top.
  badge: z.string().optional(),
  // User id of whoever made this while private mode was on. Other clients
  // drop it on arrival instead of drawing it, until it is revealed.
  // This hides the element; it does not withhold it — the data still travels.
  privateBy: z.string().optional(),
  connector: boardConnectorSchema.optional(),
  poll: boardPollSchema.optional(),
  // Colanode file-node id backing an `image` element (the uploaded picture).
  // Optional + absent on non-image elements and legacy boards.
  fileId: z.string().optional(),
  // Sprite id of the SVG icon shown by an `icon` element — the same ids the
  // shared Icon picker (emoji/avatar) uses, resolved against /assets/icons.svg.
  // Optional + absent on every other element type and on legacy boards.
  icon: z.string().optional(),
  // Colanode node id a `nodeCard` element references (the page / folder /
  // etc. shown as a card). Optional + absent on non-card elements and on
  // legacy boards, so it is fully backward-compatible.
  nodeId: z.string().optional(),
  // The target's name as it was when the card was created. A deleted or
  // newly-inaccessible target never syncs, so without this the card can only
  // say that something is missing, not what.
  nodeName: z.string().optional(),
  frameId: z.string().optional(),
  // Elements sharing a groupId select and move as one unit (Miro-style).
  groupId: z.string().optional(),
  mindmap: boardMindmapSchema.optional(),
  // Hard lock (multi-user): when `locked` is true the element cannot be
  // moved / resized / rotated / text-edited by anyone except `lockedBy`
  // (any editor may still unlock it). Optional + absent on legacy boards, so
  // pre-lock scenes simply read as unlocked.
  locked: z.boolean().optional(),
  lockedBy: z.string().optional(),
  // Width / height computed from the board's variables (board-formula.ts).
  // Height grows upward from the bottom edge, so bars drawn on one baseline
  // make a bar chart. Absent = the size is the stored one.
  bindW: z.string().optional(),
  bindH: z.string().optional(),
  // The board variable a `variable` element shows.
  variableId: z.string().optional(),
  // The data and kind of a `chart` element.
  chart: boardChartSchema.optional(),
});

export type BoardElement = z.infer<typeof boardElementSchema>;

// A named value of the board, read by {{…}} tokens in labels and by bound
// sizes. Either a plain `value` or an `expression` over other variables.
export const boardVariableSchema = z.object({
  name: z.string(),
  value: z.union([z.number(), z.string()]).optional(),
  expression: z.string().optional(),
  unit: z.string().optional(),
  note: z.string().optional(),
  // Fractional index: the row order of the Variables table.
  index: z.string().optional(),
});

export type BoardVariable = z.infer<typeof boardVariableSchema>;

// Keyed by variable id, like the scene, so two people editing different
// variables merge instead of overwriting each other.
export const boardVariablesSchema = z.record(z.string(), boardVariableSchema);

export type BoardVariables = z.infer<typeof boardVariablesSchema>;

export const boardSceneSchema = z.record(z.string(), boardElementSchema);

export type BoardScene = z.infer<typeof boardSceneSchema>;

export const whiteboardAttributesSchema = z.object({
  type: z.literal('whiteboard'),
  name: z.string(),
  avatar: z.string().nullable().optional(),
  parentId: z.string(),
  index: z.string().nullable().optional(),
  // Board scene: { [elementId]: BoardElement }. Stored as a record so the CRDT
  // layer merges edits at element granularity (near-real-time collaboration).
  scene: boardSceneSchema.optional(),
  variables: boardVariablesSchema.optional(),
  // Git-like version tag (e.g. "v1.2.0") + append-only log of cut versions,
  // mirrored from pages so the header's version control works the same here.
  version: z.string().nullable().optional(),
  versionLog: z
    .array(
      z.object({
        version: z.string(),
        at: z.string(),
        by: z.string(),
        note: z.string().nullable().optional(),
      })
    )
    .nullable()
    .optional(),
  deletedAt: z.string().nullable().optional(),
  deletedBy: z.string().nullable().optional(),
});

export type WhiteboardAttributes = z.infer<typeof whiteboardAttributesSchema>;

const extractSceneTexts = (scene: unknown): string[] => {
  if (!scene || typeof scene !== 'object') {
    return [];
  }

  const texts: string[] = [];
  for (const element of Object.values(scene as Record<string, unknown>)) {
    if (!element || typeof element !== 'object') {
      continue;
    }

    const { text, connector } = element as {
      text?: unknown;
      connector?: { label?: unknown } | null;
    };

    if (typeof text === 'string' && text.trim().length > 0) {
      texts.push(text.trim());
    }

    const label = connector?.label;
    if (typeof label === 'string' && label.trim().length > 0) {
      texts.push(label.trim());
    }
  }

  return texts;
};

export const whiteboardModel: NodeModel = {
  type: 'whiteboard',
  attributesSchema: whiteboardAttributesSchema,
  canCreate: (context) => {
    if (context.tree.length === 0) {
      return false;
    }

    const role = extractNodeRole(context.tree, context.user.id);
    if (!role) {
      return false;
    }

    return hasNodeRole(role, 'editor');
  },
  canUpdateAttributes: (context) => {
    if (context.tree.length === 0) {
      return false;
    }

    const role = extractNodeRole(context.tree, context.user.id);
    if (!role) {
      return false;
    }

    return hasNodeRole(role, 'editor');
  },
  canUpdateDocument: (context) => {
    if (context.tree.length === 0) {
      return false;
    }

    const role = extractNodeRole(context.tree, context.user.id);
    if (!role) {
      return false;
    }

    return hasNodeRole(role, 'editor');
  },
  canDelete: (context) => {
    if (context.tree.length === 0) {
      return false;
    }

    const role = extractNodeRole(context.tree, context.user.id);
    if (!role) {
      return false;
    }

    return hasNodeRole(role, 'admin');
  },
  canReact: () => {
    return false;
  },
  extractText: (id, attributes) => {
    if (attributes.type !== 'whiteboard') {
      throw new Error('Invalid node type');
    }

    const texts = extractSceneTexts(attributes.scene);

    return {
      name: attributes.name,
      attributes: texts.length > 0 ? texts.join('\n') : null,
    };
  },
  extractMentions: () => {
    return [];
  },
};
