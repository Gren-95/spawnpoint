import { useState, type FormEvent } from 'react';
import { Archive } from 'lucide-react';
import { saveBackupRules, type BackupRules } from '../../api/settings';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { formatHour } from '../../utils/backupOptions';
import { SaveStatus, type SaveState } from './SaveStatus';
import { SettingsSection } from './SettingsSection';

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({ value: hour, label: formatHour(hour) }));
const SUGGESTED_HOURS = { from: 3, to: 6 };
const SUGGESTED_GB = 50;
const BYTES_PER_GB = 1024 ** 3;

export function BackupRulesSection({ initialRules, totalBytes }: { initialRules: BackupRules; totalBytes: number }) {
  const [{ quietHours, maxTotalGb }, setRules] = useState(initialRules);
  const [state, setState] = useState<SaveState>('idle');
  const isWindowEmpty = quietHours !== null && quietHours.from === quietHours.to;

  function change(part: Partial<BackupRules>) {
    setRules((current) => ({ ...current, ...part }));
    setState('idle');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setState('saving');
    try {
      await saveBackupRules({ quietHours, maxTotalGb });
      setState('saved');
    } catch {
      setState('failed');
    }
  }

  return (
    <SettingsSection
      title="Automatic backups" icon={Archive}
      description={`For all servers. Unchanged servers are skipped. Backups use ${(totalBytes / BYTES_PER_GB).toFixed(1)} GB now.`}
    >
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-sm text-gray-300">
            <Switch label="Only during quiet hours" checked={quietHours !== null} onChange={(isOn) => change({ quietHours: isOn ? SUGGESTED_HOURS : null })} />
            Only during quiet hours
          </div>
          {quietHours && (
            <>
              <div className="flex items-center gap-3 text-sm text-gray-300">
                <Select label="From" value={quietHours.from} options={HOUR_OPTIONS} onChange={(from) => change({ quietHours: { ...quietHours, from } })} />
                to
                <Select label="To" value={quietHours.to} options={HOUR_OPTIONS} onChange={(to) => change({ quietHours: { ...quietHours, to } })} />
              </div>
              {isWindowEmpty
                ? <p role="alert" className="text-xs text-red-400">Pick two different times.</p>
                : <p className="text-xs text-gray-400">Missed backups wait for the next night.</p>}
            </>
          )}
        </div>
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-sm text-gray-300">
            <Switch label="Limit the total size" checked={maxTotalGb !== null} onChange={(isOn) => change({ maxTotalGb: isOn ? SUGGESTED_GB : null })} />
            Limit the total size
          </div>
          {maxTotalGb !== null && (
            <>
              <div className="flex max-w-xs items-center gap-3 text-sm text-gray-300">
                <NumberInput label="size limit in GB" min={1} max={1_000_000} step={5} value={maxTotalGb} onChange={(gb) => change({ maxTotalGb: gb })} />
                GB
              </div>
              <p className="text-xs text-gray-400">
                Deletes the oldest automatic backups. Keeps your own backups and each server's newest one, so the total can go over.
              </p>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={state === 'saving' || isWindowEmpty} className="btn-primary">{state === 'saving' ? 'Saving…' : 'Save rules'}</button>
          <SaveStatus state={state} />
        </div>
      </form>
    </SettingsSection>
  );
}
