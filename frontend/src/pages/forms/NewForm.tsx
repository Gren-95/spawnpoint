import { useState } from 'react';
import type { NewServerDefaults } from '../../api/settings';
import { api } from '../../api/client';
import type { Server as ServerType } from '../../stores/serversStore';
import { JAVA_VERSIONS, SERVER_TYPES, TYPE_LABELS, TYPE_DESCRIPTIONS, POPULAR_VERSIONS, HORIZON_MC_VERSION, BEDROCK_LATEST, usesJava, BackButton } from './shared';
import { JvmFlagGuide } from './JvmFlagGuide';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import type { SelectOption } from '../../components/ui/filterOptions';

const TYPE_OPTIONS = SERVER_TYPES.map((type): SelectOption<string> => ({ value: type, label: TYPE_LABELS[type], hint: TYPE_DESCRIPTIONS[type] }));
const VERSION_OPTIONS = POPULAR_VERSIONS.map((version) => ({ value: version, label: version }));
const BEDROCK_VERSION_OPTIONS = [{ value: BEDROCK_LATEST, label: 'Latest', hint: 'Updates when the server starts, like the game does.' }];
const FIRST_JAVA_VERSION = '1.21.4';

export function NewForm({ defaults, onBack, onDone }: { defaults: NewServerDefaults; onBack: () => void; onDone: (id: string) => void }) {
  const [form, setForm] = useState({
    name: '', type: 'paper', mcVersion: FIRST_JAVA_VERSION,
    port: defaults.port, memoryMb: defaults.memoryMb,
    jvmFlags: defaults.jvmFlags,
    javaVersion: defaults.javaVersion,
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: string, v: unknown) => setForm(f => ({ ...f, [k]: v }));

  const isHorizon = form.type === 'horizon';
  const isBedrock = form.type === 'bedrock';
  const isJava = usesJava(form.type);

  function changeType(type: string) {
    if (type === 'horizon') setForm(f => ({ ...f, type, port: defaults.port, mcVersion: HORIZON_MC_VERSION }));
    else if (type === 'bedrock') setForm(f => ({ ...f, type, port: defaults.bedrockPort, mcVersion: BEDROCK_LATEST }));
    else if (isBedrock) setForm(f => ({ ...f, type, port: defaults.port, mcVersion: FIRST_JAVA_VERSION }));
    else set('type', type);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const server = await api.post<ServerType>('/servers', form);
      onDone(server.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create server');
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl p-4 md:p-6">
      <BackButton onClick={onBack} />
      <h1 className="text-2xl font-bold mb-6">New Server</h1>

      <form onSubmit={submit} className="space-y-5">
        <div>
          <label htmlFor="server-name" className="label">Server Name</label>
          <input id="server-name" className="input" value={form.name} onChange={e => set('name', e.target.value)} placeholder="My Survival Server" required />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <span className="label">Server Type</span>
            <Select label="Server type" value={form.type} options={TYPE_OPTIONS} onChange={changeType} />
          </div>
          <div>
            <span className="label">Minecraft Version</span>
            <Select
              label="Minecraft version" value={form.mcVersion} options={isBedrock ? BEDROCK_VERSION_OPTIONS : VERSION_OPTIONS} disabled={isHorizon}
              onChange={version => set('mcVersion', version)} toCustomValue={version => version}
            />
          </div>
        </div>

        <p className="text-xs text-gray-400">{TYPE_OPTIONS.find(({ value }) => value === form.type)?.hint}</p>

        {isHorizon && (
          <p className="text-xs text-gray-400">
            Run <code>docker exec -it spawnpoint bun src/scripts/setupHorizon.ts</code> once first.
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <span className="label">Port</span>
            <NumberInput label="port" min={1} max={65535} value={form.port} onChange={port => set('port', port)} />
          </div>
          <div>
            <span className="label">Memory (MB)</span>
            <NumberInput label="memory" min={512} step={512} value={form.memoryMb} onChange={memory => set('memoryMb', memory)} />
          </div>
          {isJava && <div>
            <span className="label">Java Version</span>
            <Select label="Java version" value={form.javaVersion} options={JAVA_VERSIONS} onChange={version => set('javaVersion', version)} />
          </div>}
        </div>

        {isJava && <div>
          <label htmlFor="jvm-flags" className="label">JVM Flags</label>
          <input id="jvm-flags" className="input" value={form.jvmFlags} onChange={e => set('jvmFlags', e.target.value)} />
          <JvmFlagGuide flags={form.jvmFlags} javaVersion={form.javaVersion} onChange={flags => set('jvmFlags', flags)} />
        </div>}

        {error && <div role="alert" className="bg-red-900/30 border border-red-700 text-red-400 rounded-sm px-3 py-2 text-sm">{error}</div>}

        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? 'Creating…' : 'Create Server'}
        </button>
      </form>
    </div>
  );
}
