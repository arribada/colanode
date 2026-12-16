// ABOUTME: Lets the board's ⚙ menu (in the page header, outside the canvas) ask the
// ABOUTME: open canvas for an export or a presentation, by node id.

export type BoardAction = 'png' | 'svg' | 'pdf' | 'present';

export const BOARD_ACTION_EVENT = 'colanode:board-action';

export interface BoardActionDetail {
  nodeId: string;
  action: BoardAction;
}

export const requestBoardAction = (nodeId: string, action: BoardAction) => {
  window.dispatchEvent(
    new CustomEvent<BoardActionDetail>(BOARD_ACTION_EVENT, {
      detail: { nodeId, action },
    })
  );
};
