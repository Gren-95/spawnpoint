import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { clampNumber, stepNumber, type NumberLimits } from './stepNumber';

interface NumberInputProps extends NumberLimits {
  label: string; // Read out by screen readers.
  value: number;
  onChange: (value: number) => void;
}

const STEP_BUTTON = 'flex w-8 shrink-0 items-center justify-center text-mc-muted transition-colors hover:bg-mc-panel hover:text-white disabled:opacity-30 disabled:hover:bg-transparent';

export function NumberInput({ label, value, onChange, ...limits }: NumberInputProps) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const isInRange = (number: number) => clampNumber(number, limits) === number;

  function type(input: string) {
    const digits = input.replace(/\D/g, '');
    setText(digits);
    if (digits && isInRange(Number(digits))) onChange(Number(digits));
  }

  // An empty or out of range entry settles on a usable number once the reader moves on.
  function settle() {
    const settled = text ? clampNumber(Number(text), limits) : value;
    setText(String(settled));
    if (settled !== value) onChange(settled);
  }

  function step(direction: 1 | -1) {
    onChange(stepNumber(text ? Number(text) : value, direction, limits));
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Enter') settle();
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    step(event.key === 'ArrowUp' ? 1 : -1);
  }

  return (
    <div className="flex w-full overflow-hidden rounded-sm border border-mc-border bg-mc-dark transition-colors focus-within:border-mc-green">
      <button type="button" tabIndex={-1} aria-label={`Lower ${label}`} disabled={value <= limits.min} onClick={() => step(-1)} className={STEP_BUTTON}>
        <Minus size={13} />
      </button>
      <input
        role="spinbutton" aria-label={label} aria-valuenow={value} aria-valuemin={limits.min} aria-valuemax={limits.max}
        inputMode="numeric" value={text}
        onChange={(event) => type(event.target.value)} onBlur={settle} onKeyDown={onKeyDown}
        className="w-full min-w-0 bg-transparent py-1.5 text-center text-sm text-gray-100 outline-hidden"
      />
      <button type="button" tabIndex={-1} aria-label={`Raise ${label}`} disabled={limits.max !== undefined && value >= limits.max} onClick={() => step(1)} className={STEP_BUTTON}>
        <Plus size={13} />
      </button>
    </div>
  );
}
