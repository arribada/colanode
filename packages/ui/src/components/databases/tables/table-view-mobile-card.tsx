import { Fragment } from 'react';

import { RecordFieldValue } from '@colanode/ui/components/records/record-field-value';
import { Link } from '@colanode/ui/components/ui/link';
import { useDatabase } from '@colanode/ui/contexts/database';
import { useDatabaseView } from '@colanode/ui/contexts/database-view';
import { useRecord } from '@colanode/ui/contexts/record';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import {
  getRecordConditionalColorClass,
  isRecordFieldEmpty,
} from '@colanode/ui/lib/databases';
import { getRecordCardText } from '@colanode/ui/lib/record-card';
import { cn } from '@colanode/ui/lib/utils';

// The value components are the ones of the table cells and of the record
// form, where an input looks like an input: a tall box with its own
// background. On a card that box turned every text into a grey bar across the
// whole width. Here the same components are kept but shown as what they are in
// this place, a value to read.
const VALUE_AS_TEXT =
  '[&_input]:h-6 [&_input]:truncate [&_input]:rounded-none [&_input]:border-0 [&_input]:bg-transparent [&_input]:p-0 [&_input]:text-sm [&_input]:shadow-none dark:[&_input]:bg-transparent';

// One record as a card, for a `table` layout shown in a window too narrow for
// the grid. The name heads the card; under it each visible, non-empty field is
// one line, its label on the left and its value on the right, the way a
// property sheet reads. It used to be label above value with a rule between
// each, which spent two lines and a separator per field: eight fields filled
// most of a screen and a single record was all one could see.
//
// Tapping the card opens the record, same as a table row on desktop.
export const TableViewMobileCard = () => {
  const database = useDatabase();
  const workspace = useWorkspace();
  const view = useDatabaseView();
  const record = useRecord();
  const colorClass = getRecordConditionalColorClass(
    record,
    view.conditionalColors,
    database.fields,
    workspace.userId
  );

  const name = record.name;
  const hasName = name !== null && name !== '';
  const visibleFields = view.fields.filter(
    (viewField) => !isRecordFieldEmpty(viewField.field, record)
  );

  return (
    <Link
      from="/workspace/$userId/$nodeId"
      to="modal/$modalNodeId"
      params={{ modalNodeId: record.id }}
      key={record.id}
      data-testid={`table-mobile-card-${record.id}`}
      className={cn(
        'animate-fade-in flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-lg border border-border/60 bg-card px-3 py-2.5 shadow-sm transition-colors hover:border-border',
        colorClass
      )}
    >
      <p
        className={cn(
          'truncate text-sm font-semibold leading-5',
          !hasName && 'font-medium text-muted-foreground'
        )}
      >
        {hasName ? name : 'Unnamed'}
      </p>
      {visibleFields.length > 0 && (
        <dl className="grid grid-cols-[minmax(5.5rem,36%)_minmax(0,1fr)] items-start gap-x-3 gap-y-0.5">
          {visibleFields.map((viewField) => {
            const text = getRecordCardText(viewField.field, record);

            return (
              <Fragment key={viewField.field.id}>
                <dt
                  className="truncate text-xs leading-6 text-muted-foreground"
                  title={viewField.field.name}
                >
                  {viewField.field.name}
                </dt>
                <dd
                  data-testid={`table-mobile-value-${viewField.field.id}`}
                  className={cn(
                    'flex min-h-6 min-w-0 items-center overflow-hidden text-sm',
                    VALUE_AS_TEXT
                  )}
                >
                  {text !== null ? (
                    <span
                      className="line-clamp-2 min-w-0 break-words leading-5"
                      title={text}
                    >
                      {text}
                    </span>
                  ) : (
                    <RecordFieldValue field={viewField.field} readOnly={true} />
                  )}
                </dd>
              </Fragment>
            );
          })}
        </dl>
      )}
    </Link>
  );
};
