import { useState } from 'react';
import { Bot, Check, Copy } from 'lucide-react';
import { createMcpKey, removeMcpKey } from '../../api/settings';
import { SettingsSection } from './SettingsSection';

const HIDDEN_KEY = 'YOUR_KEY';

function CopyField({ label, value }: { label: string; value: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  // Browsers only allow this on https and localhost.
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setIsCopied(true);
    } catch {
      setHasFailed(true);
    }
  }

  return (
    <div>
      <div className="label">{label}</div>
      <div className="flex items-start gap-2">
        <code className="min-w-0 flex-1 rounded-sm bg-mc-dark px-3 py-2 font-mono text-xs text-gray-200 select-all wrap-anywhere">{value}</code>
        <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="btn-ghost shrink-0 p-2">
          {isCopied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
      <p role="status" className="text-xs text-gray-400">{hasFailed && "Couldn't copy. Select the text instead."}</p>
    </div>
  );
}

export function McpSection({ hasInitialKey }: { hasInitialKey: boolean }) {
  const [hasKey, setHasKey] = useState(hasInitialKey);
  const [key, setKey] = useState<string>(); // Only right after making it.
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const address = `${window.location.origin}/mcp`;

  async function run(action: () => Promise<void>) {
    setIsBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  const makeKey = () => run(async () => {
    const made = await createMcpKey();
    setKey(made.key);
    setHasKey(true);
  });

  const turnOff = () => run(async () => {
    await removeMcpKey();
    setKey(undefined);
    setHasKey(false);
  });

  return (
    <SettingsSection
      title="AI assistants (MCP)" icon={Bot}
      description="Lets an assistant like Claude watch your servers, start and stop them, make backups and run console commands. Anyone with the key can too."
    >
      {hasKey && (
        <>
          <CopyField label="Address" value={address} />
          {key && <CopyField key={key} label="Key (shown only now)" value={key} />}
          <CopyField key={`command ${key}`} label="Add to Claude Code" value={`claude mcp add --transport http spawnpoint ${address} --header "Authorization: Bearer ${key ?? HIDDEN_KEY}"`} />
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={isBusy} onClick={makeKey} className={hasKey ? 'btn-ghost' : 'btn-primary'}>{hasKey ? 'Replace key' : 'Turn on'}</button>
        {hasKey && <button type="button" disabled={isBusy} onClick={turnOff} className="btn-ghost">Turn off</button>}
        {hasKey && !key && <span className="text-xs text-gray-400">Replacing it disconnects assistants that use the old one.</span>}
      </div>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </SettingsSection>
  );
}
