import { createContext, useContext } from 'react';

import { ViewField } from '@colanode/client/types';
import {
  DatabaseViewFilterAttributes,
  DatabaseViewSortAttributes,
  DatabaseViewLayout,
  DatabaseViewChartAttributes,
  DatabaseViewTimelineAttributes,
  DatabaseViewConditionalColorAttributes,
  SortDirection,
} from '@colanode/core';

interface DatabaseViewContext {
  id: string;
  name: string;
  avatar: string | null | undefined;
  layout: DatabaseViewLayout;
  fields: ViewField[];
  filters: DatabaseViewFilterAttributes[];
  sorts: DatabaseViewSortAttributes[];
  // Words typed in the toolbar's search box. Never saved: it narrows what this
  // reader sees right now, like a find-in-page over the database's records.
  searchText: string;
  setSearchText: (text: string) => void;
  // Ids of the records containing every typed word, or null while the box is
  // empty. useRecordsQuery narrows every layout's query to them.
  searchMatchIds: string[] | null;
  scopeMode: 'shared' | 'personal';
  setScopeMode: (mode: 'shared' | 'personal') => void;
  clearPersonal: () => void;
  groupBy: string | null | undefined;
  chart: DatabaseViewChartAttributes | null | undefined;
  timeline: DatabaseViewTimelineAttributes | null | undefined;
  conditionalColors: DatabaseViewConditionalColorAttributes[];
  nameWidth: number;
  nameWrap: boolean;
  zebra: boolean;
  // Table layout drawn as a plain read-only document table.
  plain: boolean;
  // Per-column summary footer choices, keyed by field id (or the special 'name'
  // id). Values are SummaryKind strings. Empty when no column has a summary.
  summaries: Record<string, string>;
  isSearchBarOpened: boolean;
  isSortsOpened: boolean;
  initFieldFilter: (fieldId: string) => void;
  initFieldSort: (fieldId: string, direction: SortDirection) => void;
  isFieldFilterOpened: (fieldId: string) => boolean;
  openSearchBar: () => void;
  closeSearchBar: () => void;
  openSorts: () => void;
  closeSorts: () => void;
  openFieldFilter: (fieldId: string) => void;
  closeFieldFilter: (fieldId: string) => void;
  // Creates a record seeded from the filters in force and answers with its
  // id. The record is opened unless `open` is false.
  createRecord: (
    filters?: DatabaseViewFilterAttributes[],
    options?: { open?: boolean }
  ) => Promise<string | null>;
  // Hide a group value (e.g. a Kanban column) by appending it to an
  // is_not_in filter on the field; the filter is then editable in the bar.
  hideColumnValue: (fieldId: string, optionId: string) => void;
}

export const DatabaseViewContext = createContext<DatabaseViewContext>(
  {} as DatabaseViewContext
);

export const useDatabaseView = () => useContext(DatabaseViewContext);
