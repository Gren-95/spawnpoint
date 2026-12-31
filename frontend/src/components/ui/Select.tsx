import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { filterOptions, type SelectOption } from './filterOptions';
import { useAnchoredPosition } from './useAnchoredPosition';

interface SelectProps<T extends string | number> {
  label: string; // Read out by screen readers.
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  /** Lets the reader use text that is not in the list. */
  toCustomValue?: (query: string) => T;
  className?: string;
  disabled?: boolean;
}

export function Select<T extends string | number>({
  label, value, options, onChange, toCustomValue, className = 'input', disabled,
}: SelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listId = useId();
  const position = useAnchoredPosition(trigger, isOpen);

  const selected = options.find((option) => option.value === value);
  const found = filterOptions(options, query);
  const custom = query.trim();
  if (toCustomValue && custom && !options.some((option) => option.label === custom)) {
    found.push({ value: toCustomValue(custom), label: `Use "${custom}"` });
  }

  useEffect(() => {
    if (!isOpen) return;
    function closeOutside({ target }: PointerEvent) {
      if (!panel.current?.contains(target as Node) && !trigger.current?.contains(target as Node)) setIsOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) panel.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, active, query, position.width, position.maxHeight]); // Resizing the panel moves the options.

  function open(initialQuery = '') {
    setQuery(initialQuery);
    setActive(initialQuery ? 0 : Math.max(0, options.findIndex((option) => option.value === value)));
    setIsOpen(true);
  }

  function close() {
    setIsOpen(false);
    trigger.current?.focus();
  }

  function choose(option: SelectOption<T> | undefined) {
    if (!option) return;
    if (option.value !== value) onChange(option.value);
    close();
  }

  function onTriggerKey(event: React.KeyboardEvent) {
    const isLetter = event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!isLetter && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open(isLetter ? event.key : '');
  }

  function onSearchKey(event: React.KeyboardEvent) {
    const last = found.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: active >= last ? 0 : active + 1,
      ArrowUp: active <= 0 ? last : active - 1,
      PageDown: Math.min(last, active + 8),
      PageUp: Math.max(0, active - 8),
    };
    if (event.key in moves) setActive(moves[event.key]);
    else if (event.key === 'Enter') choose(found[active]);
    else if (event.key === 'Escape' || event.key === 'Tab') close();
    else return;
    event.stopPropagation();
    if (event.key !== 'Tab') event.preventDefault();
  }

  return (
    <>
      <button
        ref={trigger} type="button" disabled={disabled}
        aria-label={`${label}: ${selected?.label ?? value}`} aria-haspopup="listbox" aria-expanded={isOpen}
        onClick={() => (isOpen ? close() : open())} onKeyDown={onTriggerKey}
        className={`${className} flex items-center justify-between gap-2 text-left focus-visible:ring-1 focus-visible:ring-mc-green disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <ChevronDown size={14} className={`flex-shrink-0 text-mc-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && createPortal(
        <div ref={panel} style={position} className="fixed z-[100] flex flex-col overflow-hidden rounded border border-mc-border bg-mc-panel font-mono shadow-xl shadow-black/50">
          <div className="flex flex-shrink-0 items-center gap-2 border-b border-mc-border px-3">
            <Search size={13} className="flex-shrink-0 text-mc-muted" />
            <input
              autoFocus value={query} placeholder={toCustomValue ? 'Search or type your own' : 'Search'}
              onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onSearchKey}
              role="combobox" aria-label={`Search ${label}`} aria-expanded aria-controls={listId} aria-autocomplete="list"
              aria-activedescendant={found[active] ? `${listId}-${active}` : undefined}
              className="w-full min-w-0 bg-transparent py-2 text-sm text-gray-100 outline-none placeholder:text-mc-muted"
            />
          </div>
          <ul id={listId} role="listbox" aria-label={label} className="overflow-y-auto py-1">
            {found.map((option, index) => (
              <li
                key={option.value} id={`${listId}-${index}`} role="option" aria-selected={option.value === value}
                data-active={index === active || undefined}
                onClick={() => choose(option)} onPointerMove={() => setActive(index)}
                className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm max-md:py-3 ${index === active ? 'bg-mc-green/15 text-white' : 'text-gray-300'}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-words">{option.label}</span>
                  {option.hint && <span className="block text-xs text-gray-400">{option.hint}</span>}
                </span>
                {option.value === value && <Check size={14} className="flex-shrink-0 text-mc-green" />}
              </li>
            ))}
          </ul>
          {found.length === 0 && <p role="status" className="px-3 pb-3 pt-1 text-sm text-mc-muted">Nothing matches "{custom}"</p>}
        </div>,
        document.body,
      )}
    </>
  );
}
