import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

export interface Selection {
  ids: Set<string>;
  toggle: (id: string) => void;
}

interface ServerButtonProps {
  id: string;
  name: string;
  className: string;
  selection: Selection | null; // Null opens the server on a click, otherwise a click selects it.
  onOpen: (id: string) => void;
  children: ReactNode;
}

export function ServerButton({ id, name, className, selection, onOpen, children }: ServerButtonProps) {
  if (!selection) return <button type="button" onClick={() => onOpen(id)} className={className}>{children}</button>;

  const isSelected = selection.ids.has(id);
  return (
    <button
      type="button" role="checkbox" aria-checked={isSelected} aria-label={name} onClick={() => selection.toggle(id)}
      className="flex w-full min-w-0 items-center gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-mc-green"
    >
      <span className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border ${isSelected ? 'border-mc-green bg-mc-green text-black' : 'border-gray-500'}`}>
        {isSelected && <Check size={14} strokeWidth={3} aria-hidden />}
      </span>
      <div className={`min-w-0 flex-1 ${className}`}>{children}</div>
    </button>
  );
}
