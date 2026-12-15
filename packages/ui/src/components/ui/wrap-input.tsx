import { useEffect, useLayoutEffect, useRef } from 'react';

import { cn } from '@colanode/ui/lib/utils';

interface WrapInputProps {
  value: string;
  onValueChange: (value: string) => void;
  readOnly?: boolean;
  'aria-label'?: string;
  className?: string;
}

/**
 * A one-line text value that wraps onto as many lines as it needs, for a
 * table column set to "Wrap text". It edits like the single-line input it
 * replaces: Enter leaves the cell and a pasted line break becomes a space,
 * so the stored value is the same either way.
 *
 * Sized from scrollHeight rather than `field-sizing: content`, which Firefox
 * does not support.
 */
export const WrapInput = ({
  value,
  onValueChange,
  readOnly,
  className,
  ...rest
}: WrapInputProps) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  const fit = () => {
    const el = ref.current;
    if (!el) {
      return;
    }
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  };

  useLayoutEffect(fit, [value]);

  // A wider or narrower column changes how many lines the text takes.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        fit();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      readOnly={readOnly}
      aria-label={rest['aria-label']}
      onChange={(e) => onValueChange(e.target.value.replace(/\r?\n/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className={cn(
        'block w-full cursor-pointer resize-none overflow-hidden border-none bg-transparent p-0 text-sm leading-6 outline-none break-words focus-visible:cursor-text',
        className
      )}
    />
  );
};
