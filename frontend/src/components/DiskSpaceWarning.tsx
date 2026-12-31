import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { api } from '../api/client';

interface DiskSpace {
  freeBytes: number;
  usedPercent: number;
  level: 'ok' | 'low' | 'critical';
}

const REFRESH_MS = 60_000;
const BYTES_PER_GB = 1024 ** 3;

export function DiskSpaceWarning({ className = '' }: { className?: string }) {
  const [disk, setDisk] = useState<DiskSpace>();

  useEffect(() => {
    // A failed check keeps the last known state. The next one follows within a minute.
    const refresh = () => api.get<DiskSpace>('/disk-space').then(setDisk).catch(() => undefined);
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  if (!disk || disk.level === 'ok') return null;
  const isCritical = disk.level === 'critical';
  const colors = isCritical ? 'border-red-800/60 bg-red-900/20 text-red-300' : 'border-yellow-700/60 bg-yellow-900/20 text-yellow-200';

  return (
    <div role={isCritical ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${colors} ${className}`}>
      <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" aria-hidden />
      <p>
        <span className="font-semibold">{isCritical ? 'The disk is almost full.' : 'The disk is filling up.'}</span>{' '}
        {(disk.freeBytes / BYTES_PER_GB).toFixed(1)} GB is left ({Math.floor(disk.usedPercent)}% used).{' '}
        {isCritical ? 'Servers may soon fail to save their worlds. Free up space now' : 'Free up space'}, for example by deleting old backups.
      </p>
    </div>
  );
}
