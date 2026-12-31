import { useState, type FormEvent } from 'react';
import { Bell } from 'lucide-react';
import {
  removeDiscordWebhook, saveDiscordEvents, saveDiscordWebhook, testDiscordWebhook, type DiscordEvents,
} from '../../api/settings';
import { Switch } from '../../components/ui/Switch';
import { SettingsSection } from './SettingsSection';

const EVENTS: { key: keyof DiscordEvents; label: string }[] = [
  { key: 'crash', label: 'A server crashes' },
  { key: 'backupFailed', label: 'An automatic backup fails' },
  { key: 'install', label: 'A modpack install or update finishes or fails' },
  { key: 'diskSpace', label: 'The disk is 85% or 95% full' },
];

interface Result {
  message: string;
  hasFailed: boolean;
}

export function DiscordSection({ isInitiallyConnected, initialEvents }: { isInitiallyConnected: boolean; initialEvents: DiscordEvents }) {
  const [isConnected, setIsConnected] = useState(isInitiallyConnected);
  const [events, setEvents] = useState(initialEvents);
  const [webhook, setWebhook] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<Result>();

  async function run(action: () => Promise<unknown>, message: string, onDone?: () => void) {
    setIsBusy(true);
    setResult(undefined);
    try {
      await action();
      onDone?.();
      setResult({ message, hasFailed: false });
    } catch (err) {
      setResult({ message: (err as Error).message, hasFailed: true });
    } finally {
      setIsBusy(false);
    }
  }

  function connect(event: FormEvent) {
    event.preventDefault();
    run(() => saveDiscordWebhook(webhook.trim()), 'Connected. Send a test to check it.', () => { setIsConnected(true); setWebhook(''); });
  }

  function toggle(key: keyof DiscordEvents, isOn: boolean) {
    const changed = { ...events, [key]: isOn };
    run(() => saveDiscordEvents(changed), 'Saved', () => setEvents(changed));
  }

  return (
    <SettingsSection
      title="Discord notifications" icon={Bell}
      description="Get a message in a Discord channel. In Discord, open the channel's settings, then Integrations, then Webhooks, and copy the webhook URL. Anyone with that address can post to the channel, so it is not shown again here."
    >
      {isConnected ? (
        <>
          <ul className="space-y-3">
            {EVENTS.map(({ key, label }) => (
              <li key={key} className="flex items-center gap-3 text-sm text-gray-300">
                <Switch label={label} checked={events[key]} onChange={(isOn) => toggle(key, isOn)} disabled={isBusy} />
                {label}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={isBusy} onClick={() => run(testDiscordWebhook, 'Sent. Check the channel.')} className="btn-ghost">Send a test</button>
            <button type="button" disabled={isBusy} onClick={() => run(removeDiscordWebhook, 'Disconnected', () => setIsConnected(false))} className="btn-ghost">Disconnect</button>
          </div>
        </>
      ) : (
        <form onSubmit={connect} className="space-y-3">
          <div>
            <label htmlFor="discord-webhook" className="label">Webhook URL</label>
            <input
              id="discord-webhook" type="password" autoComplete="off" required className="input" value={webhook}
              onChange={(event) => setWebhook(event.target.value)} placeholder="https://discord.com/api/webhooks/…"
            />
          </div>
          <button type="submit" disabled={isBusy || !webhook.trim()} className="btn-primary">Connect</button>
        </form>
      )}
      <p role="status" className={`text-xs ${result?.hasFailed ? 'text-red-400' : 'text-mc-green'}`}>{result?.message}</p>
    </SettingsSection>
  );
}
