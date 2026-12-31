import { useEffect, useState, type ReactNode } from 'react';
import { fetchNewServerDefaults, type NewServerDefaults } from '../api/settings';

/** Waits for the defaults, so a form never starts with values it then has to change. */
export default function WithServerDefaults({ children }: { children: (defaults: NewServerDefaults) => ReactNode }) {
  const [defaults, setDefaults] = useState<NewServerDefaults>();
  const [hasFailed, setHasFailed] = useState(false);

  function load() {
    setHasFailed(false);
    fetchNewServerDefaults().then(setDefaults).catch(() => setHasFailed(true));
  }
  useEffect(load, []);

  if (defaults) return <>{children(defaults)}</>;
  if (!hasFailed) return <p role="status" className="p-6 text-sm text-gray-400">Loading…</p>;
  return (
    <div role="alert" className="flex items-center gap-3 p-6 text-sm text-red-400">
      Could not load the settings for new servers.
      <button type="button" onClick={load} className="btn-ghost">Try again</button>
    </div>
  );
}
