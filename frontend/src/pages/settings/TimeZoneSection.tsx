import { useState } from 'react';
import { Clock } from 'lucide-react';
import { saveTimeZone } from '../../api/settings';
import { Select } from '../../components/ui/Select';
import { formatTimeZone, getBrowserTimeZone, isSameTime } from '../../utils/wallClock';
import { SaveStatus, type SaveState } from './SaveStatus';
import { SettingsSection } from './SettingsSection';

const ZONE_OPTIONS = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])]
  .map((zone) => ({ value: zone, label: formatTimeZone(zone) }));

export function TimeZoneSection({ initialTimeZone }: { initialTimeZone: string }) {
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  const [state, setState] = useState<SaveState>('idle');
  const browserZone = getBrowserTimeZone();
  const timeThere = new Date().toLocaleTimeString([], { timeZone, hour: '2-digit', minute: '2-digit' });

  async function save(zone: string) {
    setState('saving');
    try {
      await saveTimeZone(zone);
      setTimeZone(zone);
      setState('saved');
    } catch {
      setState('failed');
    }
  }

  return (
    <SettingsSection title="Time zone" icon={Clock} description="Schedules, backup hours and backup names follow this clock.">
      <Select label="Time zone" value={timeZone} options={ZONE_OPTIONS} onChange={save} disabled={state === 'saving'} />
      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400">
        <span>It is {timeThere} there now.</span>
        {!isSameTime(timeZone, browserZone) && (
          <button type="button" onClick={() => save(browserZone)} disabled={state === 'saving'} className="btn-ghost text-xs">
            Use {formatTimeZone(browserZone)}
          </button>
        )}
        <SaveStatus state={state} />
      </div>
    </SettingsSection>
  );
}
