import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

interface DialogProps {
  label: string; // Read out by screen readers.
  onClose: () => void;
  className?: string;
  children: ReactNode; // Mark what to focus first with data-autofocus.
}

/** The browser keeps the focus inside and gives it back when this goes away. */
export function Dialog({ label, onClose, className = '', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);

  // Fields inside use Escape themselves, for example to stop renaming.
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    onClose();
  }

  return (
    <dialog
      ref={ref} aria-label={label} onKeyDown={onKeyDown}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className={`m-auto w-[calc(100%-2rem)] overscroll-contain rounded-lg border border-mc-border bg-mc-panel text-gray-100 shadow-2xl backdrop:bg-black/60 ${className}`}
    >
      {children}
    </dialog>
  );
}
