import { useState, useEffect, lazy, Suspense } from 'react';
import { useLocation, useParams, Routes, Route, NavLink } from 'react-router-dom';
import { Play, Square, RotateCw, Zap, Activity, Terminal, FolderOpen, Settings, SlidersHorizontal, Archive, Package, Users } from 'lucide-react';
import { PageErrorBoundary } from '../components/PageErrorBoundary';
import { api } from '../api/client';
import { useServersStore } from '../stores/serversStore';
import StatusBadge from '../components/StatusBadge';
import { WorldStrip } from '../components/WorldStrip';
import { describeServer } from '../utils/describeServer';
import { ScrollableTabs } from '../components/ScrollableTabs';
import CrashBanner from '../components/CrashBanner';

const StatusTab     = lazy(() => import('./tabs/StatusTab'));
const ConsoleTab    = lazy(() => import('./tabs/ConsoleTab'));
const FilesTab      = lazy(() => import('./tabs/FilesTab'));
const PropertiesTab = lazy(() => import('./tabs/PropertiesTab'));
const ModsTab       = lazy(() => import('./tabs/ModsTab'));
const AutomationTab = lazy(() => import('./tabs/AutomationTab'));
const SettingsTab   = lazy(() => import('./tabs/SettingsTab'));
const PlayersTab    = lazy(() => import('./tabs/PlayersTab'));

const TABS = [
  { path: '', label: 'Status', icon: Activity },
  { path: 'console', label: 'Console', icon: Terminal },
  { path: 'players', label: 'Players', icon: Users },
  { path: 'files', label: 'Files', icon: FolderOpen },
  { path: 'properties', label: 'Properties', icon: SlidersHorizontal },
  { path: 'mods', label: 'Mods/Plugins', icon: Package },
  { path: 'backups', label: 'Backups', icon: Archive },
  { path: 'settings', label: 'Settings', icon: Settings },
];

// Horizon keeps its settings in server.toml. Neither can use mods made for Java.
const HIDDEN_TABS: Record<string, string[]> = { horizon: ['properties', 'mods'], bedrock: ['mods'] };

export default function ServerDetail() {
  const { pathname } = useLocation();
  const { id, '*': page = '' } = useParams<{ id: string; '*': string }>();
  const servers = useServersStore((s) => s.servers);
  const setServers = useServersStore((s) => s.setServers);
  const server = servers.find((s) => s.id === id);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!server && id) {
      api.get<typeof servers>('/servers').then(setServers).catch(console.error);
    }
  }, [id]);

  if (!server) {
    return <div className="p-6 text-mc-muted">Loading…</div>;
  }

  const status = server.runtime.status;
  const tabs = TABS.filter(({ path }) => !HIDDEN_TABS[server.type]?.includes(path));

  // Check if another server is already active on the same port
  const portConflict = servers.find(
    (s) => s.id !== server.id && s.port === server.port &&
      (s.runtime.status === 'running' || s.runtime.status === 'starting')
  );

  async function action(name: string) {
    setActionLoading(name);
    setError('');
    try {
      await api.post(`/servers/${id}/${name}`);
      setServers(await api.get<typeof servers>('/servers'));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `${name} failed`);
    } finally {
      setActionLoading(null);
    }
  }

  const baseUrl = `/servers/${id}`;

  return (
    <div className="flex flex-col h-full">
      {/* Server header */}
      <WorldStrip serverId={server.id} status={status} isPanorama className="h-8 shrink-0 md:h-12" />
      <div className="border-b border-mc-border bg-mc-panel px-4 md:px-6 py-3 md:py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="font-semibold text-lg md:text-2xl text-gray-100 truncate">{server.name}</h1>
              <div className="hidden md:block shrink-0"><StatusBadge status={status} /></div>
            </div>
            <div className="text-xs md:text-sm text-mc-muted flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
              <span className="md:hidden"><StatusBadge status={status} /></span>
              <span>{describeServer(server)}, port {server.port}</span>
              {status === 'running' && (
                <span className="text-gray-300">
                  {server.runtime.metrics.ramMb} MB, {server.runtime.metrics.cpuPercent.toFixed(1)}% CPU<span className="hidden md:inline">, {server.runtime.metrics.playersOnline} players</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(status === 'stopped' || status === 'crashed') && (
              <div className="relative group">
                <button
                  className={`btn-primary text-sm ${portConflict ? 'opacity-60' : ''}`}
                  onClick={() => action('start')}
                  disabled={!!actionLoading}
                >
                  <Play size={14} /> {actionLoading === 'start' ? 'Starting…' : 'Start'}
                </button>
                {portConflict && (
                  <div className="absolute right-0 top-full mt-1.5 z-10 hidden group-hover:block w-56 bg-yellow-900/90 border border-yellow-700 text-yellow-200 text-xs rounded-sm px-2.5 py-2 shadow-lg">
                    Port {server.port} is in use by <span className="font-semibold">{portConflict.name}</span>. Starting may fail.
                  </div>
                )}
              </div>
            )}
            {status === 'running' && (
              <>
                <button className="btn-ghost text-sm" aria-label="Restart" onClick={() => action('restart')} disabled={!!actionLoading}>
                  <RotateCw size={14} /> <span className="hidden sm:inline">Restart</span>
                </button>
                <button className="btn-ghost text-sm" aria-label="Stop" onClick={() => action('stop')} disabled={!!actionLoading}>
                  <Square size={14} /> <span className="hidden sm:inline">Stop</span>
                </button>
              </>
            )}
            {(status === 'starting' || status === 'stopping') && (
              <button className="btn-danger text-sm" onClick={() => action('kill')} disabled={!!actionLoading}>
                <Zap size={14} /> Kill
              </button>
            )}
          </div>
        </div>

        {portConflict && (status === 'stopped' || status === 'crashed') && (
          <div className="mt-2 text-yellow-300 text-xs bg-yellow-900/20 border border-yellow-800 rounded-sm px-2 py-1">
            Port {server.port} is already in use by <span className="font-semibold">{portConflict.name}</span>. Stop it first or change this server's port.
          </div>
        )}
        {error && (
          <div role="alert" className="mt-2 text-red-400 text-xs bg-red-900/20 border border-red-800 rounded-sm px-2 py-1">{error}</div>
        )}

        {/* Tab nav */}
        <div className="-mb-3 mt-2 flex max-md:-mx-4 md:-mb-4 md:mt-4">
        <ScrollableTabs label="Server pages" activeKey={page}>
          {tabs.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path ? `${baseUrl}/${path}` : baseUrl}
              end={!path}
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-3 py-2 text-sm rounded-t max-md:min-h-[44px] border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-mc-green text-white'
                    : 'border-transparent text-mc-muted hover:text-gray-300'
                }`
              }
            >
              <Icon size={14} />
              <span>{label}</span>
              {path === 'players' && status === 'running' && server.runtime.metrics.playersOnline > 0 && (
                <span className="text-xs px-1.5 py-0.5 rounded-full bg-mc-green/20 text-mc-green leading-none">
                  {server.runtime.metrics.playersOnline}
                </span>
              )}
            </NavLink>
          ))}
        </ScrollableTabs>
        </div>
      </div>

      {/* Crash analysis banner */}
      {status === 'crashed' && server.runtime.crashDiagnosis && server.runtime.crashDiagnosis.length > 0 && (
        <CrashBanner
          serverId={id!}
          issues={server.runtime.crashDiagnosis}
          onFixed={() => api.get<typeof servers>('/servers').then(setServers).catch(console.error)}
        />
      )}

      {/* Tab content */}
      <div className="flex-1 overflow-hidden">
        <PageErrorBoundary path={pathname}>
        <Suspense fallback={<div className="p-6 text-mc-muted text-sm">Loading…</div>}>
          <Routes key={id}>
            <Route index element={<StatusTab server={server} />} />
            <Route path="console" element={<ConsoleTab serverId={id!} />} />
            <Route path="players" element={<PlayersTab serverId={id!} serverStatus={status} isBedrock={server.type === 'bedrock'} />} />
            <Route path="files" element={<FilesTab serverId={id!} />} />
            <Route path="properties" element={<PropertiesTab serverId={id!} />} />
            <Route path="mods" element={<ModsTab serverId={id!} />} />
            <Route path="backups" element={<AutomationTab serverId={id!} />} />
            <Route path="settings" element={<SettingsTab server={server} />} />
          </Routes>
        </Suspense>
        </PageErrorBoundary>
      </div>

    </div>
  );
}
