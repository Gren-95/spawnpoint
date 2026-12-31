import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, Archive, ChevronRight, Package, Search, Lock } from 'lucide-react';
import { api } from '../api/client';
import { useServersStore } from '../stores/serversStore';
import type { Server as ServerType } from '../stores/serversStore';
import WithServerDefaults from '../components/WithServerDefaults';
import { WorldStrip } from '../components/WorldStrip';
import { SourceCard } from './create/SourceCard';
import { NewForm } from './forms/NewForm';
import { PrismForm } from './forms/PrismForm';
import { MrpackForm } from './forms/MrpackForm';
import { ModrinthPackForm } from './forms/ModrinthPackForm';
import { CurseForgePackForm } from './forms/CurseForgePackForm';
import { BackupForm } from './forms/BackupForm';

type Mode = 'pick' | 'new' | 'prism' | 'mrpack' | 'modrinth-pack' | 'cf-pack' | 'backup';

const FORMS = {
  new: NewForm,
  prism: PrismForm,
  mrpack: MrpackForm,
  'modrinth-pack': ModrinthPackForm,
  'cf-pack': CurseForgePackForm,
  backup: BackupForm,
} satisfies Record<Exclude<Mode, 'pick'>, unknown>;

export default function CreateServer() {
  const navigate = useNavigate();
  const setServers = useServersStore((s) => s.setServers);
  const [mode, setMode] = useState<Mode>('pick');
  const [cfEnabled, setCfEnabled] = useState(false);

  useEffect(() => {
    api.get<{ enabled: boolean }>('/curseforge/status')
      .then((d) => setCfEnabled(d.enabled))
      .catch(() => {});
  }, []);

  async function refresh() {
    const servers = await api.get<ServerType[]>('/servers');
    setServers(servers);
  }

  if (mode !== 'pick') {
    const Form = FORMS[mode];
    return (
      <WithServerDefaults>
        {(defaults) => (
          <Form defaults={defaults} onBack={() => setMode('pick')} onDone={async (id) => { await refresh(); navigate(`/servers/${id}`); }} />
        )}
      </WithServerDefaults>
    );
  }

  return (
    <div className="max-w-2xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-4 md:mb-8">
        <h1 className="text-2xl font-semibold md:text-3xl">Add Server</h1>
        <p className="text-mc-muted text-sm mt-1">Create one, pick a modpack or import.</p>
      </div>

      <button onClick={() => setMode('new')} className="card group mb-8 w-full overflow-hidden text-left transition-colors duration-200 hover:border-mc-field">
        <WorldStrip serverId="hello" status="running" className="h-24 md:h-32" />
        <span className="flex items-center gap-4 p-4 md:p-5">
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold text-gray-100">New server</span>
            <span className="mt-0.5 block text-sm text-mc-muted">Choose the type, version and memory.</span>
          </span>
          <ChevronRight size={18} aria-hidden className="shrink-0 text-mc-muted" />
        </span>
      </button>

      {/* Browse & Install */}
      <div className="mb-5">
        <h2 className="mb-3 text-base font-semibold text-gray-100">Browse modpacks</h2>
        <div className="grid gap-2 md:grid-cols-2 md:gap-3">
          <SourceCard title="Modrinth" description="Fabric, Forge, NeoForge and Quilt packs." Icon={Search} tone="emerald" onClick={() => setMode('modrinth-pack')} />
          <SourceCard
            title="CurseForge" tone="orange" Icon={cfEnabled ? Search : Lock} isLocked={!cfEnabled} onClick={() => setMode('cf-pack')}
            description={cfEnabled ? 'ATM, FTB, RLCraft and more.' : 'Needs an API key. Add it in Settings.'}
          />
        </div>
      </div>

      {/* Import */}
      <div className="mb-6">
        <h2 className="mb-3 text-base font-semibold text-gray-100">Import</h2>
        <div className="grid gap-2 md:grid-cols-2 md:gap-3">
          <SourceCard title="Prism Launcher" description="Upload a Prism export (.zip)." Icon={Upload} tone="blue" onClick={() => setMode('prism')} />
          <SourceCard title=".mrpack file" description="Upload a modpack file." Icon={Package} tone="blue" onClick={() => setMode('mrpack')} />
          <div className="md:col-span-2">
            <SourceCard title="Restore from backup" description="Upload a full backup (.tar.gz)." Icon={Archive} tone="slate" isWide onClick={() => setMode('backup')} />
          </div>
        </div>
      </div>

      <button onClick={() => navigate('/')} className="btn-ghost text-xs">Cancel</button>
    </div>
  );
}
