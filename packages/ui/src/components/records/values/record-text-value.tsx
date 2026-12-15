import { TextFieldAttributes, TextFieldValue } from '@colanode/core';
import { Input } from '@colanode/ui/components/ui/input';
import { WrapInput } from '@colanode/ui/components/ui/wrap-input';
import { useRecord } from '@colanode/ui/contexts/record';
import { useRecordField } from '@colanode/ui/hooks/use-record-field';

interface RecordTextValueProps {
  field: TextFieldAttributes;
  readOnly?: boolean;
  wrap?: boolean;
}

export const RecordTextValue = ({
  field,
  readOnly,
  wrap,
}: RecordTextValueProps) => {
  const record = useRecord();
  const { value, setValue, clearValue } = useRecordField<TextFieldValue>({
    field,
  });

  const update = (newValue: string) => {
    if (!record.canEdit || readOnly) return;

    if (newValue === value?.value) {
      return;
    }

    if (newValue === null || newValue === '') {
      clearValue();
    } else {
      setValue({
        type: 'text',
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
      className="flex h-full w-full cursor-pointer flex-row items-center gap-1 border-none p-0 text-sm shadow-none focus-visible:cursor-text"
    />
  );
};
