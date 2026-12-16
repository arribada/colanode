// ABOUTME: Loads the wiki database a board chart reads and reports its table to the
// ABOUTME: canvas. Renders nothing: one per database-fed chart on the board.
import { useEffect, useState } from 'react';

import { LocalDatabaseNode, LocalRecordNode } from '@colanode/client/types';
import {
  aggregateBoardChartRecords,
  BoardChartSource,
  boardChartSourceError,
} from '@colanode/core';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { useLiveQuery } from '@colanode/ui/hooks/use-live-query';
import { useMutation } from '@colanode/ui/hooks/use-mutation';
import type { BoardChartDbState } from '@colanode/ui/lib/board/formulas';

interface BoardChartDatabaseFeederProps {
  elementId: string;
  source: BoardChartSource;
  onState: (elementId: string, state: BoardChartDbState) => void;
}

export const BoardChartDatabaseFeeder = ({
  elementId,
  source,
  onState,
}: BoardChartDatabaseFeederProps) => {
  const workspace = useWorkspace();
  const databaseQuery = useLiveQuery({
    type: 'node.list',
    userId: workspace.userId,
    filters: [{ field: ['id'], operator: 'eq', value: source.databaseId }],
    sorts: [],
  });
  const recordsQuery = useLiveQuery({
    type: 'node.list',
    userId: workspace.userId,
    filters: [
      { field: ['type'], operator: 'eq', value: 'record' },
      { field: ['databaseId'], operator: 'eq', value: source.databaseId },
    ],
    sorts: [],
  });

  // A client still in its first sync may not hold this database or all of
  // its records yet; ask the server for them now (the database and up to 200
  // of its records), the same call a page makes when it is opened.
  const fetchNode = useMutation();
  const [fetching, setFetching] = useState(true);
  useEffect(() => {
    setFetching(true);
    fetchNode.mutate({
      input: {
        type: 'node.fetch',
        userId: workspace.userId,
        nodeId: source.databaseId,
      },
      onSuccess: () => setFetching(false),
      onError: () => setFetching(false),
    });
  }, [source.databaseId, workspace.userId]);

  const sourceKey = JSON.stringify(source);
  useEffect(() => {
    const database = (databaseQuery.data ?? []).find(
      (node): node is LocalDatabaseNode => node.type === 'database'
    );
    if (!database) {
      const waiting = fetching || databaseQuery.isLoading;
      onState(elementId, {
        loading: waiting,
        ...(waiting
          ? {}
          : { error: 'the database is not found, or not shared with you' }),
      });
      return;
    }
    const fields = database.fields;
    const error = boardChartSourceError(source, fields);
    if (error) {
      onState(elementId, {
        loading: false,
        error,
        databaseName: database.name,
        fields,
      });
      return;
    }
    const records = (recordsQuery.data ?? [])
      .filter((node): node is LocalRecordNode => node.type === 'record')
      .map((record) => ({
        name: record.name,
        fields: record.fields,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      }));
    onState(elementId, {
      loading: fetching || recordsQuery.isLoading,
      table: aggregateBoardChartRecords(source, fields, records),
      databaseName: database.name,
      fields,
    });
  }, [databaseQuery.data, recordsQuery.data, fetching, sourceKey]);

  return null;
};
