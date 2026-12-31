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
      className="group flex flex-shrink-0 items-center justify-center focus:outline-none disabled:opacity-50"
    >
      <span className={`inline-flex h-5 w-9 items-center rounded-full transition-colors group-focus-visible:ring-2 group-focus-visible:ring-mc-green group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-mc-dark ${checked ? 'bg-mc-green' : 'bg-gray-600'}`}>
        <span className={`h-3.5 w-3.5 rounded-full bg-white transition-transform ${checked ? 'translate-x-[1.125rem]' : 'translate-x-1'}`} />
      </span>
    </button>
  );
}
