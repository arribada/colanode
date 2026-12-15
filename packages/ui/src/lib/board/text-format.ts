import type { BoardElementStyle } from '@colanode/core';

// Bold, italic, underline and strike-through on a board element's label. They
// are four independent switches, like the B / I / U / S buttons of any editor.
export type TextFormatKey = 'bold' | 'italic' | 'underline' | 'strikethrough';

export type TextFormat = Record<TextFormatKey, boolean>;

export const TEXT_FORMAT_KEYS: TextFormatKey[] = [
  'bold',
  'italic',
  'underline',
  'strikethrough',
];

// `fontWeight` predates the bold button and holds CSS weights: templates write
// 'bold', imports and frames can carry '600' or '700'. Anything from 600 up
// already reads as bold on screen, so the button shows it as on.
export const isBoldWeight = (weight: string | undefined): boolean => {
  if (!weight) {
    return false;
  }
  if (weight === 'bold' || weight === 'bolder') {
    return true;
  }
  const n = Number(weight);
  return Number.isFinite(n) && n >= 600;
};

export const textFormatOf = (style: BoardElementStyle): TextFormat => ({
  bold: isBoldWeight(style.fontWeight),
  italic: style.fontStyle === 'italic',
  underline: style.underline === true,
  strikethrough: style.strikethrough === true,
});

/**
 * The state a button press sets on the whole selection: on, unless every
 * selected element already has it — then off. A mixed selection becomes
 * uniform instead of each element flipping its own way.
 */
export const nextTextFormatValue = (
  styles: BoardElementStyle[],
  key: TextFormatKey
): boolean => !styles.every((s) => textFormatOf(s)[key]);

export const withTextFormat = (
  style: BoardElementStyle,
  key: TextFormatKey,
  on: boolean
): BoardElementStyle => {
  const next: BoardElementStyle = { ...style };
  switch (key) {
    case 'bold':
      // 'normal' rather than deleting the key: frames and connector labels
      // default to a heavier weight, and "not bold" has to beat that default.
      next.fontWeight = on ? 'bold' : 'normal';
      break;
    case 'italic':
      if (on) {
        next.fontStyle = 'italic';
      } else {
        delete next.fontStyle;
      }
      break;
    case 'underline':
      if (on) {
        next.underline = true;
      } else {
        delete next.underline;
      }
      break;
    case 'strikethrough':
      if (on) {
        next.strikethrough = true;
      } else {
        delete next.strikethrough;
      }
      break;
  }
  return next;
};

// The CSS / SVG `text-decoration` value for a label, or undefined for none.
// Both lines can be on at once.
export const textDecorationOf = (
  style: BoardElementStyle
): string | undefined => {
  const parts: string[] = [];
  if (style.underline) {
    parts.push('underline');
  }
  if (style.strikethrough) {
    parts.push('line-through');
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
};
