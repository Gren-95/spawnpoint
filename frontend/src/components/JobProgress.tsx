import { Loader2 } from 'lucide-react';
import type { JobRecord } from '../stores/jobStore';

export function JobProgress({ job }: { job: JobRecord }) {
  return (
    <div className="space-y-2 rounded-lg border border-mc-green/30 bg-mc-green/10 px-4 py-3 text-sm text-gray-200">
      <div className="flex items-center gap-3">
        <Loader2 size={16} className="flex-shrink-0 animate-spin text-mc-green" aria-hidden />
        <span className="flex-1">{job.label}: {job.step}</span>
        <span className="font-mono text-xs">{job.progress}%</span>
      </div>
      <div
        role="progressbar" aria-label={job.label} aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-mc-dark"
      >
        <div className="h-full rounded-full bg-mc-green transition-all duration-500" style={{ width: `${job.progress}%` }} />
      </div>
      {job.type === 'restore' && <p className="text-xs text-gray-400">The server cannot start until this is done.</p>}
    </div>
  );
}
