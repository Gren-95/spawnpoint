import { useState, type FormEvent } from 'react';
import { Server } from 'lucide-react';
import { saveServerDefaults, type ServerDefaults } from '../../api/settings';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { INTERVAL_OPTIONS, RETAIN_OPTIONS } from '../../utils/backupOptions';
import { JvmFlagGuide } from '../forms/JvmFlagGuide';
import { JAVA_VERSIONS } from '../forms/shared';
import { SaveStatus, type SaveState } from './SaveStatus';
import { SettingsSection } from './SettingsSection';

export function ServerDefaultsSection({ initialDefaults }: { initialDefaults: ServerDefaults }) {
  const [defaults, setDefaults] = useState(initialDefaults);
  const [state, setState] = useState<SaveState>('idle');

  function change(part: Partial<ServerDefaults>) {
    setDefaults((current) => ({ ...current, ...part }));
    setState('idle');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setState('saving');
    try {
      await saveServerDefaults(defaults);
      setState('saved');
    } catch {
      setState('failed');
    }
  }

  return (
    <SettingsSection
      title="New servers" icon={Server}
      description="What new servers start with. You can change it for each one, and servers you already have stay as they are. Modpacks from Modrinth and CurseForge still suggest their own memory and Java version."
    >
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">Memory (MB)</span>
            <NumberInput label="memory" min={512} step={512} value={defaults.memoryMb} onChange={(memoryMb) => change({ memoryMb })} />
          </div>
          <div>
            <span className="label">Java version</span>
            <Select label="Java version" value={defaults.javaVersion} options={JAVA_VERSIONS} onChange={(javaVersion) => change({ javaVersion })} />
          </div>
        </div>
        <div>
          <label htmlFor="default-jvm-flags" className="label">JVM flags</label>
          <input
            id="default-jvm-flags" className="input text-xs" maxLength={2000} value={defaults.jvmFlags}
            onChange={(event) => change({ jvmFlags: event.target.value })}
          />
          <p className="mt-1 text-xs leading-relaxed text-gray-400">
            Imports and modpacks on another Java version get the standard flags, because these could stop them from starting.
          </p>
          <JvmFlagGuide flags={defaults.jvmFlags} javaVersion={defaults.javaVersion} onChange={(jvmFlags) => change({ jvmFlags })} />
        </div>
        <div className="flex items-center gap-3 text-sm text-gray-300">
          <Switch label="Pause when empty" checked={defaults.pauseWhenEmpty} onChange={(pauseWhenEmpty) => change({ pauseWhenEmpty })} />
          Pause after 5 minutes without players
        </div>
        <div className="flex items-center gap-3 text-sm text-gray-300">
          <Switch label="Restart after a crash" checked={defaults.restartOnCrash} onChange={(restartOnCrash) => change({ restartOnCrash })} />
          Restart after a crash, up to 3 crashes in a row
        </div>
        <div className="flex items-center gap-3 text-sm text-gray-300">
          <Switch label="Back up automatically" checked={defaults.backupEnabled} onChange={(backupEnabled) => change({ backupEnabled })} />
          Back up automatically
        </div>
        {defaults.backupEnabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="label">How often</span>
              <Select label="How often" value={defaults.backupIntervalHours} options={INTERVAL_OPTIONS} onChange={(backupIntervalHours) => change({ backupIntervalHours })} />
            </div>
            <div>
              <span className="label">Keep last</span>
              <Select label="Keep last" value={defaults.backupRetainCount} options={RETAIN_OPTIONS} onChange={(backupRetainCount) => change({ backupRetainCount })} />
            </div>
          </div>
        )}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={state === 'saving'} className="btn-primary">{state === 'saving' ? 'Saving…' : 'Save defaults'}</button>
          <SaveStatus state={state} />
        </div>
      </form>
    </SettingsSection>
  );
}
