import { ExternalLink } from 'lucide-react';

import {
  isValidUrl,
  StringFieldValue,
  UrlFieldAttributes,
} from '@colanode/core';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@colanode/ui/components/ui/hover-card';
import { Input } from '@colanode/ui/components/ui/input';
import { WrapInput } from '@colanode/ui/components/ui/wrap-input';
import { useRecord } from '@colanode/ui/contexts/record';
import { useRecordField } from '@colanode/ui/hooks/use-record-field';
import { cn } from '@colanode/ui/lib/utils';

interface RecordUrlValueProps {
  field: UrlFieldAttributes;
  readOnly?: boolean;
  wrap?: boolean;
}

export const RecordUrlValue = ({
  field,
  readOnly,
  wrap,
}: RecordUrlValueProps) => {
  const record = useRecord();
  const { value, setValue, clearValue } = useRecordField<StringFieldValue>({
    field,
  });
  const url = value?.value ?? '';
  const canOpen = url && isValidUrl(url);

  const update = (newValue: string) => {
    if (!record.canEdit || readOnly) return;

    if (newValue === url) {
      return;
    }

    if (newValue === null || newValue === '') {
      clearValue();
    } else {
      setValue({
        type: 'string',
        value: newValue,
      });
    }
  };

  return (
    <HoverCard openDelay={300}>
      <HoverCardTrigger>
        {wrap ? (
          <WrapInput
            aria-label={field.name}
            value={url}
            readOnly={!record.canEdit || readOnly}
            onValueChange={update}
          />
        ) : (
          <Input
            aria-label={field.name}
            value={url}
            readOnly={!record.canEdit || readOnly}
            onChange={(e) => update(e.target.value)}
            className="flex h-full w-full cursor-pointer flex-row items-center gap-1 border-none p-0 text-sm shadow-none focus-visible:cursor-text"
          />
        )}
      </HoverCardTrigger>
      <HoverCardContent
        className={cn(
          'flex w-full min-w-0 max-w-lg flex-row items-center justify-between gap-2 overflow-hidden md:min-w-80',
          !canOpen && 'hidden'
        )}
      >
        <button
          type="button"
          className="text-blue-500 underline cursor-pointer hover:text-blue-600 text-ellipsis w-full overflow-hidden whitespace-nowrap text-left"
          onClick={() => {
            if (!canOpen) return;

            window.colanode.openExternalUrl(url);
          }}
        >
          {url}
        </button>
        <ExternalLink className="size-4 min-h-4 min-w-4 text-muted-foreground" />
      </HoverCardContent>
    </HoverCard>
  );
};
