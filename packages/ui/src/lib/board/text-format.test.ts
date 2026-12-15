import { describe, expect, it } from 'vitest';

import {
  isBoldWeight,
  nextTextFormatValue,
  textDecorationOf,
  textFormatOf,
  withTextFormat,
} from './text-format';

describe('isBoldWeight', () => {
  it('reads the weights boards already hold', () => {
    expect(isBoldWeight(undefined)).toBe(false);
    expect(isBoldWeight('normal')).toBe(false);
    expect(isBoldWeight('500')).toBe(false);
    expect(isBoldWeight('600')).toBe(true);
    expect(isBoldWeight('700')).toBe(true);
    expect(isBoldWeight('bold')).toBe(true);
  });
});

describe('withTextFormat', () => {
  it('turns each format on and off', () => {
    let s = withTextFormat({}, 'bold', true);
    s = withTextFormat(s, 'italic', true);
    s = withTextFormat(s, 'underline', true);
    s = withTextFormat(s, 'strikethrough', true);
    expect(textFormatOf(s)).toEqual({
      bold: true,
      italic: true,
      underline: true,
      strikethrough: true,
    });
    s = withTextFormat(s, 'italic', false);
    s = withTextFormat(s, 'underline', false);
    expect(textFormatOf(s)).toEqual({
      bold: true,
      italic: false,
      underline: false,
      strikethrough: true,
    });
    expect(s).not.toHaveProperty('fontStyle');
    expect(s).not.toHaveProperty('underline');
  });

  it('writes an explicit normal weight so a heavier default cannot win', () => {
    expect(
      withTextFormat({ fontWeight: '600' }, 'bold', false).fontWeight
    ).toBe('normal');
  });

  it('leaves the rest of the style alone', () => {
    const s = withTextFormat({ fill: '#fff', fontSize: 20 }, 'italic', true);
    expect(s).toEqual({ fill: '#fff', fontSize: 20, fontStyle: 'italic' });
  });
});

describe('nextTextFormatValue', () => {
  it('turns a mixed selection on, and an all-on selection off', () => {
    const bold = { fontWeight: 'bold' };
    expect(nextTextFormatValue([bold, {}], 'bold')).toBe(true);
    expect(nextTextFormatValue([bold, bold], 'bold')).toBe(false);
    expect(nextTextFormatValue([{}], 'italic')).toBe(true);
  });
});

describe('textDecorationOf', () => {
  it('combines underline and strike-through', () => {
    expect(textDecorationOf({})).toBeUndefined();
    expect(textDecorationOf({ underline: true })).toBe('underline');
    expect(textDecorationOf({ strikethrough: true })).toBe('line-through');
    expect(textDecorationOf({ underline: true, strikethrough: true })).toBe(
      'underline line-through'
    );
  });
});
