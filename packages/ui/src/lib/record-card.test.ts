import { describe, expect, it } from 'vitest';

import { FieldAttributes, FieldValue } from '@colanode/core';
import { getRecordCardText } from '@colanode/ui/lib/record-card';

const field = (type: string, id = 'f1') =>
  ({ id, type, name: 'Field', index: 'a' }) as unknown as FieldAttributes;

const record = (fields: Record<string, FieldValue>) => ({ fields });

describe('getRecordCardText', () => {
  it('gives the text of a text field', () => {
    expect(
      getRecordCardText(
        field('text'),
        record({ f1: { type: 'text', value: 'WWF-YanaRiba-Rousquille' } })
      )
    ).toBe('WWF-YanaRiba-Rousquille');
  });

  it('drops the white space around it', () => {
    expect(
      getRecordCardText(
        field('text'),
        record({ f1: { type: 'text', value: '  two words \n' } })
      )
    ).toBe('two words');
  });

  it('gives nothing for a text field that is empty or only spaces', () => {
    expect(
      getRecordCardText(
        field('text'),
        record({ f1: { type: 'text', value: '' } })
      )
    ).toBeNull();
    expect(
      getRecordCardText(
        field('text'),
        record({ f1: { type: 'text', value: '   ' } })
      )
    ).toBeNull();
    expect(getRecordCardText(field('text'), record({}))).toBeNull();
  });

  it('leaves every other kind of field to its own component', () => {
    const fields = record({ f1: { type: 'string', value: 'abc' } });
    for (const type of [
      'select',
      'date',
      'url',
      'email',
      'number',
      'boolean',
    ]) {
      expect(getRecordCardText(field(type), fields)).toBeNull();
    }
  });

  it('does not print a value of another shape stored under a text field', () => {
    expect(
      getRecordCardText(
        field('text'),
        record({ f1: { type: 'string', value: 'left over' } })
      )
    ).toBeNull();
  });
});
