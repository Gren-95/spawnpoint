import { AlertCircle, CheckCircle2 } from 'lucide-react';

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

export function SaveStatus({ state }: { state: SaveState }) {
  return (
    <span role="status" className="text-xs">
      {state === 'saved' && <span className="flex items-center gap-1 text-mc-green"><CheckCircle2 size={12} /> Saved</span>}
      {state === 'failed' && <span className="flex items-center gap-1 text-red-400"><AlertCircle size={12} /> Could not save. Please try again.</span>}
    </span>
  );
}
