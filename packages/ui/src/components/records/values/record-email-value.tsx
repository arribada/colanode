import { EmailFieldAttributes, StringFieldValue } from '@colanode/core';
import { Input } from '@colanode/ui/components/ui/input';
import { WrapInput } from '@colanode/ui/components/ui/wrap-input';
import { useRecord } from '@colanode/ui/contexts/record';
import { useRecordField } from '@colanode/ui/hooks/use-record-field';

interface RecordEmailValueProps {
  field: EmailFieldAttributes;
  readOnly?: boolean;
  wrap?: boolean;
}

export const RecordEmailValue = ({
  field,
  readOnly,
  wrap,
}: RecordEmailValueProps) => {
  const record = useRecord();
  const { value, setValue, clearValue } = useRecordField<StringFieldValue>({
    field,
  });

  const update = (newValue: string) => {
    if (!record.canEdit) return;

    if (newValue === null || newValue === '') {
      clearValue();
    } else {
      setValue({
        type: 'string',
        value: newValue,
      });
    }
  };

  if (wrap) {
    return (
      <WrapInput
        aria-label={field.name}
        value={value?.value ?? ''}
        readOnly={!record.canEdit || readOnly}
        onValueChange={update}
      />
    );
  }

  return (
    <Input
      aria-label={field.name}
      value={value?.value ?? ''}
      readOnly={!record.canEdit || readOnly}
      onChange={(e) => update(e.target.value)}
      className="flex h-full w-full cursor-pointer flex-row items-center gap-1 border-none text-sm p-0 shadow-none focus-visible:cursor-text"
    />
  );
};
