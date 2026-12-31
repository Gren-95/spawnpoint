import { useState } from 'react';
import type { NewServerDefaults } from '../../api/settings';
import { Upload } from 'lucide-react';
import { FilePicker } from '../../components/ui/FilePicker';
import { uploadPrismExport } from '../../api/client';
import type { Server as ServerType } from '../../stores/serversStore';
import { JAVA_VERSIONS, BackButton } from './shared';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';

export function PrismForm({ defaults, onBack, onDone }: { defaults: NewServerDefaults; onBack: () => void; onDone: (id: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [port, setPort] = useState(defaults.port);
  const [memoryMb, setMemoryMb] = useState(defaults.memoryMb);
  const [javaVersion, setJavaVersion] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ mcVersion: string; serverType: string; loaderVersion?: string; javaVersion: string; mods: string[]; modsFound: number } | null>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    if (!name) setName(f.name.replace(/\.zip$/, ''));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError('');
    setLoading(true);
    try {
      const data = await uploadPrismExport(file, { name: name || undefined, port, memoryMb, javaVersion }) as { server: ServerType; importInfo: typeof result };
      setResult(data.importInfo);
      setTimeout(() => onDone(data.server.id), 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl p-4 md:p-6">
      <BackButton onClick={onBack} />
      <h1 className="text-2xl font-bold mb-2">Import from Prism Launcher</h1>
      <p className="text-mc-muted text-sm mb-6">
        In Prism, <strong className="text-gray-300">right-click → Export Instance</strong>, then upload the .zip here.
      </p>

      <form onSubmit={submit} className="space-y-5">
        <FilePicker prompt="Choose a Prism export .zip" accept=".zip" Icon={Upload} file={file} onChange={onFile} />

        <div>
          <label htmlFor="server-name" className="label">Server Name (optional)</label>
          <input id="server-name" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Auto-detected from export" />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <span className="label">Port</span>
            <NumberInput label="port" min={1} max={65535} value={port} onChange={port => setPort(port)} />
          </div>
          <div>
            <span className="label">Memory (MB)</span>
            <NumberInput label="memory" min={512} step={512} value={memoryMb} onChange={memory => setMemoryMb(memory)} />
          </div>
          <div>
            <span className="label">Java Version</span>
            <Select label="Java version" value={javaVersion} options={[{ value: '', label: 'Auto-detect' }, ...JAVA_VERSIONS]} onChange={version => setJavaVersion(version)} />
          </div>
        </div>

        {result && (
          <div className="bg-mc-green/10 border border-mc-green/40 rounded-sm p-4 text-sm space-y-1">
            <div className="font-medium text-mc-green">Import successful! Redirecting…</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mt-2">
              <span className="text-mc-muted">Type</span><span className="text-white capitalize">{result.serverType}</span>
              <span className="text-mc-muted">MC Version</span><span className="text-white">{result.mcVersion}</span>
              {result.loaderVersion && <><span className="text-mc-muted">Loader</span><span className="text-white">{result.loaderVersion}</span></>}
              <span className="text-mc-muted">Java</span><span className="text-white">Java {result.javaVersion}</span>
              <span className="text-mc-muted">Mods</span><span className="text-white">{result.modsFound}</span>
            </div>
          </div>
        )}

        {error && <div role="alert" className="bg-red-900/30 border border-red-700 text-red-400 rounded-sm px-3 py-2 text-sm">{error}</div>}

        <button type="submit" className="btn-primary w-full" disabled={!file || loading}>
          {loading ? 'Importing…' : 'Import Server'}
        </button>
      </form>
    </div>
  );
}
