import { describe, expect, it } from 'vitest';

import { generateId, IdType, NodeAttributes } from '@colanode/core';
import {
  createWhiteboard,
  editWhiteboard,
  getWhiteboard,
  summariseBoardScene,
} from '@colanode/server/lib/ai/tools';
import { createNode } from '@colanode/server/lib/nodes';

import {
  createAccount,
  createPageNode,
  createSpaceNode,
  createUser,
  createWorkspace,
} from '../helpers/seed';

const USER = '01ky6s2zq9b8nqpj15wqxtaepdus';
const OTHER = '01ky60b09dk8s769tt484rd3a4us';
const PAGE = '01ky60x9fb8x1856afmmf01sw1pg';
const HIDDEN_PAGE = '01ky60x9vtantb2mwcph9s4e19pg';
const FILE = '01kz6nz23jsk9mv3ws0h6k28vnfi';

const element = (
  id: string,
  type: string,
  z: string,
  extra: Record<string, unknown> = {}
) => ({ id, type, x: 10, y: 20, w: 100, h: 50, z, style: {}, ...extra });

const scene: Record<string, unknown> = {
  s1: element('s1', 'sticky', 'a2', {
    text: 'Second',
    badge: '3',
    groupId: 'g1',
  }),
  s0: element('s0', 'rect', 'a1', {
    text: 'First',
    shape: 'hexagon',
    frameId: 'f1',
  }),
  f1: element('f1', 'frame', 'a0', { text: 'Sprint' }),
  c1: element('c1', 'connector', 'a3', {
    connector: { fromId: 's0', toId: 's1', label: 'then', kind: 'blocks' },
  }),
  c2: element('c2', 'connector', 'a4', {
    connector: {
      fromId: 's1',
      toId: 's0',
      arrowStartType: 'triangle',
      arrowEndType: 'none',
    },
  }),
  card: element('card', 'nodeCard', 'a5', {
    nodeId: PAGE,
    nodeName: 'Old name',
  }),
  lost: element('lost', 'nodeCard', 'a6', {
    nodeId: HIDDEN_PAGE,
    nodeName: 'Stored name',
  }),
  img: element('img', 'image', 'a7', { fileId: FILE }),
  mm: element('mm', 'mindmap', 'a8', {
    text: 'Child idea',
    mindmap: { parentId: 's1' },
  }),
  mine: element('mine', 'sticky', 'a9', { text: 'draft', privateBy: USER }),
  theirs: element('theirs', 'sticky', 'b0', {
    text: 'their draft',
    privateBy: OTHER,
  }),
  hid: element('hid', 'text', 'b1', { text: 'hidden note', hidden: true }),
  newer: element('newer', 'laser', 'b2'),
  junk: 'not an element',
  typeless: { id: 'typeless', z: 'b3', text: 'no type' },
};

const labels = new Map([[PAGE, 'Current name']]);

describe('summariseBoardScene', () => {
  const summary = summariseBoardScene(scene, labels, { userId: USER });

  it('lists elements back to front, connectors and frames apart', () => {
    expect(summary.elements.map((e) => e.id)).toEqual([
      's0',
      's1',
      'card',
      'lost',
      'img',
      'mm',
      'mine',
      'newer',
    ]);
    expect(summary.elementCount).toBe(11);
  });

  it('keeps what an element says, without its geometry by default', () => {
    expect(summary.elements[0]).toEqual({
      id: 's0',
      type: 'rect',
      text: 'First',
      shape: 'hexagon',
      frameId: 'f1',
    });
    expect(summary.elements[1]).toEqual({
      id: 's1',
      type: 'sticky',
      text: 'Second',
      badge: '3',
      groupId: 'g1',
    });
    expect(summary.elements.find((e) => e.id === 'mm')).toEqual({
      id: 'mm',
      type: 'mindmap',
      text: 'Child idea',
      mindmapParentId: 's1',
    });
    expect(summary.elements.find((e) => e.id === 'img')?.image).toEqual({
      fileId: FILE,
    });
    expect(summary.elements.find((e) => e.id === 'newer')).toEqual({
      id: 'newer',
      type: 'laser',
    });
  });

  it('names node cards by their current name, or the stored one when unreadable', () => {
    expect(summary.elements.find((e) => e.id === 'card')?.nodeCard).toEqual({
      nodeId: PAGE,
      name: 'Current name',
      accessible: true,
    });
    expect(summary.elements.find((e) => e.id === 'lost')?.nodeCard).toEqual({
      nodeId: HIDDEN_PAGE,
      name: 'Stored name',
      accessible: false,
    });
  });

  it('reads connector heads the way the canvas draws them', () => {
    expect(summary.connectors).toEqual([
      {
        id: 'c1',
        fromId: 's0',
        toId: 's1',
        label: 'then',
        kind: 'blocks',
        arrowStart: false,
        arrowEnd: true,
      },
      {
        id: 'c2',
        fromId: 's1',
        toId: 's0',
        arrowStart: true,
        arrowEnd: false,
      },
    ]);
  });

  it('lists each frame with the elements inside it', () => {
    expect(summary.frames).toEqual([
      { id: 'f1', text: 'Sprint', childIds: ['s0'] },
    ]);
  });

  it("drops other people's private elements but keeps the caller's own", () => {
    const ids = summary.elements.map((e) => e.id);
    expect(ids).toContain('mine');
    expect(ids).not.toContain('theirs');
  });

  it('shows hidden elements and geometry only when asked', () => {
    const full = summariseBoardScene(scene, labels, {
      userId: USER,
      includeHidden: true,
      includeGeometry: true,
    });
    expect(full.elements.map((e) => e.id)).toContain('hid');
    expect(full.elements.find((e) => e.id === 's0')?.geometry).toEqual({
      x: 10,
      y: 20,
      w: 100,
      h: 50,
    });
  });

  it('survives a scene that is not an object at all', () => {
    expect(summariseBoardScene(null, labels, { userId: USER })).toEqual({
      elementCount: 0,
      elements: [],
      connectors: [],
      frames: [],
      variables: [],
    });
  });
});

describe('get_whiteboard', () => {
  it('reads a board, naming only the cards whose page the caller can open', async () => {
    const accountA = await createAccount({ name: 'Alice' });
    const accountB = await createAccount({ name: 'Bob' });
    const workspace = await createWorkspace({ createdBy: accountA.id });
    const userA = await createUser({
      workspaceId: workspace.id,
      account: accountA,
      role: 'owner',
    });
    const userB = await createUser({
      workspaceId: workspace.id,
      account: accountB,
      role: 'collaborator',
    });
    const spaceA = await createSpaceNode({
      workspaceId: workspace.id,
      userId: userA.id,
    });
    const spaceB = await createSpaceNode({
      workspaceId: workspace.id,
      userId: userB.id,
    });
    const pageA = await createPageNode({
      workspaceId: workspace.id,
      userId: userA.id,
      parentId: spaceA,
      rootId: spaceA,
      name: 'Plan',
    });
    const pageB = await createPageNode({
      workspaceId: workspace.id,
      userId: userB.id,
      parentId: spaceB,
      rootId: spaceB,
      name: 'Bob private plan',
    });

    const board = generateId(IdType.Whiteboard);
    const created = await createNode({
      nodeId: board,
      rootId: spaceA,
      workspaceId: workspace.id,
      userId: userA.id,
      attributes: {
        type: 'whiteboard',
        name: 'Roadmap',
        parentId: spaceA,
        scene: {
          cardA: element('cardA', 'nodeCard', 'a0', {
            nodeId: pageA,
            nodeName: 'Plan (old)',
          }),
          cardB: element('cardB', 'nodeCard', 'a1', {
            nodeId: pageB,
            nodeName: 'Stored on the board',
          }),
        },
      } as NodeAttributes,
    });
    expect(created).toBe(true);

    const ctx = { userId: userA.id, workspaceId: workspace.id };
    const result = await getWhiteboard(ctx, { id: board });

    expect(result).toMatchObject({
      id: board,
      name: 'Roadmap',
      type: 'whiteboard',
    });
    expect(result.elements.map((e) => e.nodeCard)).toEqual([
      { nodeId: pageA, name: 'Plan', accessible: true },
      { nodeId: pageB, name: 'Stored on the board', accessible: false },
    ]);

    await expect(getWhiteboard(ctx, { id: pageA })).rejects.toThrow(/no board/);
  });
});


describe('create_whiteboard + edit_whiteboard', () => {
  const seed = async () => {
    const account = await createAccount({ name: 'Alice' });
    const workspace = await createWorkspace({ createdBy: account.id });
    const user = await createUser({
      workspaceId: workspace.id,
      account,
      role: 'owner',
    });
    const space = await createSpaceNode({
      workspaceId: workspace.id,
      userId: user.id,
    });
    return { user, workspace, space };
  };

  it('creates a board, adds wired elements, then updates and deletes them', async () => {
    const { user, workspace, space } = await seed();
    const ctx = { userId: user.id, workspaceId: workspace.id };

    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Plan' });
    expect(wb.name).toBe('Plan');

    let board = await getWhiteboard(ctx, { id: wb.id });
    expect(board.type).toBe('whiteboard');
    expect(board.elementCount).toBe(0);

    const edit = await editWhiteboard(ctx, {
      id: wb.id,
      add: [
        { type: 'rect', ref: 'a', x: 0, y: 0, text: 'Start' },
        { type: 'rect', ref: 'b', x: 300, y: 0, text: 'End' },
        {
          type: 'connector',
          x: 0,
          y: 0,
          connector: { fromRef: 'a', toRef: 'b', label: 'then', kind: 'blocks' },
        },
      ],
    });
    expect(edit.added).toHaveLength(3);
    const [a, b] = edit.added;

    board = await getWhiteboard(ctx, { id: wb.id, includeGeometry: true });
    expect(board.elements.map((e) => e.text)).toEqual(['Start', 'End']);
    // default rect size is filled in when omitted
    expect(board.elements[0]?.geometry).toMatchObject({ w: 160, h: 100 });
    expect(board.connectors).toHaveLength(1);
    expect(board.connectors[0]).toMatchObject({
      fromId: a,
      toId: b,
      label: 'then',
      kind: 'blocks',
    });

    await editWhiteboard(ctx, {
      id: wb.id,
      update: [{ id: a!, text: 'Kickoff', x: 50 }],
      delete: [b!],
    });

    board = await getWhiteboard(ctx, { id: wb.id, includeGeometry: true });
    const kept = board.elements.find((e) => e.id === a);
    expect(kept?.text).toBe('Kickoff');
    expect(kept?.geometry?.x).toBe(50);
    expect(board.elements.find((e) => e.id === b)).toBeUndefined();
  });

  it('refuses a connector pointing at an id that is not on the board', async () => {
    const { user, workspace, space } = await seed();
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Plan' });

    await expect(
      editWhiteboard(ctx, {
        id: wb.id,
        add: [
          {
            type: 'connector',
            x: 0,
            y: 0,
            connector: { fromId: 'nope', toId: 'nope2' },
          },
        ],
      })
    ).rejects.toThrow(/not an element on this board/);
  });

  it('refuses updating an element that is not on the board', async () => {
    const { user, workspace, space } = await seed();
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Plan' });

    await expect(
      editWhiteboard(ctx, { id: wb.id, update: [{ id: 'ghost', text: 'x' }] })
    ).rejects.toThrow(/not on this board/);
  });

  it('refuses editing a node that has no board', async () => {
    const { user, workspace, space } = await seed();
    const ctx = { userId: user.id, workspaceId: workspace.id };
    await expect(
      editWhiteboard(ctx, { id: space, add: [{ type: 'rect', x: 0, y: 0 }] })
    ).rejects.toThrow(/no board/);
  });

  it('does nothing when given no operations', async () => {
    const { user, workspace, space } = await seed();
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Plan' });
    await expect(editWhiteboard(ctx, { id: wb.id })).rejects.toThrow(
      /Nothing to do/
    );
  });
});

describe('board variables', () => {
  it('computes tokens, variable chips and bound sizes when reading', () => {
    const summary = summariseBoardScene(
      {
        t: element('t', 'rect', 'a1', { text: 'Cost {{cost | £, 0}}' }),
        bar: element('bar', 'rect', 'a2', {
          x: 0,
          y: 100,
          w: 40,
          h: 50,
          bindH: 'rev / 1000 * 3',
        }),
        chip: element('chip', 'variable', 'a3', { variableId: 'v3' }),
        bad: element('bad', 'text', 'a4', { text: 'Total {{nope}} today' }),
      },
      new Map(),
      {
        userId: USER,
        includeGeometry: true,
        variables: {
          v1: { name: 'units', value: 100, index: 'a1' },
          v2: { name: 'price', value: 525, index: 'a2' },
          v3: { name: 'rev', expression: 'units * price', unit: '£', index: 'a3' },
          v4: { name: 'cost', value: 160, index: 'a4' },
          v5: { name: 'a', expression: 'b + 1', index: 'a5' },
          v6: { name: 'b', expression: 'a + 1', index: 'a6' },
        },
      }
    );
    const byId = new Map(summary.elements.map((e) => [e.id, e]));
    expect(byId.get('t')).toMatchObject({
      text: 'Cost {{cost | £, 0}}',
      renderedText: 'Cost £160',
    });
    expect(byId.get('bar')?.bindH).toBe('rev / 1000 * 3');
    expect(byId.get('bar')?.geometry?.h).toBeCloseTo(157.5);
    expect(byId.get('bar')!.geometry!.y + byId.get('bar')!.geometry!.h).toBeCloseTo(150);
    expect(byId.get('chip')?.renderedText).toBe('rev: £52,500');
    expect(byId.get('bad')?.renderedText).toBe('Total #ERR today');
    expect(summary.variables.map((v) => [v.name, v.value])).toEqual([
      ['units', 100],
      ['price', 525],
      ['rev', 52500],
      ['cost', 160],
      ['a', '#CYCLE'],
      ['b', '#CYCLE'],
    ]);
    expect(summary.variables[2]).toMatchObject({
      expression: 'units * price',
      display: '£52,500',
    });
  });

  it('sets variables through edit_whiteboard and reads them back', async () => {
    const account = await createAccount({ name: 'Vee' });
    const workspace = await createWorkspace({ createdBy: account.id });
    const user = await createUser({
      workspaceId: workspace.id,
      account,
      role: 'owner',
    });
    const space = await createSpaceNode({
      workspaceId: workspace.id,
      userId: user.id,
    });
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Costs' });

    const first = await editWhiteboard(ctx, {
      id: wb.id,
      variables: {
        set: [
          { name: 'cost', value: 160, unit: '£' },
          { name: 'units', value: 100 },
          { name: 'rev', expression: 'units * cost' },
        ],
      },
      add: [
        { type: 'rect', x: 0, y: 0, text: '{{cost | £, 0}}' },
        { type: 'rect', x: 0, y: 200, h: 10, text: 'bar', bindH: 'rev / 1000' },
        { type: 'variable', x: 300, y: 0, variableName: 'cost' },
        { type: 'text', x: 0, y: 400, text: '{{missing}}' },
      ],
    });
    expect(first.variables).toEqual({ set: ['cost', 'units', 'rev'], deleted: [] });
    expect(first.warnings).toEqual([
      expect.stringMatching(/\{\{missing\}\}: unknown variable "missing"/),
    ]);

    let board = await getWhiteboard(ctx, { id: wb.id, includeGeometry: true });
    expect(board.elements[0]?.renderedText).toBe('£160');
    expect(board.elements[1]?.geometry?.h).toBe(16);
    expect(board.elements[2]?.renderedText).toBe('cost: £160');

    await editWhiteboard(ctx, {
      id: wb.id,
      variables: { set: [{ name: 'cost', value: 145 }] },
    });
    board = await getWhiteboard(ctx, { id: wb.id, includeGeometry: true });
    expect(board.variables.find((v) => v.name === 'cost')).toMatchObject({
      value: 145,
      unit: '£',
    });
    expect(board.elements[0]?.renderedText).toBe('£145');
    expect(board.elements[1]?.geometry?.h).toBeCloseTo(14.5);
    // The bar kept its baseline: it was 10 high at y = 200, so it ends at 210.
    expect(board.elements[1]!.geometry!.y + board.elements[1]!.geometry!.h).toBeCloseTo(210);

    await editWhiteboard(ctx, { id: wb.id, variables: { delete: ['units'] } });
    board = await getWhiteboard(ctx, { id: wb.id });
    expect(board.variables.find((v) => v.name === 'rev')).toMatchObject({
      value: '#ERR',
      error: 'unknown variable "units"',
    });
  });

  it('refuses a formula that does not parse, naming what is wrong', async () => {
    const account = await createAccount({ name: 'Wes' });
    const workspace = await createWorkspace({ createdBy: account.id });
    const user = await createUser({
      workspaceId: workspace.id,
      account,
      role: 'owner',
    });
    const space = await createSpaceNode({
      workspaceId: workspace.id,
      userId: user.id,
    });
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Bad' });

    await expect(
      editWhiteboard(ctx, {
        id: wb.id,
        variables: { set: [{ name: 'rev', expression: 'units *' }] },
      })
    ).rejects.toThrow(/Variable "rev": the formula ends too early/);
    await expect(
      editWhiteboard(ctx, {
        id: wb.id,
        variables: { set: [{ name: '2fast', value: 1 }] },
      })
    ).rejects.toThrow(/Variable "2fast"/);
    await expect(
      editWhiteboard(ctx, {
        id: wb.id,
        add: [{ type: 'rect', ref: 'r', x: 0, y: 0, text: 'x {{1 +}}' }],
      })
    ).rejects.toThrow(/Added element r text: \{\{1 \+\}\}/);
  });
});

describe('board charts', () => {
  it('creates a chart over variables, reads its values, patches it', async () => {
    const account = await createAccount({ name: 'Chartie' });
    const workspace = await createWorkspace({ createdBy: account.id });
    const user = await createUser({
      workspaceId: workspace.id,
      account,
      role: 'owner',
    });
    const space = await createSpaceNode({
      workspaceId: workspace.id,
      userId: user.id,
    });
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Charts' });

    const edit = await editWhiteboard(ctx, {
      id: wb.id,
      variables: { set: [{ name: 'units', value: 100 }] },
      add: [
        {
          type: 'chart',
          x: 0,
          y: 0,
          chart: {
            kind: 'bar',
            title: 'Revenue',
            unit: '£',
            decimals: 0,
            series: ['2026', '2027'],
            rows: [
              { label: 'Scute', values: ['units * 5', 'units * 6'] },
              { label: 'Quill', values: ['200', 'missing'] },
            ],
          },
        },
      ],
    });
    expect(edit.warnings).toEqual([
      expect.stringMatching(/chart Quill · 2027: unknown variable "missing"/),
    ]);

    let board = await getWhiteboard(ctx, { id: wb.id, includeGeometry: true });
    const chart = board.elements[0]!;
    expect(chart.type).toBe('chart');
    expect(chart.geometry).toMatchObject({ w: 420, h: 280 });
    expect(chart.chart).toMatchObject({
      kind: 'bar',
      series: ['2026', '2027'],
      rows: [
        {
          label: 'Scute',
          values: ['units * 5', 'units * 6'],
          computed: [500, 600],
          display: ['£500', '£600'],
        },
        { label: 'Quill', computed: [200, null], display: ['£200', '#ERR'] },
      ],
    });

    // Changing a variable moves the chart; changing the kind keeps the table.
    await editWhiteboard(ctx, {
      id: wb.id,
      variables: { set: [{ name: 'units', value: 200 }] },
      update: [{ id: chart.id, chart: { kind: 'line' } }],
    });
    board = await getWhiteboard(ctx, { id: wb.id });
    expect(board.elements[0]!.chart).toMatchObject({
      kind: 'line',
      rows: [{ label: 'Scute', computed: [1000, 1200] }, { label: 'Quill' }],
    });
  });

  it('refuses a chart cell that does not parse, naming row and series', async () => {
    const account = await createAccount({ name: 'Chartless' });
    const workspace = await createWorkspace({ createdBy: account.id });
    const user = await createUser({
      workspaceId: workspace.id,
      account,
      role: 'owner',
    });
    const space = await createSpaceNode({
      workspaceId: workspace.id,
      userId: user.id,
    });
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Bad' });
    await expect(
      editWhiteboard(ctx, {
        id: wb.id,
        add: [
          {
            type: 'chart',
            ref: 'c',
            x: 0,
            y: 0,
            chart: { series: ['Cost'], rows: [{ label: 'A', values: ['2 *'] }] },
          },
        ],
      })
    ).rejects.toThrow(/Added element c chart: A · Cost: the formula ends too early/);
  });
});

describe('board charts fed by a wiki database', () => {
  const seedDatabase = async () => {
    const account = await createAccount({ name: 'Dee' });
    const workspace = await createWorkspace({ createdBy: account.id });
    const user = await createUser({
      workspaceId: workspace.id,
      account,
      role: 'owner',
    });
    const space = await createSpaceNode({
      workspaceId: workspace.id,
      userId: user.id,
    });
    const ctx = { userId: user.id, workspaceId: workspace.id };
    const databaseId = generateId(IdType.Database);
    const attributes: NodeAttributes = {
      type: 'database',
      name: 'Tasks',
      parentId: space,
      fields: {
        status: {
          id: 'status',
          type: 'select',
          name: 'Status',
          index: 'a0',
          options: {
            o1: { id: 'o1', name: 'Done', color: 'green', index: 'a0' },
            o2: { id: 'o2', name: 'To do', color: 'gray', index: 'a1' },
          },
        },
        cost: { id: 'cost', type: 'number', name: 'Cost', index: 'a1' },
      },
    };
    await createNode({
      nodeId: databaseId,
      rootId: space,
      attributes,
      userId: user.id,
      workspaceId: workspace.id,
    });
    const rows: [string, number][] = [
      ['o1', 100],
      ['o1', 50],
      ['o2', 30],
    ];
    for (const [status, cost] of rows) {
      await createNode({
        nodeId: generateId(IdType.Record),
        rootId: space,
        attributes: {
          type: 'record',
          parentId: databaseId,
          databaseId,
          name: `${status}-${cost}`,
          fields: {
            status: { type: 'string', value: status },
            cost: { type: 'number', value: cost },
          },
        },
        userId: user.id,
        workspaceId: workspace.id,
      });
    }
    const wb = await createWhiteboard(ctx, { parentId: space, name: 'Dash' });
    return { ctx, databaseId, wb };
  };

  it('groups the records, by field names, and reads the computed table back', async () => {
    const { ctx, databaseId, wb } = await seedDatabase();
    await editWhiteboard(ctx, {
      id: wb.id,
      add: [
        {
          type: 'chart',
          x: 0,
          y: 0,
          chart: {
            kind: 'bar',
            source: {
              databaseId,
              groupBy: 'Status',
              aggregate: 'sum',
              valueFieldIds: ['cost'],
            },
          },
        },
      ],
    });
    const board = await getWhiteboard(ctx, { id: wb.id });
    expect(board.elements[0]!.chart).toMatchObject({
      series: ['Cost'],
      rows: [
        { label: 'Done', computed: [150] },
        { label: 'To do', computed: [30] },
      ],
      source: {
        databaseId,
        groupBy: 'status',
        aggregate: 'sum',
        databaseName: 'Tasks',
      },
      recordCount: 3,
    });

    // null goes back to the typed rows.
    await editWhiteboard(ctx, {
      id: wb.id,
      update: [{ id: board.elements[0]!.id, chart: { source: null } }],
    });
    const after = await getWhiteboard(ctx, { id: wb.id });
    expect(after.elements[0]!.chart!.source).toBeUndefined();
  });

  it('refuses a source whose database or field does not exist', async () => {
    const { ctx, databaseId, wb } = await seedDatabase();
    await expect(
      editWhiteboard(ctx, {
        id: wb.id,
        add: [
          {
            type: 'chart',
            ref: 'c',
            x: 0,
            y: 0,
            chart: { source: { databaseId, groupBy: 'Nope' } },
          },
        ],
      })
    ).rejects.toThrow(
      /Added element c chart source: the group-by field Nope is not in this database/
    );
    await expect(
      editWhiteboard(ctx, {
        id: wb.id,
        add: [
          {
            type: 'chart',
            ref: 'd',
            x: 0,
            y: 0,
            chart: { source: { databaseId: 'missingdb', groupBy: 'name' } },
          },
        ],
      })
    ).rejects.toThrow(/database missingdb is not found, or not shared with you/);
  });
});
