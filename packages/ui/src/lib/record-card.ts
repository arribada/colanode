// ABOUTME: What a record card prints for a field: plain text where the field
// ABOUTME: is text, so it can wrap and be cut cleanly instead of sitting in an input.
import { FieldAttributes, FieldValue } from '@colanode/core';

// The text of a text field, or null when the field is of another type or
// holds nothing worth a line. Other types keep their own component (badges,
// dates, check marks): only free text gains from being laid out as text.
export const getRecordCardText = (
  field: FieldAttributes,
  record: { fields: Record<string, FieldValue> }
): string | null => {
  if (field.type !== 'text') {
    return null;
  }

  const value = record.fields[field.id];
  if (!value || value.type !== 'text') {
    return null;
  }

  const text = value.value.trim();
  return text === '' ? null : text;
};
