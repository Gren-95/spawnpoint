import { WifiOff } from 'lucide-react';
import { useIsConnectionLost } from '../hooks/useServerSocket';

export function ConnectionBanner() {
  const isLost = useIsConnectionLost();
  return (
    <div role="status">
      {isLost && (
        <div className="flex items-start gap-3 border-b border-yellow-700/60 bg-yellow-900/20 px-4 py-3 text-sm text-yellow-200">
          <WifiOff size={16} className="mt-0.5 flex-shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">Connection to Spawnpoint lost.</span> Reconnecting. New output is not shown right now, but
            your server may still be running.
          </p>
        </div>
      )}
    </div>
  );
}
