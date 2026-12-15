import { useNavigate } from '@tanstack/react-router';
import { lazy, Suspense, useState } from 'react';
import { match } from 'ts-pattern';

import {
  LocalDatabaseViewNode,
  LocalRecordNode,
  ViewField,
} from '@colanode/client/types';
import {
  compareString,
  SortDirection,
  DatabaseViewFilterAttributes,
  DatabaseViewSortAttributes,
  SpecialId,
  generateId,
  IdType,
} from '@colanode/core';
import { ViewSkeleton } from '@colanode/ui/components/databases/view-skeleton';
import { useDatabase } from '@colanode/ui/contexts/database';
import { DatabaseViewContext } from '@colanode/ui/contexts/database-view';
import { useDatabaseViews } from '@colanode/ui/contexts/database-views';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { useDebouncedValue } from '@colanode/ui/hooks/use-debounced-value';
import { useIsMobile } from '@colanode/ui/hooks/use-is-mobile';
import { useMutation } from '@colanode/ui/hooks/use-mutation';
import { useRecordSearch } from '@colanode/ui/hooks/use-record-search';
import { useViewScope } from '@colanode/ui/hooks/use-view-scope';
import {
  generateFieldValuesFromFilters,
  getDefaultFieldWidth,
  getDefaultNameWidth,
  getDefaultViewFieldDisplay,
  getFieldFilterOperators,
  nameFieldFilterOperators,
} from '@colanode/ui/lib/databases';

// Each of the 5 view layouts is dynamic-imported so a database that only
// ever gets opened as a table doesn't also pay for the board/calendar/
// gallery/list renderers up front. Suspense (below) falls back to a shared
// shimmer skeleton the first time a given layout is opened in a session --
// after that the chunk is cached and switching views is instant.
const TableView = lazy(() =>
  import('@colanode/ui/components/databases/tables/table-view').then(
    (module) => ({ default: module.TableView })
  )
);
// Phones get a stacked card list for the `table` layout instead of the
// horizontally-scrolling grid (see view dispatch below).
const TableViewMobile = lazy(() =>
  import('@colanode/ui/components/databases/tables/table-view-mobile').then(
    (module) => ({ default: module.TableViewMobile })
  )
);
// The table drawn as a plain document table, when the view asks for it.
const TableViewPlain = lazy(() =>
  import('@colanode/ui/components/databases/tables/table-view-plain').then(
    (module) => ({ default: module.TableViewPlain })
  )
);
const BoardView = lazy(() =>
  import('@colanode/ui/components/databases/boards/board-view').then(
    (module) => ({ default: module.BoardView })
  )
);
const CalendarView = lazy(() =>
  import('@colanode/ui/components/databases/calendars/calendar-view').then(
    (module) => ({ default: module.CalendarView })
  )
);
const GalleryView = lazy(() =>
  import('@colanode/ui/components/databases/galleries/gallery-view').then(
    (module) => ({ default: module.GalleryView })
  )
);
const ListView = lazy(() =>
  import('@colanode/ui/components/databases/lists/list-view').then(
    (module) => ({ default: module.ListView })
  )
);
const TimelineView = lazy(() =>
  import('@colanode/ui/components/databases/timelines/timeline-view').then(
    (module) => ({ default: module.TimelineView })
  )
);
const ChartView = lazy(() =>
  import('@colanode/ui/components/databases/charts/chart-view').then(
    (module) => ({ default: module.ChartView })
  )
);

interface ViewProps {
  view: LocalDatabaseViewNode;
}

export const View = ({ view }: ViewProps) => {
  const workspace = useWorkspace();
  const database = useDatabase();
  // The filter an embed adds on top of the view ("Project is MARLIN" on a
  // project page). A record created from the embed must satisfy it too, or
  // it is created and vanishes from the very table it was added to.
  const { extraFilters: embedFilters } = useDatabaseViews();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { mutate: createFromTemplate } = useMutation();
  const scope = useViewScope(view.id);
  const effectiveFilters =
    scope.mode === 'personal'
      ? Object.values(scope.state.filters ?? {})
      : Object.values(view.filters ?? {});
  const effectiveSorts =
    scope.mode === 'personal'
      ? Object.values(scope.state.sorts ?? {})
      : Object.values(view.sorts ?? {});

  const fields: ViewField[] = database.fields
    .map((field) => {
      const viewField = view.fields?.[field.id];

      return {
        field,
        display: viewField?.display ?? getDefaultViewFieldDisplay(view.layout),
        index: viewField?.index ?? field.index,
        width: viewField?.width ?? getDefaultFieldWidth(field.type),
        wrap: viewField?.wrap ?? false,
      };
    })
    .filter((field) => field.display)
    .sort((a, b) => compareString(a.index, b.index));

  const [isSearchBarOpened, setIsSearchBarOpened] = useState(false);
  const [isSortsOpened, setIsSortsOpened] = useState(false);
  const [openedFieldFilters, setOpenedFieldFilters] = useState<string[]>([]);

  // The search belongs to the database being read: it carries over between
  // its views, and is dropped when this View is handed another database.
  const [search, setSearch] = useState({ databaseId: database.id, text: '' });
  const searchText = search.databaseId === database.id ? search.text : '';
  const debouncedSearchText = useDebouncedValue(searchText, 150);
  // Only typing is debounced: clearing the box restores the view at once.
  const searchMatchIds = useRecordSearch(
    searchText === '' ? '' : debouncedSearchText
  );

  return (
    <DatabaseViewContext.Provider
      value={{
        id: view.id,
        name: view.name,
        avatar: view.avatar,
        layout: view.layout,
        fields,
        filters: effectiveFilters,
        sorts: effectiveSorts,
        searchText,
        setSearchText: (text: string) =>
          setSearch({ databaseId: database.id, text }),
        searchMatchIds,
        scopeMode: scope.mode,
        setScopeMode: scope.setMode,
        clearPersonal: scope.clearPersonal,
        groupBy: view.groupBy,
        chart: view.chart,
        timeline: view.timeline,
        conditionalColors: view.conditionalColors ?? [],
        zebra: view.zebra ?? false,
        plain: view.plain ?? false,
        summaries: view.summaries ?? {},
        nameWidth: view.nameWidth ?? getDefaultNameWidth(),
        nameWrap: view.nameWrap ?? false,
        isSearchBarOpened: isSearchBarOpened || openedFieldFilters.length > 0,
        isSortsOpened,
        isFieldFilterOpened: (fieldId: string) =>
          openedFieldFilters.includes(fieldId),
        initFieldFilter: (fieldId: string) => {
          // A fresh filter must be born with a VALID operator for its field
          // type -- seeding a literal 'equals' left the row query unable to
          // interpret it, so the filter silently did nothing even after a value
          // was typed. The popover only shows operators[0] as a fallback but
          // never re-stored it.
          const filterField =
            fieldId === SpecialId.Name
              ? null
              : database.fields.find((f) => f.id === fieldId);
          const filterOperators =
            fieldId === SpecialId.Name
              ? nameFieldFilterOperators
              : filterField
                ? getFieldFilterOperators(filterField.type)
                : [];
          const defaultFilterOperator = (filterOperators[0]?.value ??
            'contains') as DatabaseViewFilterAttributes['operator'];
          if (scope.mode === 'personal') {
            const existing = scope.state.filters?.[fieldId];
            if (existing) {
              setOpenedFieldFilters((prev) =>
                prev.filter((id) => id !== fieldId)
              );
              return;
            }
            if (
              fieldId !== SpecialId.Name &&
              !database.fields.find((f) => f.id === fieldId)
            ) {
              return;
            }
            scope.setFilter(fieldId, {
              id: fieldId,
              fieldId,
              type: 'field',
              operator: defaultFilterOperator,
              value: '',
            });
            setOpenedFieldFilters((prev) => [...prev, fieldId]);
            return;
          }

          workspace.collections.nodes.update(view.id, (draft) => {
            if (draft.type !== 'database_view') return;

            const existingFilter = draft.filters?.[fieldId];
            if (existingFilter) {
              setOpenedFieldFilters((prev) =>
                prev.filter((id) => id !== fieldId)
              );
              return;
            }

            if (fieldId !== SpecialId.Name) {
              const field = database.fields.find((f) => f.id === fieldId);
              if (!field) {
                return;
              }
            }

            const filter: DatabaseViewFilterAttributes = {
              id: fieldId,
              fieldId,
              type: 'field',
              operator: defaultFilterOperator,
              value: '',
            };

            draft.filters = {
              ...draft.filters,
              [fieldId]: filter,
            };

            setOpenedFieldFilters((prev) => [...prev, fieldId]);
          });
        },
        hideColumnValue: (fieldId: string, optionId: string) => {
          const nextFilter = (
            existing: DatabaseViewFilterAttributes | undefined
          ): DatabaseViewFilterAttributes => {
            const current =
              existing &&
              existing.type === 'field' &&
              existing.operator === 'is_not_in' &&
              Array.isArray(existing.value)
                ? (existing.value as string[])
                : [];
            const value = current.includes(optionId)
              ? current
              : [...current, optionId];
            return {
              id: fieldId,
              fieldId,
              type: 'field',
              operator: 'is_not_in',
              value,
            };
          };

          if (scope.mode === 'personal') {
            scope.setFilter(fieldId, nextFilter(scope.state.filters?.[fieldId]));
          } else {
            workspace.collections.nodes.update(view.id, (draft) => {
              if (draft.type !== 'database_view') return;
              draft.filters = {
                ...draft.filters,
                [fieldId]: nextFilter(draft.filters?.[fieldId]),
              };
            });
          }

          // Reveal the filter bar so the just-added rule is visible + editable.
          setOpenedFieldFilters((prev) =>
            prev.includes(fieldId) ? prev : [...prev, fieldId]
          );
        },
        initFieldSort: async (fieldId: string, direction: SortDirection) => {
          if (scope.mode === 'personal') {
            const existing = scope.state.sorts?.[fieldId];
            if (existing && existing.direction === direction) {
              return;
            }
            if (
              fieldId !== SpecialId.Name &&
              !database.fields.find((f) => f.id === fieldId)
            ) {
              return;
            }
            scope.setSort(fieldId, { id: fieldId, fieldId, direction });
            return;
          }

          if (!database.canEdit || database.isLocked) {
            return;
          }

          const existingSort = view.sorts?.[fieldId];
          if (existingSort && existingSort.direction === direction) {
            return;
          }

          workspace.collections.nodes.update(view.id, (draft) => {
            if (draft.type !== 'database_view') return;

            const existingSort = draft.sorts?.[fieldId];
            if (existingSort && existingSort.direction === direction) {
              return;
            }

            if (fieldId !== SpecialId.Name) {
              const field = database.fields.find((f) => f.id === fieldId);
              if (!field) {
                return;
              }
            }

            const sort: DatabaseViewSortAttributes = {
              id: fieldId,
              fieldId,
              direction,
            };

            draft.sorts = {
              ...draft.sorts,
              [fieldId]: sort,
            };
          });
        },
        openSearchBar: () => {
          setIsSearchBarOpened(true);
        },
        closeSearchBar: () => {
          setIsSearchBarOpened(false);
        },
        openSorts: () => {
          setIsSortsOpened(true);
        },
        closeSorts: () => {
          setIsSortsOpened(false);
        },
        openFieldFilter: (fieldId: string) => {
          setOpenedFieldFilters((prev) => [...prev, fieldId]);
        },
        closeFieldFilter: (fieldId: string) => {
          setOpenedFieldFilters((prev) => prev.filter((id) => id !== fieldId));
        },
        createRecord: async (
          filters?: DatabaseViewFilterAttributes[],
          options?: { open?: boolean }
        ): Promise<string | null> => {
          // A table adds a row without opening it; everything else opens the
          // record it has just created.
          const shouldOpen = options?.open !== false;
          // Seed the new record from the SAME filters the user currently sees
          // (personal-scope filters included via effectiveFilters), and
          // de-duplicate by field so a caller-passed filter (e.g. a board
          // column value) wins and view filters are never double-applied.
          const extraFilters = filters ?? [];
          const merged = [
            ...effectiveFilters,
            ...(embedFilters ?? []),
            ...extraFilters,
          ];
          const seen = new Set<string>();
          const allFilters: DatabaseViewFilterAttributes[] = [];
          for (let i = merged.length - 1; i >= 0; i--) {
            const candidate = merged[i];
            if (!candidate) {
              continue;
            }
            if (candidate.type === 'field') {
              if (seen.has(candidate.fieldId)) {
                continue;
              }
              seen.add(candidate.fieldId);
            }
            allFilters.unshift(candidate);
          }
          const fields = generateFieldValuesFromFilters(
            database.fields,
            allFilters,
            workspace.userId
          );

          const openRecord = (recordId: string) => {
            navigate({
              from: '/workspace/$userId/$nodeId',
              to: 'modal/$modalNodeId',
              params: { modalNodeId: recordId },
            });
          };

          const insertBlank = () => {
            const recordId = generateId(IdType.Record);
            const record: LocalRecordNode = {
              id: recordId,
              type: 'record',
              parentId: database.id,
              rootId: database.rootId,
              databaseId: database.id,
              name: '',
              fields,
              createdAt: new Date().toISOString(),
              createdBy: workspace.userId,
              updatedAt: null,
              updatedBy: null,
              localRevision: '0',
              serverRevision: '0',
            };

            workspace.collections.nodes.insert(record);
            if (shouldOpen) {
              openRecord(record.id);
            }
            return record.id;
          };

          // When the database defines a default template, "New record" clones
          // that template (its field values + document) instead of inserting a
          // blank record. Falls back to a blank record if the template was
          // deleted or the clone fails, so record creation never dead-ends.
          if (database.defaultTemplateId) {
            const templateId = database.defaultTemplateId;
            return new Promise<string | null>((resolve) => {
              createFromTemplate({
                input: {
                  type: 'record.template.create',
                  userId: workspace.userId,
                  templateId,
                  fieldOverrides: fields,
                },
                onSuccess(output) {
                  if (shouldOpen) {
                    openRecord(output.id);
                  }
                  resolve(output.id);
                },
                onError() {
                  resolve(insertBlank());
                },
              });
            });
          }

          return insertBlank();
        },
      }}
    >
      <div className="w-full h-full group/database">
        <Suspense fallback={<ViewSkeleton />}>
          {match(view.layout)
            .with('table', () =>
              isMobile ? (
                <TableViewMobile />
              ) : view.plain ? (
                <TableViewPlain />
              ) : (
                <TableView />
              )
            )
            .with('board', () => <BoardView />)
            .with('calendar', () => <CalendarView />)
            .with('gallery', () => <GalleryView />)
            .with('list', () => <ListView />)
            .with('chart', () => <ChartView />)
            .with('timeline', () => <TimelineView />)
            .exhaustive()}
        </Suspense>
      </div>
    </DatabaseViewContext.Provider>
  );
};
