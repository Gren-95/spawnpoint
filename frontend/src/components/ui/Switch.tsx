interface SwitchProps {
  label: string; // Read out by screen readers.
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Switch({ label, checked, onChange, disabled }: SwitchProps) {
  return (
    <button
      type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-mc-green focus-visible:ring-offset-2 focus-visible:ring-offset-mc-dark disabled:opacity-50 ${checked ? 'bg-mc-green' : 'bg-gray-600'}`}
    >
      <span className={`h-3.5 w-3.5 rounded-full bg-white transition-transform ${checked ? 'translate-x-[1.125rem]' : 'translate-x-1'}`} />
    </button>
  );
}
