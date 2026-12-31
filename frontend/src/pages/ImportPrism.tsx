import { useState } from 'react';
import type { NewServerDefaults } from '../api/settings';
import { useNavigate } from 'react-router-dom';
import { Upload, Package } from 'lucide-react';
import { FilePicker } from '../components/ui/FilePicker';
import { uploadPrismExport } from '../api/client';
import { api } from '../api/client';
import { useServersStore } from '../stores/serversStore';
import type { Server } from '../stores/serversStore';
import { JAVA_VERSIONS } from './forms/shared';
import { NumberInput } from '../components/ui/NumberInput';
import { Select } from '../components/ui/Select';

export default function ImportPrism({ defaults }: { defaults: NewServerDefaults }) {
  const navigate = useNavigate();
  const setServers = useServersStore((s) => s.setServers);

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
      const data = await uploadPrismExport(file, { name: name || undefined, port, memoryMb, javaVersion }) as { server: Server; importInfo: typeof result };
      setResult(data.importInfo);
      const servers = await api.get<Server[]>('/servers');
      setServers(servers);
      setTimeout(() => navigate(`/servers/${data.server.id}`), 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="p-6 max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <Package size={24} className="text-mc-green" />
        <h1 className="text-2xl font-bold">Import from Prism Launcher</h1>
      </div>

      <p className="text-mc-muted text-sm mb-6">
        In Prism, <strong className="text-gray-300">right-click → Export Instance</strong>, then upload the .zip here.
      </p>

      <form onSubmit={submit} className="space-y-5">
        {/* Drop zone */}
        <FilePicker prompt="Choose a Prism export .zip" hint="or drag and drop" accept=".zip" Icon={Upload} file={file} onChange={onFile} />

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
            <Select label="Java version" value={javaVersion} options={[{ value: '', label: 'Auto-detect from export' }, ...JAVA_VERSIONS]} onChange={version => setJavaVersion(version)} />
            <p className="text-xs text-mc-muted mt-1">Detected from instance.cfg</p>
          </div>
        </div>

        {result && (
          <div className="bg-mc-green/10 border border-mc-green/40 rounded-sm p-4 text-sm space-y-2">
            <div className="font-medium text-mc-green">Import successful! Redirecting…</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <span className="text-mc-muted">Type</span>
              <span className="text-white capitalize">{result.serverType}</span>
              <span className="text-mc-muted">MC Version</span>
              <span className="text-white">{result.mcVersion}</span>
              {result.loaderVersion && <>
                <span className="text-mc-muted">Loader</span>
                <span className="text-white">{result.loaderVersion}</span>
              </>}
              <span className="text-mc-muted">Java Version</span>
              <span className="text-white">Java {result.javaVersion}</span>
              <span className="text-mc-muted">Mods detected</span>
              <span className="text-white">{result.modsFound}</span>
            </div>
            {result.mods.length > 0 && (
              <details className="mt-2">
                <summary className="text-xs text-mc-muted cursor-pointer hover:text-gray-300 select-none">
                  Show mods ({result.mods.length})
                </summary>
                <div className="mt-2 max-h-48 overflow-y-auto bg-mc-dark rounded-sm p-2 space-y-0.5">
                  {result.mods.map((mod) => (
                    <div key={mod} className="text-xs font-mono text-gray-300 truncate">{mod}</div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="bg-red-900/30 border border-red-700 text-red-400 rounded-sm px-3 py-2 text-sm">{error}</div>
        )}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={() => navigate('/')} className="btn-ghost">Cancel</button>
          <button type="submit" className="btn-primary" disabled={!file || loading}>
            {loading ? 'Importing…' : 'Import Server'}
          </button>
        </div>
      </form>
    </div>
  );
}
