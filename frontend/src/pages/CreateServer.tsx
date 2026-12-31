import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Server, Upload, Archive, ChevronRight, Package, Search, Lock } from 'lucide-react';
import { api } from '../api/client';
import { useServersStore } from '../stores/serversStore';
import type { Server as ServerType } from '../stores/serversStore';
import WithServerDefaults from '../components/WithServerDefaults';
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
        <div className="mb-1 hidden text-xs font-mono uppercase tracking-widest text-mc-muted md:block">spawnpoint</div>
        <h1 className="text-2xl font-bold md:text-3xl tracking-tight">Add Server</h1>
        <p className="text-mc-muted text-sm mt-1 font-mono">Configure your next world.</p>
      </div>

      {/* Hero: New Server */}
      <button
        onClick={() => setMode('new')}
        className="w-full card p-4 md:p-5 text-left group relative overflow-hidden mb-6 hover:border-mc-green/50 transition-all duration-200"
        style={{ background: 'linear-gradient(135deg, #242424 0%, #1d261d 100%)' }}
      >
        <div className="absolute inset-0 opacity-[0.04]" style={{
          backgroundImage: 'linear-gradient(#5da832 1px, transparent 1px), linear-gradient(90deg, #5da832 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }} />
        <div className="relative flex items-center gap-4">
          <div className="p-3 rounded-lg border border-mc-green/30 bg-mc-green/10 text-mc-green group-hover:bg-mc-green/20 group-hover:border-mc-green/50 transition-all duration-200 flex-shrink-0">
            <Server size={26} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold text-base text-gray-100 group-hover:text-mc-green transition-colors duration-200">New Server</span>
              <span className="text-xs text-mc-green border border-mc-green/30 rounded px-1.5 py-px font-mono leading-none">recommended</span>
            </div>
            <div className="text-sm text-gray-400">Start from scratch and choose the type, version and memory.</div>
          </div>
          <ChevronRight size={18} className="text-mc-muted group-hover:text-mc-green group-hover:translate-x-0.5 transition-all duration-200 flex-shrink-0" />
        </div>
      </button>

      {/* Browse & Install */}
      <div className="mb-5">
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs font-mono tracking-widest uppercase text-mc-muted whitespace-nowrap">Browse &amp; Install</span>
          <div className="flex-1 h-px bg-mc-border" />
        </div>
        <div className="grid gap-2 md:grid-cols-2 md:gap-3">
          <SourceCard title="Modrinth" description="Browse thousands of modpacks. No file needed." Icon={Search} tone="emerald" onClick={() => setMode('modrinth-pack')} />
          <SourceCard
            title="CurseForge" tone="orange" Icon={cfEnabled ? Search : Lock} isLocked={!cfEnabled} onClick={() => setMode('cf-pack')}
            description={cfEnabled ? 'ATM, FTB, RLCraft and thousands more.' : 'Add an API key in Settings to unlock.'}
          />
        </div>
      </div>

      {/* Import */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs font-mono tracking-widest uppercase text-mc-muted">Import</span>
          <div className="flex-1 h-px bg-mc-border" />
        </div>
        <div className="grid gap-2 md:grid-cols-2 md:gap-3">
          <SourceCard title="Prism Launcher" description="Upload a Prism export (.zip). Finds the version and mods for you." Icon={Upload} tone="blue" onClick={() => setMode('prism')} />
          <SourceCard title=".mrpack file" description="Upload a Modrinth modpack file." Icon={Package} tone="blue" onClick={() => setMode('mrpack')} />
          <div className="md:col-span-2">
            <SourceCard title="Restore from backup" description="Turn a full backup (.tar.gz) into a new server." Icon={Archive} tone="slate" isWide onClick={() => setMode('backup')} />
          </div>
        </div>
      </div>

      <button onClick={() => navigate('/')} className="btn-ghost text-xs">Cancel</button>
    </div>
  );
}
