import type { ChangeEvent } from 'react';
import type { LucideIcon } from 'lucide-react';

const BYTES_PER_MB = 1024 * 1024;

interface FilePickerProps {
  prompt: string;
  hint?: string;
  accept: string;
  Icon: LucideIcon;
  file: File | null;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}

/** The invisible field covers the whole box, so clicking, dropping and the keyboard all work. */
export function FilePicker({ prompt, hint, accept, Icon, file, onChange }: FilePickerProps) {
  const subline = file ? `${(file.size / BYTES_PER_MB).toFixed(1)} MB` : hint;
  return (
    <div className={`field-group relative rounded-lg border-2 border-dashed p-8 text-center transition-colors ${file ? 'border-mc-green/60 bg-mc-green/5' : 'border-mc-field hover:border-gray-400'}`}>
      <input type="file" aria-label={prompt} accept={accept} onChange={onChange} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      <Icon size={32} className="mx-auto mb-2 text-mc-muted" aria-hidden />
      <div className={file ? 'font-medium text-mc-green wrap-anywhere' : 'text-gray-300'}>{file ? file.name : prompt}</div>
      {subline && <div className="mt-1 text-xs text-mc-muted">{subline}</div>}
    </div>
  );
}
