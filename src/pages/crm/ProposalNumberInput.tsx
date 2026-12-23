import { Input, type InputProps, type InputRef } from 'antd';
import { forwardRef } from 'react';
import { workflowLocale } from '../../i18n/workflow';

type Props = Omit<InputProps, 'value' | 'onChange'> & {
  value?: number | null;
  onChange?: (value: number | null) => void;
};

const digits = (text: string) => text.replace(/[.,\s]/g, '');

const ProposalNumberInput = forwardRef<InputRef, Props>(function ProposalNumberInput(
  { value, onChange, ...props }, ref,
) {
  const format = (n?: number | null) => n == null ? '' : n.toLocaleString(workflowLocale());
  return <Input {...props} ref={ref} inputMode="numeric" role="spinbutton"
    aria-valuenow={value ?? undefined} aria-valuemin={1} aria-valuemax={Number.MAX_SAFE_INTEGER}
    value={format(value)}
    onKeyDown={event => {
      props.onKeyDown?.(event);
      if (event.defaultPrevented) return;
      const input = event.currentTarget;
      if (input.disabled || input.readOnly) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const next = (value ?? 0) + (event.key === 'ArrowUp' ? 1 : -1);
        if (next >= 1 && Number.isSafeInteger(next)) onChange?.(next);
        return;
      }
      // Include the adjacent digit when deleting a grouping separator.
      const pos = input.selectionStart;
      if (pos == null || pos !== input.selectionEnd || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Backspace' && /[.,]/.test(input.value[pos - 1])) input.setSelectionRange(pos - 2, pos);
      if (event.key === 'Delete' && /[.,]/.test(input.value[pos])) input.setSelectionRange(pos, pos + 2);
    }}
    onChange={event => {
      // Ant Design supplies a cloned target. Read selection from the live input.
      const input = event.nativeEvent.target;
      if (!(input instanceof HTMLInputElement)) return;
      const raw = digits(input.value);
      if (!/^\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) return;
      const next = raw ? Number(raw) : null;
      const display = format(next);
      // Anchor the caret by the number of digits to its right as grouping changes.
      const right = digits(input.value.slice(input.selectionStart ?? input.value.length)).length;
      let pos = display.length;
      for (let left = right; left > 0 && pos > 0;) {
        if (/\d/.test(display[--pos])) left--;
      }
      onChange?.(next);
      queueMicrotask(() => {
        if (input.value === display && document.activeElement === input) input.setSelectionRange(pos, pos);
      });
    }}
  />;
});

export default ProposalNumberInput;
