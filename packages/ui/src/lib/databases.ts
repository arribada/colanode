import { LocalRecordNode } from '@colanode/client/types';
import {
  compareString,
  FieldAttributes,
  FieldType,
  FieldValue,
  generateFractionalIndex,
  isStringArray,
  MultiSelectFieldAttributes,
  SelectFieldAttributes,
  DatabaseViewFieldAttributes,
  DatabaseViewFilterAttributes,
  DatabaseViewLayout,
  DatabaseViewFieldFilterAttributes,
  DatabaseViewConditionalColorAttributes,
} from '@colanode/core';
import { sortByIndex } from '@colanode/ui/lib/reorder-index';

export const getDefaultFieldWidth = (type: FieldType): number => {
  if (!type) return 0;

  switch (type.toLowerCase()) {
    case 'name':
      return 200;
    case 'autonumber':
      return 150;
    case 'boolean':
      return 100;
    case 'button':
      return 100;
    case 'collaborator':
      return 200;
    case 'created_at':
      return 200;
    case 'created_by':
      return 200;
    case 'date':
      return 200;
    case 'email':
      return 200;
    case 'file':
      return 200;
    case 'formula':
      return 200;
    case 'multi_select':
      return 200;
    case 'number':
      return 150;
    case 'phone':
      return 200;
    case 'relation':
      return 200;
    case 'rollup':
      return 200;
    case 'select':
      return 200;
    case 'text':
      return 200;
    case 'updated_at':
      return 200;
    case 'updated_by':
      return 200;
    case 'url':
      return 200;
    default:
      return 200;
  }
};

export const getDefaultNameWidth = (): number => {
  return 300;
};

export const getDefaultViewFieldDisplay = (
  layout: DatabaseViewLayout
): boolean => {
  return layout === 'table';
};

export const GALLERY_CARD_MAX_FIELDS = 4;

const galleryCoverColorClasses = [
  'bg-gray-100 dark:bg-gray-900',
  'bg-orange-100 dark:bg-orange-900',
  'bg-yellow-100 dark:bg-yellow-900',
  'bg-green-100 dark:bg-green-900',
  'bg-blue-100 dark:bg-blue-900',
  'bg-purple-100 dark:bg-purple-900',
  'bg-pink-100 dark:bg-pink-900',
  'bg-red-100 dark:bg-red-900',
];

export const getGalleryCoverColorClass = (recordId: string): string => {
  let hash = 0;
  for (let i = 0; i < recordId.length; i++) {
    hash = (hash * 31 + recordId.charCodeAt(i)) | 0;
  }

  const index = Math.abs(hash) % galleryCoverColorClasses.length;
  return galleryCoverColorClasses[index] ?? 'bg-gray-100 dark:bg-gray-900';
};

interface SelectOptionColor {
  label: string;
  value: string;
  class: string;
  lightClass: string;
}

export const selectOptionColors: SelectOptionColor[] = [
  {
    label: 'Gray',
    value: 'gray',
    class: 'bg-gray-200 dark:bg-gray-800',
    lightClass: 'bg-gray-50 dark:bg-gray-900',
  },
  {
    label: 'Orange',
    value: 'orange',
    class: 'bg-orange-200 dark:bg-orange-800',
    lightClass: 'bg-orange-50 dark:bg-orange-900',
  },
  {
    label: 'Yellow',
    value: 'yellow',
    class: 'bg-yellow-200 dark:bg-yellow-800',
    lightClass: 'bg-yellow-50 dark:bg-yellow-900',
  },
  {
    label: 'Green',
    value: 'green',
    class: 'bg-green-200 dark:bg-green-800',
    lightClass: 'bg-green-50 dark:bg-green-900',
  },
  {
    label: 'Blue',
    value: 'blue',
    class: 'bg-blue-200 dark:bg-blue-800',
    lightClass: 'bg-blue-50 dark:bg-blue-900',
  },
  {
    label: 'Purple',
    value: 'purple',
    class: 'bg-purple-200 dark:bg-purple-800',
    lightClass: 'bg-purple-50 dark:bg-purple-900',
  },
  {
    label: 'Pink',
    value: 'pink',
    class: 'bg-pink-200 dark:bg-pink-800',
    lightClass: 'bg-pink-50 dark:bg-pink-900',
  },
  {
    label: 'Red',
    value: 'red',
    class: 'bg-red-200 dark:bg-red-800',
    lightClass: 'bg-red-50 dark:bg-red-900',
  },
];

export const getSelectOptionColorClass = (color: string): string => {
  return selectOptionColors.find((c) => c.value === color)?.class || '';
};

export const getSelectOptionLightColorClass = (color: string): string => {
  return selectOptionColors.find((c) => c.value === color)?.lightClass || '';
};

export const getRandomSelectOptionColor = (): string => {
  const randomIndex = Math.floor(Math.random() * selectOptionColors.length);
  const randomColor = selectOptionColors[randomIndex] ?? selectOptionColors[0]!;

  return randomColor.value;
};

export interface FieldFilterOperator {
  label: string;
  value: string;
}

export const nameFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Contains',
    value: 'contains',
  },
  {
    label: 'Does Not Contain',
    value: 'does_not_contain',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const booleanFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is True',
    value: 'is_true',
  },
  {
    label: 'Is False',
    value: 'is_false',
  },
];

export const collaboratorFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Me',
    value: 'is_me',
  },
  {
    label: 'Is Not Me',
    value: 'is_not_me',
  },
  {
    label: 'Is In',
    value: 'is_in',
  },
  {
    label: 'Is Not In',
    value: 'is_not_in',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const createdAtFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Today',
    value: 'is_today',
  },
  {
    label: 'Is This Week',
    value: 'is_this_week',
  },
  {
    label: 'Is This Month',
    value: 'is_this_month',
  },
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Is on or after',
    value: 'is_on_or_after',
  },
  {
    label: 'Is on or before',
    value: 'is_on_or_before',
  },
  {
    label: 'Is After',
    value: 'is_after',
  },
  {
    label: 'Is Before',
    value: 'is_before',
  },
];

export const createdByFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Me',
    value: 'is_me',
  },
  {
    label: 'Is Not Me',
    value: 'is_not_me',
  },
  {
    label: 'Is In',
    value: 'is_in',
  },
  {
    label: 'Is Not In',
    value: 'is_not_in',
  },
];

export const dateFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Between',
    value: 'is_between',
  },
  {
    label: 'Is Today',
    value: 'is_today',
  },
  {
    label: 'Is This Week',
    value: 'is_this_week',
  },
  {
    label: 'Is This Month',
    value: 'is_this_month',
  },
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Is on or after',
    value: 'is_on_or_after',
  },
  {
    label: 'Is on or before',
    value: 'is_on_or_before',
  },
  {
    label: 'Is After',
    value: 'is_after',
  },
  {
    label: 'Is Before',
    value: 'is_before',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const emailFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Contains',
    value: 'contains',
  },
  {
    label: 'Does Not Contain',
    value: 'does_not_contain',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const fileFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is In',
    value: 'is_in',
  },
  {
    label: 'Is Not In',
    value: 'is_not_in',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const multiSelectFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is In',
    value: 'is_in',
  },
  {
    label: 'Is Not In',
    value: 'is_not_in',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const numberFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Is Greater Than',
    value: 'is_greater_than',
  },
  {
    label: 'Is Less Than',
    value: 'is_less_than',
  },
  {
    label: 'Is Greater Than Or Equal To',
    value: 'is_greater_than_or_equal_to',
  },
  {
    label: 'Is Less Than Or Equal To',
    value: 'is_less_than_or_equal_to',
  },
  {
    label: 'Is Between',
    value: 'is_between',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const phoneFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Contains',
    value: 'contains',
  },
  {
    label: 'Does Not Contain',
    value: 'does_not_contain',
  },
];

export const relationFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is In',
    value: 'is_in',
  },
  {
    label: 'Is Not In',
    value: 'is_not_in',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const selectFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is In',
    value: 'is_in',
  },
  {
    label: 'Is Not In',
    value: 'is_not_in',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const textFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Contains',
    value: 'contains',
  },
  {
    label: 'Does Not Contain',
    value: 'does_not_contain',
  },
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },

  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const urlFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Contains',
    value: 'contains',
  },
  {
    label: 'Does Not Contain',
    value: 'does_not_contain',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const updatedByFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Me',
    value: 'is_me',
  },
  {
    label: 'Is Not Me',
    value: 'is_not_me',
  },
  {
    label: 'Is In',
    value: 'is_in',
  },
  {
    label: 'Is Not In',
    value: 'is_not_in',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const updatedAtFieldFilterOperators: FieldFilterOperator[] = [
  {
    label: 'Is Today',
    value: 'is_today',
  },
  {
    label: 'Is This Week',
    value: 'is_this_week',
  },
  {
    label: 'Is This Month',
    value: 'is_this_month',
  },
  {
    label: 'Is Equal To',
    value: 'is_equal_to',
  },
  {
    label: 'Is Not Equal To',
    value: 'is_not_equal_to',
  },
  {
    label: 'Is on or after',
    value: 'is_on_or_after',
  },
  {
    label: 'Is on or before',
    value: 'is_on_or_before',
  },
  {
    label: 'Is After',
    value: 'is_after',
  },
  {
    label: 'Is Before',
    value: 'is_before',
  },
  {
    label: 'Is Empty',
    value: 'is_empty',
  },
  {
    label: 'Is Not Empty',
    value: 'is_not_empty',
  },
];

export const getFieldFilterOperators = (
  type: FieldType
): FieldFilterOperator[] => {
  if (!type) return [];

  switch (type) {
    case 'boolean':
      return booleanFieldFilterOperators;
    case 'collaborator':
      return collaboratorFieldFilterOperators;
    case 'created_at':
      return createdAtFieldFilterOperators;
    case 'created_by':
      return createdByFieldFilterOperators;
    case 'date':
      return dateFieldFilterOperators;
    case 'email':
      return emailFieldFilterOperators;
    case 'file':
      return fileFieldFilterOperators;
    case 'multi_select':
      return multiSelectFieldFilterOperators;
    case 'number':
      return numberFieldFilterOperators;
    case 'phone':
      return phoneFieldFilterOperators;
    case 'relation':
      return relationFieldFilterOperators;
    case 'select':
      return selectFieldFilterOperators;
    case 'text':
      return textFieldFilterOperators;
    case 'url':
      return urlFieldFilterOperators;
    default:
      return [];
  }
};

/**
 * The operator a stored filter EFFECTIVELY runs with.
 *
 * Every filter popover renders `operators.find((o) => o.value === stored) ??
 * operators[0]`, but not one of them stores that fallback back. A view saved by
 * an older build therefore DISPLAYS "Is In" while still STORING an operator the
 * engine has never heard of, so a filter that reads as active quietly matches
 * nothing at all. Resolving it at read time keeps what runs identical to what
 * the panel draws, without rewriting anybody's saved view.
 */
export const getEffectiveFilterOperator = (
  type: FieldType,
  operator: string
): string => {
  const operators = getFieldFilterOperators(type);
  const first = operators[0];
  if (!first) {
    // Types with no declared operators (updated_at, updated_by) have nothing to
    // resolve against, so the stored operator is left exactly as it is.
    return operator;
  }

  return operators.some((candidate) => candidate.value === operator)
    ? operator
    : first.value;
};

/** The same filter, with its operator resolved. Identity when already valid. */
export const withEffectiveOperator = <T extends { operator: string }>(
  filter: T,
  type: FieldType
): T => {
  const operator = getEffectiveFilterOperator(type, filter.operator);
  return operator === filter.operator ? filter : { ...filter, operator };
};

/**
 * How a set-membership filter (select, created by, updated by) treats its
 * values: match them, match everything else, or do nothing.
 *
 * The third case is the whole point. Those builders used to end with
 * `operator === 'is_in' ? combined : not(combined)`, so ANY other operator
 * returned the INVERSE of what was asked. That is the failure mode that hides
 * best: the view stays full instead of going empty, and looks unfiltered.
 */
export type SetFilterMode = 'include' | 'exclude' | null;

export const getSetFilterMode = (operator: string): SetFilterMode => {
  if (operator === 'is_in') {
    return 'include';
  }

  if (operator === 'is_not_in') {
    return 'exclude';
  }

  return null;
};

/**
 * The same filter, carrying an operator its field type actually declares.
 *
 * Resolving at read time keeps a stale filter behaving the way its panel draws
 * it, but the write path still dragged the stale operator forward: every
 * popover writes `{ ...filter, value }` when an option is toggled, so the
 * stored view never converged. Healing on write fixes that, and with it the
 * paths that do NOT resolve -- prefilling a new record from the active filters
 * checks for 'is_in' literally, so a record created in a filtered view used to
 * come out with the grouped field empty.
 */
export const healFilterOperator = (
  filter: DatabaseViewFilterAttributes,
  fields: FieldAttributes[]
): DatabaseViewFilterAttributes => {
  if (filter.type !== 'field') {
    return filter;
  }

  const field = fields.find((candidate) => candidate.id === filter.fieldId);
  if (!field) {
    // The name filter, or a field that has since been deleted: nothing to
    // resolve against, so the filter is left untouched.
    return filter;
  }

  return withEffectiveOperator(filter, field.type);
};

export const filterRecords = (
  records: LocalRecordNode[],
  filter: DatabaseViewFilterAttributes,
  field: FieldAttributes,
  currentUserId: string
): LocalRecordNode[] => {
  return records.filter((record) =>
    recordMatchesFilter(record, filter, field, currentUserId)
  );
};

const recordMatchesFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFilterAttributes,
  field: FieldAttributes,
  currentUserId: string
) => {
  if (filter.type === 'group') {
    return false;
  }

  switch (field.type) {
    case 'boolean':
      return recordMatchesBooleanFilter(record, filter, field);
    case 'collaborator':
      return recordMatchesCollaboratorFilter(record, filter, field);
    case 'created_at':
      return recordMatchesCreatedAtFilter(record, filter);
    case 'created_by':
      return recordMatchesCreatedByFilter(record, filter, currentUserId);
    case 'updated_at':
      return recordMatchesUpdatedAtFilter(record, filter);
    case 'date':
      return recordMatchesDateFilter(record, filter, field);
    case 'email':
      return recordMatchesEmailFilter(record, filter, field);
    case 'file':
      return recordMatchesFileFilter(record, filter, field);
    case 'multi_select':
      return recordMatchesMultiSelectFilter(record, filter, field);
    case 'number':
      return recordMatchesNumberFilter(record, filter, field);
    case 'phone':
      return recordMatchesPhoneFilter(record, filter, field);
    case 'select':
      return recordMatchesSelectFilter(record, filter, field);
    case 'text':
      return recordMatchesTextFilter(record, filter, field);
    case 'url':
      return recordMatchesUrlFilter(record, filter, field);
    default:
      return false;
  }
};

const recordMatchesBooleanFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];
  if (filter.operator === 'is_true') {
    return (
      fieldValue && fieldValue.type === 'boolean' && fieldValue.value === true
    );
  }

  if (filter.operator === 'is_false') {
    return (
      !fieldValue ||
      (fieldValue &&
        fieldValue.type === 'boolean' &&
        fieldValue.value === false)
    );
  }

  return false;
};

const recordMatchesCollaboratorFilter = (
  _: LocalRecordNode,
  __: DatabaseViewFilterAttributes,
  ___: FieldAttributes
) => {
  return false;
};

const recordMatchesCreatedAtFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes
) => {
  if (!filter.value) return false;

  if (typeof filter.value !== 'string') {
    return true;
  }

  const filterDate = new Date(filter.value);
  filterDate.setHours(0, 0, 0, 0); // Set time to midnight

  const recordDate = new Date(record.createdAt);
  recordDate.setHours(0, 0, 0, 0); // Set time to midnight

  switch (filter.operator) {
    case 'is_equal_to':
      return recordDate.getTime() === filterDate.getTime();
    case 'is_not_equal_to':
      return recordDate.getTime() !== filterDate.getTime();
    case 'is_on_or_after':
      return recordDate.getTime() >= filterDate.getTime();
    case 'is_on_or_before':
      return recordDate.getTime() <= filterDate.getTime();
    case 'is_after':
      return recordDate.getTime() > filterDate.getTime();
    case 'is_before':
      return recordDate.getTime() < filterDate.getTime();
  }

  return false;
};

const recordMatchesUpdatedAtFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes
) => {
  if (!filter.value) return false;
  if (typeof filter.value !== 'string') return true;
  if (!record.updatedAt) return false;

  const filterDate = new Date(filter.value);
  filterDate.setHours(0, 0, 0, 0);
  const recordDate = new Date(record.updatedAt);
  recordDate.setHours(0, 0, 0, 0);

  switch (filter.operator) {
    case 'is_equal_to':
      return recordDate.getTime() === filterDate.getTime();
    case 'is_not_equal_to':
      return recordDate.getTime() !== filterDate.getTime();
    case 'is_on_or_after':
      return recordDate.getTime() >= filterDate.getTime();
    case 'is_on_or_before':
      return recordDate.getTime() <= filterDate.getTime();
    case 'is_after':
      return recordDate.getTime() > filterDate.getTime();
    case 'is_before':
      return recordDate.getTime() < filterDate.getTime();
  }

  return false;
};

const recordMatchesCreatedByFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  currentUserId: string
) => {
  const createdBy = record.createdBy;
  if (!createdBy) {
    return false;
  }

  if (filter.operator === 'is_me') {
    return createdBy === currentUserId;
  }

  if (filter.operator === 'is_not_me') {
    return createdBy !== currentUserId;
  }

  if (!isStringArray(filter.value)) {
    return true;
  }

  if (filter.operator === 'is_in') {
    return filter.value.includes(createdBy);
  }

  if (filter.operator === 'is_not_in') {
    return !filter.value.includes(createdBy);
  }

  return false;
};

const recordMatchesDateFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];
  if (filter.operator === 'is_empty') {
    return !fieldValue;
  }

  if (filter.operator === 'is_not_empty') {
    return !!fieldValue;
  }

  if (!fieldValue || fieldValue.type !== 'string') {
    return false;
  }

  const recordDate = new Date(fieldValue.value);
  recordDate.setHours(0, 0, 0, 0); // Set time to midnight

  if (filter.operator === 'is_between') {
    const range = Array.isArray(filter.value) ? filter.value : [];
    const startRaw = typeof range[0] === 'string' ? range[0] : '';
    const endRaw = typeof range[1] === 'string' ? range[1] : '';
    const start = startRaw ? new Date(startRaw) : null;
    const end = endRaw ? new Date(endRaw) : null;
    if (start) start.setHours(0, 0, 0, 0);
    if (end) end.setHours(0, 0, 0, 0);
    if (!start && !end) return false;
    if (start && recordDate.getTime() < start.getTime()) return false;
    if (end && recordDate.getTime() > end.getTime()) return false;
    return true;
  }

  if (typeof filter.value !== 'string') {
    return true;
  }

  const filterDate = new Date(filter.value);
  filterDate.setHours(0, 0, 0, 0); // Set time to midnight

  switch (filter.operator) {
    case 'is_equal_to':
      return recordDate.getTime() === filterDate.getTime();
    case 'is_not_equal_to':
      return recordDate.getTime() !== filterDate.getTime();
    case 'is_on_or_after':
      return recordDate.getTime() >= filterDate.getTime();
    case 'is_on_or_before':
      return recordDate.getTime() <= filterDate.getTime();
    case 'is_after':
      return recordDate.getTime() > filterDate.getTime();
    case 'is_before':
      return recordDate.getTime() < filterDate.getTime();
  }

  return false;
};

const recordMatchesEmailFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];

  if (filter.operator === 'is_empty') {
    return !fieldValue;
  }

  if (filter.operator === 'is_not_empty') {
    return !!fieldValue;
  }

  if (!fieldValue || fieldValue.type !== 'string') {
    return false;
  }

  if (typeof filter.value !== 'string') {
    return true;
  }

  const filterValue = filter.value;
  if (!filterValue) {
    return true;
  }

  switch (filter.operator) {
    case 'is_equal_to':
      return fieldValue.value === filterValue;
    case 'is_not_equal_to':
      return fieldValue.value !== filterValue;
    case 'contains':
      return fieldValue.value.includes(filterValue);
    case 'does_not_contain':
      return !fieldValue.value.includes(filterValue);
  }

  return false;
};

const recordMatchesFileFilter = (
  _: LocalRecordNode,
  __: DatabaseViewFilterAttributes,
  ___: FieldAttributes
) => {
  return false;
};

const recordMatchesMultiSelectFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];
  const selectValues =
    fieldValue?.type === 'string_array' ? fieldValue.value : [];

  if (filter.operator === 'is_empty') {
    return selectValues.length === 0;
  }

  if (filter.operator === 'is_not_empty') {
    return selectValues.length > 0;
  }

  if (!isStringArray(filter.value)) {
    return true;
  }

  switch (filter.operator) {
    case 'is_in':
      return filter.value.some((value) => selectValues.includes(value));
    case 'is_not_in':
      return !filter.value.some((value) => selectValues.includes(value));
  }

  return false;
};

const recordMatchesNumberFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];

  if (filter.operator === 'is_empty') {
    return !fieldValue;
  }

  if (filter.operator === 'is_not_empty') {
    return !!fieldValue;
  }

  const numericValue =
    fieldValue && fieldValue.type === 'number' ? fieldValue.value : null;

  if (filter.operator === 'is_between') {
    if (numericValue == null) return false;
    const range = Array.isArray(filter.value) ? filter.value : [];
    const min = parseFloat(String(range[0] ?? ''));
    const max = parseFloat(String(range[1] ?? ''));
    if (Number.isNaN(min) && Number.isNaN(max)) return false;
    if (!Number.isNaN(min) && numericValue < min) return false;
    if (!Number.isNaN(max) && numericValue > max) return false;
    return true;
  }

  if (!fieldValue || fieldValue.type !== 'number') {
    return false;
  }

  if (typeof filter.value !== 'number' || Number.isNaN(filter.value)) {
    return false;
  }

  const filterValue = filter.value;

  switch (filter.operator) {
    case 'is_equal_to':
      return fieldValue.value === filterValue;
    case 'is_not_equal_to':
      return fieldValue.value !== filterValue;
    case 'is_greater_than':
      return fieldValue.value > filterValue;
    case 'is_less_than':
      return fieldValue.value < filterValue;
    case 'is_greater_than_or_equal_to':
      return fieldValue.value >= filterValue;
    case 'is_less_than_or_equal_to':
      return fieldValue.value <= filterValue;
  }

  return false;
};

const recordMatchesPhoneFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];

  if (filter.operator === 'is_empty') {
    return !fieldValue;
  }

  if (filter.operator === 'is_not_empty') {
    return !!fieldValue;
  }

  if (!fieldValue || fieldValue.type !== 'string') {
    return false;
  }

  if (typeof filter.value !== 'string') {
    return true;
  }

  const filterValue = filter.value;
  if (!filterValue) {
    return true;
  }

  switch (filter.operator) {
    case 'is_equal_to':
      return fieldValue.value === filterValue;
    case 'is_not_equal_to':
      return fieldValue.value !== filterValue;
    case 'contains':
      return fieldValue.value.includes(filterValue);
    case 'does_not_contain':
      return !fieldValue.value.includes(filterValue);
  }

  return false;
};

const recordMatchesSelectFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];

  if (filter.operator === 'is_empty') {
    return !fieldValue;
  }

  if (filter.operator === 'is_not_empty') {
    return !!fieldValue;
  }

  if (!fieldValue || fieldValue.type !== 'string') {
    return false;
  }

  if (!isStringArray(filter.value)) {
    return true;
  }

  const selectValues = fieldValue.value;

  switch (filter.operator) {
    case 'is_in':
      return filter.value.some((value) => selectValues.includes(value));
    case 'is_not_in':
      return !filter.value.some((value) => selectValues.includes(value));
  }

  return false;
};

const recordMatchesTextFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];

  if (filter.operator === 'is_empty') {
    return !fieldValue;
  }

  if (filter.operator === 'is_not_empty') {
    return !!fieldValue;
  }

  if (!fieldValue || fieldValue.type !== 'text') {
    return false;
  }

  if (typeof filter.value !== 'string') {
    return true;
  }

  const filterValue = filter.value;
  if (!filterValue) {
    return true;
  }

  switch (filter.operator) {
    case 'is_equal_to':
      return fieldValue.value === filterValue;
    case 'is_not_equal_to':
      return fieldValue.value !== filterValue;
    case 'contains':
      return fieldValue.value.includes(filterValue);
    case 'does_not_contain':
      return !fieldValue.value.includes(filterValue);
  }

  return false;
};

const recordMatchesUrlFilter = (
  record: LocalRecordNode,
  filter: DatabaseViewFieldFilterAttributes,
  field: FieldAttributes
) => {
  const fieldValue = record.fields[field.id];

  if (filter.operator === 'is_empty') {
    return !fieldValue;
  }

  if (filter.operator === 'is_not_empty') {
    return !!fieldValue;
  }

  if (!fieldValue || fieldValue.type !== 'string') {
    return false;
  }

  if (typeof filter.value !== 'string') {
    return true;
  }

  const filterValue = filter.value;
  if (!filterValue) {
    return true;
  }

  switch (filter.operator) {
    case 'is_equal_to':
      return fieldValue.value === filterValue;
    case 'is_not_equal_to':
      return fieldValue.value !== filterValue;
    case 'contains':
      return fieldValue.value.includes(filterValue);
    case 'does_not_contain':
      return !fieldValue.value.includes(filterValue);
  }

  return false;
};

export const isFilterableField = (field: FieldAttributes) => {
  // Formula and rollup values are derived at read-time and are not stored in
  // SQLite, so the SQL-backed filters cannot target them.
  if (
    field.type === 'formula' ||
    field.type === 'rollup' ||
    field.type === 'file'
  ) {
    return false;
  }

  return true;
};

export const isSortableField = (field: FieldAttributes) => {
  return (
    field.type === 'text' ||
    field.type === 'number' ||
    field.type === 'date' ||
    field.type === 'created_at' ||
    field.type === 'email' ||
    field.type === 'phone' ||
    field.type === 'select' ||
    field.type === 'url' ||
    field.type === 'multi_select' ||
    field.type === 'created_by' ||
    field.type === 'updated_at' ||
    field.type === 'updated_by' ||
    field.type === 'rating' ||
    // Formula values are materialised into a real stored FieldValue on write
    // (see materializeRecordFormulas), so the view query can order by them.
    field.type === 'formula'
  );
};

export const generateViewFieldIndex = (
  databaseFields: FieldAttributes[],
  viewFields: DatabaseViewFieldAttributes[],
  fieldId: string,
  after: string
): string | null => {
  const field = databaseFields.find((f) => f.id === fieldId);
  if (!field) {
    return null;
  }

  if (databaseFields.length <= 1) {
    return null;
  }

  const mergedIndexes = databaseFields
    .map((f) => {
      const viewField = viewFields.find((vf) => vf.id === f.id);
      return {
        id: f.id,
        databaseIndex: f.index,
        viewIndex: viewField?.index ?? null,
      };
    })
    .sort((a, b) =>
      compareString(
        a.viewIndex ?? a.databaseIndex,
        b.viewIndex ?? b.databaseIndex
      )
    );

  if (after === 'name') {
    const firstField = mergedIndexes[0];
    if (!firstField) {
      return null;
    }

    const nextIndex = firstField.viewIndex ?? firstField.databaseIndex;
    return generateFractionalIndex(null, nextIndex);
  }

  const afterFieldArrayIndex = mergedIndexes.findIndex((f) => f.id === after);
  if (afterFieldArrayIndex === -1) {
    return null;
  }

  const afterFieldIndex = mergedIndexes[afterFieldArrayIndex];
  if (!afterFieldIndex) {
    return null;
  }

  const previousIndex =
    afterFieldIndex?.viewIndex ?? afterFieldIndex?.databaseIndex ?? null;
  let nextIndex: string | null = null;

  if (afterFieldArrayIndex < mergedIndexes.length) {
    const nextFieldIndex = mergedIndexes[afterFieldArrayIndex + 1];
    nextIndex =
      nextFieldIndex?.viewIndex ?? nextFieldIndex?.databaseIndex ?? null;
  }

  let newIndex = generateFractionalIndex(previousIndex, nextIndex);

  const maxDatabaseIndex = mergedIndexes
    .map((f) => f.databaseIndex)
    .sort((a, b) => -compareString(a, b))[0]!;

  const newPotentialFieldIndex = generateFractionalIndex(
    maxDatabaseIndex,
    null
  );

  if (newPotentialFieldIndex === newIndex) {
    newIndex = generateFractionalIndex(previousIndex, newPotentialFieldIndex);
  }

  return newIndex;
};

export const generateFieldValuesFromFilters = (
  fields: FieldAttributes[],
  filters: DatabaseViewFilterAttributes[],
  userId: string
): Record<string, FieldValue> => {
  if (fields.length === 0 || filters.length === 0) {
    return {};
  }

  const fieldValues: Record<string, FieldValue> = {};

  for (const filter of filters) {
    if (filter.type !== 'field') continue;

    const field = fields.find((f) => f.id === filter.fieldId);
    if (!field) continue;

    const value = generateValueFromFilter(field, filter, userId);
    if (!value) continue;

    fieldValues[field.id] = value;
  }

  return fieldValues;
};

const generateValueFromFilter = (
  field: FieldAttributes,
  filter: DatabaseViewFieldFilterAttributes,
  userId: string
): FieldValue | null => {
  switch (field.type) {
    case 'boolean': {
      return generateBooleanValue(filter);
    }
    case 'collaborator': {
      return generateCollaboratorValue(filter, userId);
    }
    case 'date': {
      return generateDateValue(filter);
    }
    case 'email': {
      return generateEmailValue(filter);
    }
    case 'file': {
      return generateFileValue(filter);
    }
    case 'multi_select': {
      return generateMultiSelectValue(field, filter);
    }
    case 'number': {
      return generateNumberValue(filter);
    }
    case 'phone': {
      return generatePhoneValue(filter);
    }
    case 'relation': {
      return generateRelationValue(filter);
    }
    case 'select': {
      return generateSelectValue(field, filter);
    }
    case 'text': {
      return generateTextValue(filter);
    }
    case 'url': {
      return generateUrlValue(filter);
    }
    default:
      return null;
  }
};

const generateBooleanValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (filter.operator === 'is_true') {
    return { type: 'boolean', value: true };
  }

  if (filter.operator === 'is_false') {
    return { type: 'boolean', value: false };
  }

  return null;
};

const generateCollaboratorValue = (
  filter: DatabaseViewFieldFilterAttributes,
  userId: string
): FieldValue | null => {
  if (filter.operator === 'is_me') {
    return { type: 'string_array', value: [userId] };
  }

  if (filter.operator === 'is_in' && Array.isArray(filter.value)) {
    const firstValue = filter.value[0];
    if (!firstValue) {
      return null;
    }

    return { type: 'string_array', value: [firstValue] };
  }

  if (filter.operator === 'is_not_empty') {
    return { type: 'string_array', value: [userId] };
  }

  return null;
};

const generateDateValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (typeof filter.value !== 'string') {
    return null;
  }

  if (filter.operator === 'is_equal_to') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'is_on_or_after') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'is_on_or_before') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'is_after') {
    const date = new Date(filter.value);
    date.setDate(date.getDate() + 1);
    return { type: 'string', value: date.toISOString() };
  }

  if (filter.operator === 'is_before') {
    const date = new Date(filter.value);
    date.setDate(date.getDate() - 1);
    return { type: 'string', value: date.toISOString() };
  }

  if (filter.operator === 'is_not_empty') {
    return { type: 'string', value: new Date().toISOString() };
  }

  return null;
};

const generateEmailValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (typeof filter.value !== 'string') {
    return null;
  }

  if (filter.operator === 'is_equal_to') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'contains') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'is_not_empty') {
    return { type: 'string', value: '#' };
  }

  return null;
};

const generateFileValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (filter.operator === 'is_in' && Array.isArray(filter.value)) {
    const firstValue = filter.value[0];
    if (!firstValue) {
      return null;
    }

    return { type: 'string_array', value: [firstValue] };
  }

  return null;
};

const generateMultiSelectValue = (
  field: MultiSelectFieldAttributes,
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (filter.operator === 'is_in' && Array.isArray(filter.value)) {
    const firstValue = filter.value[0];
    if (!firstValue) {
      return null;
    }

    return { type: 'string_array', value: [firstValue] };
  }

  if (
    filter.operator === 'is_not_empty' &&
    field.options &&
    Object.keys(field.options).length > 0
  ) {
    const firstOption = sortByIndex(Object.values(field.options))[0];
    if (!firstOption) {
      return null;
    }

    return { type: 'string_array', value: [firstOption.id] };
  }

  return null;
};

// A view filtered on "Requirement is HW-3" creates its records linked to
// HW-3. Only an inclusion says which record: is_not_empty names none.
const generateRelationValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (filter.operator === 'is_in' && Array.isArray(filter.value)) {
    const ids = filter.value.filter(
      (value): value is string => typeof value === 'string' && value.length > 0
    );
    return ids.length > 0 ? { type: 'string_array', value: [ids[0]!] } : null;
  }

  return null;
};

const generateNumberValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (typeof filter.value !== 'number') {
    return null;
  }

  if (filter.operator === 'is_equal_to') {
    return { type: 'number', value: filter.value };
  }

  if (filter.operator === 'is_greater_than') {
    return { type: 'number', value: filter.value + 1 };
  }

  if (filter.operator === 'is_less_than') {
    return { type: 'number', value: filter.value - 1 };
  }

  if (filter.operator === 'is_greater_than_or_equal_to') {
    return { type: 'number', value: filter.value };
  }

  if (filter.operator === 'is_less_than_or_equal_to') {
    return { type: 'number', value: filter.value };
  }

  if (filter.operator === 'is_not_empty') {
    return { type: 'number', value: 0 };
  }

  return null;
};

const generatePhoneValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (typeof filter.value !== 'string') {
    return null;
  }

  if (filter.operator === 'is_equal_to') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'contains') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'is_not_empty') {
    return { type: 'string', value: '#' };
  }

  return null;
};

const generateSelectValue = (
  field: SelectFieldAttributes,
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (filter.operator === 'is_in' && Array.isArray(filter.value)) {
    const firstValue = filter.value[0];
    if (!firstValue) {
      return null;
    }

    return { type: 'string', value: firstValue };
  }

  if (
    filter.operator === 'is_not_empty' &&
    field.options &&
    Object.keys(field.options).length > 0
  ) {
    const firstOption = sortByIndex(Object.values(field.options))[0];
    if (!firstOption) {
      return null;
    }

    return { type: 'string', value: firstOption.id };
  }

  return null;
};

const generateTextValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (typeof filter.value !== 'string') {
    return null;
  }

  if (filter.operator === 'is_equal_to') {
    return { type: 'text', value: filter.value };
  }

  if (filter.operator === 'contains') {
    return { type: 'text', value: filter.value };
  }

  if (filter.operator === 'is_not_empty') {
    return { type: 'text', value: '#' };
  }

  return null;
};

const generateUrlValue = (
  filter: DatabaseViewFieldFilterAttributes
): FieldValue | null => {
  if (typeof filter.value !== 'string') {
    return null;
  }

  if (filter.operator === 'is_equal_to') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'contains') {
    return { type: 'string', value: filter.value };
  }

  if (filter.operator === 'is_not_empty') {
    return { type: 'string', value: '#' };
  }

  return null;
};

// Minimal record shape the conditional-color evaluator needs. Works both with
// a full LocalRecordNode (table view) and the RecordContext (board/gallery/list).
export interface ConditionalColorEvaluable {
  id: string;
  fields: Record<string, FieldValue>;
  createdBy: string;
  createdAt: string;
}

// Returns the tailwind background class for the FIRST conditional-color rule a
// record matches, or '' when none match. Reuses the same per-field matching
// logic as the view filters.
export const getRecordConditionalColorClass = (
  record: ConditionalColorEvaluable,
  rules: DatabaseViewConditionalColorAttributes[] | null | undefined,
  fields: FieldAttributes[],
  currentUserId: string
): string => {
  if (!rules || rules.length === 0) {
    return '';
  }

  for (const rule of rules) {
    const field = fields.find((f) => f.id === rule.fieldId);
    if (!field) {
      continue;
    }

    const filter: DatabaseViewFieldFilterAttributes = {
      id: rule.id,
      fieldId: rule.fieldId,
      type: 'field',
      operator: rule.operator,
      value: rule.value ?? null,
    };

    if (
      recordMatchesFilter(
        record as unknown as LocalRecordNode,
        filter,
        field,
        currentUserId
      )
    ) {
      return getSelectOptionLightColorClass(rule.color);
    }
  }

  return '';
};

const stringifyFieldValueForAi = (
  value: FieldValue,
  field: FieldAttributes
): string => {
  switch (value.type) {
    case 'text':
      return value.value;
    case 'number':
      return String(value.value);
    case 'boolean':
      return value.value ? 'true' : 'false';
    case 'string':
      if (field.type === 'select') {
        const options = (field as SelectFieldAttributes).options ?? {};
        return options[value.value]?.name ?? value.value;
      }
      return value.value;
    case 'string_array':
      if (field.type === 'multi_select') {
        const options = (field as MultiSelectFieldAttributes).options ?? {};
        return value.value.map((id) => options[id]?.name ?? id).join(', ');
      }
      return value.value.join(', ');
    default:
      return '';
  }
};

// Builds a plain-text summary of a record's OTHER properties, to give the AI
// grounding when filling in `excludeFieldId`. Derived (formula/rollup) and the
// target field itself are omitted.
export const buildRecordAiContext = (
  record: { name?: string | null; fields: Record<string, FieldValue> },
  fields: FieldAttributes[],
  excludeFieldId: string
): string => {
  const lines: string[] = [];

  if (record.name) {
    lines.push(`Name: ${record.name}`);
  }

  for (const field of fields) {
    if (field.id === excludeFieldId) {
      continue;
    }
    if (field.type === 'formula' || field.type === 'rollup') {
      continue;
    }

    const value = record.fields[field.id];
    if (!value) {
      continue;
    }

    const text = stringifyFieldValueForAi(value, field);
    if (text) {
      lines.push(`${field.name}: ${text}`);
    }
  }

  return lines.join('\n');
};

// Field types computed from the record itself (not stored in `record.fields`),
// so they always have a value to show on a card.
export const COMPUTED_FIELD_TYPES: ReadonlySet<string> = new Set<FieldType>([
  'created_at',
  'created_by',
  'updated_at',
  'updated_by',
  'formula',
  'rollup',
  'autonumber',
]);

// Whether a field has no value for this record — used to hide empty fields on
// board / gallery / list cards (Notion never renders a blank field box).
export const isRecordFieldEmpty = (
  field: FieldAttributes,
  record: { fields: Record<string, FieldValue> }
): boolean => {
  if (COMPUTED_FIELD_TYPES.has(field.type)) {
    return false;
  }
  const value = record.fields[field.id];
  if (value == null) {
    return true;
  }
  const inner = (value as { value?: unknown }).value;
  if (inner == null || inner === '') {
    return true;
  }
  if (Array.isArray(inner) && inner.length === 0) {
    return true;
  }
  return false;
};
