import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  Plus, MemoryStick, Users, Server, AlertTriangle, Search,
  LayoutGrid, List, ListChecks, AlignJustify,
} from 'lucide-react';
import { useServersStore } from '../stores/serversStore';
import { countPlayers } from '../utils/bulkActions';
import { DiskSpaceWarning } from '../components/DiskSpaceWarning';
import { BulkActions } from './dashboard/BulkActions';
import { ServerButton, type Selection } from './dashboard/ServerButton';
import StatusBadge from '../components/StatusBadge';

type Layout = 'grid' | 'list' | 'compact';

function fmtDuration(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000)); // The clock here only ticks twice a minute.
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}

const TAG_PALETTE = ['#4ade80','#60a5fa','#f472b6','#fb923c','#a78bfa','#34d399','#facc15','#f87171'];
function tagColor(tag: string): string {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) hash = (hash * 31 + tag.charCodeAt(i)) >>> 0;
  return TAG_PALETTE[hash % TAG_PALETTE.length];
}

const STATUS_BORDER: Record<string, string> = {
  running:  'border-l-mc-green',
  starting: 'border-l-yellow-400',
  stopping: 'border-l-orange-400',
  stopped:  'border-l-mc-border',
  crashed:  'border-l-red-500',
};

const STATUS_ROW: Record<string, string> = {
  running:  'border-l-mc-green',
  starting: 'border-l-yellow-400',
  stopping: 'border-l-orange-400',
  stopped:  'border-l-mc-border',
  crashed:  'border-l-red-500',
};

export default function Dashboard() {
  const servers = useServersStore((s) => s.servers);
  const navigate = useNavigate();
  const [dockerAvailable, setDockerAvailable] = useState(true);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(Date.now());
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null); // Null when not selecting.
  const [layout, setLayout] = useState<Layout>(() => {
    return (localStorage.getItem('dashboard_layout') as Layout) ?? 'grid';
  });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  function changeLayout(l: Layout) {
    setLayout(l);
    localStorage.setItem('dashboard_layout', l);
  }

  const runningServers = servers.filter(s => s.runtime.status === 'running'); // Stopped ones still carry their last numbers.
  const running = runningServers.length;
  const allTags = [...new Set(servers.flatMap(s => s.tags ?? []))].sort();
  const visibleServers = servers.filter(s => {
    const matchesTag = !activeTag || (s.tags ?? []).includes(activeTag);
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      s.name.toLowerCase().includes(q) ||
      s.type.toLowerCase().includes(q) ||
      s.mcVersion.includes(q) ||
      (s.tags ?? []).some(t => t.toLowerCase().includes(q));
    return matchesTag && matchesSearch;
  });

  useEffect(() => {
    fetch('/api/health')
      .then(r => r.json())
      .then(json => setDockerAvailable(json.data?.dockerAvailable ?? true))
      .catch(() => {});
  }, []);

  const selection = selectedIds && {
    ids: selectedIds,
    toggle: (id: string) => setSelectedIds((ids) => {
      const changed = new Set(ids);
      if (!changed.delete(id)) changed.add(id);
      return changed;
    }),
  };

  const totalPlayers = countPlayers(runningServers);
  const totalRam = runningServers.reduce((acc, s) => acc + s.runtime.metrics.ramMb, 0);
  const ramUsed = totalRam >= 1024 ? `${(totalRam / 1024).toFixed(1)} GB` : `${totalRam} MB`;

  return (
    <div className={`space-y-3 p-4 md:space-y-5 md:p-6 ${selectedIds ? 'max-md:pb-40' : ''}`}>
      {!dockerAvailable && (
        <div className="flex items-center gap-3 bg-red-900/20 border border-red-800/60 rounded-lg px-4 py-3 text-sm text-red-400">
          <AlertTriangle size={15} className="flex-shrink-0" />
          <p className="min-w-0 break-words">Docker daemon is unreachable. Check that <code className="font-mono text-xs bg-red-900/30 px-1 rounded">/var/run/docker.sock</code> is mounted.</p>
        </div>
      )}

      <DiskSpaceWarning />

      {/* Header */}
      <div className="flex flex-wrap items-center gap-2 md:justify-between md:gap-3">
        <div className="max-md:order-[-2] max-md:min-w-0 max-md:flex-1">
          <div className="mb-0.5 hidden text-xs font-mono uppercase tracking-widest text-mc-muted md:block">spawnpoint</div>
          <h1 className="flex flex-wrap items-center gap-x-3 text-2xl font-bold leading-tight text-gray-100">
            Dashboard
            {servers.length > 0 && (
              <span className="whitespace-nowrap text-sm font-normal text-mc-muted">
                {running}/{servers.length} running
              </span>
            )}
          </h1>
          {running > 0 && (
            <p className="mt-1 text-sm text-gray-300 md:hidden">{totalPlayers} {totalPlayers === 1 ? 'player' : 'players'}, {ramUsed} RAM</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 max-md:contents">
          {servers.length > 0 && (
            <>
              <div className="relative max-md:min-w-0 max-md:basis-full">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-mc-muted pointer-events-none" />
                <input
                  className="input pl-8 text-sm md:w-44"
                  aria-label="Search servers"
                  placeholder="Search…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>

              {/* Layout toggle */}
              <div className="flex items-center bg-mc-panel border border-mc-border rounded overflow-hidden">
                {([
                  { key: 'grid',    Icon: LayoutGrid,    title: 'Grid' },
                  { key: 'list',    Icon: List,           title: 'List' },
                  { key: 'compact', Icon: AlignJustify,   title: 'Compact' },
                ] as const).map(({ key, Icon, title }) => (
                  <button
                    key={key}
                    onClick={() => changeLayout(key)}
                    title={title}
                    aria-pressed={layout === key}
                    className={`flex items-center justify-center px-2.5 py-1.5 transition-colors max-md:h-11 max-md:w-11 ${
                      layout === key
                        ? 'bg-mc-green/20 text-mc-green'
                        : 'text-mc-muted hover:text-gray-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon size={13} />
                  </button>
                ))}
              </div>
            </>
          )}
          {servers.length > 1 && (
            <button type="button" className="btn-ghost text-xs" aria-pressed={selectedIds !== null} onClick={() => setSelectedIds(selectedIds ? null : new Set())}>
              <ListChecks size={12} aria-hidden /> {selectedIds ? 'Done' : 'Select'}
            </button>
          )}
          <button onClick={() => navigate('/servers/new')} className="btn-primary text-sm max-md:order-[-1]">
            <Plus size={14} aria-hidden /> Add<span className="hidden md:inline"> Server</span>
          </button>
          <BulkActions servers={selectedIds ? visibleServers.filter(({ id }) => selectedIds.has(id)) : servers} isSelecting={selectedIds !== null} />
        </div>
      </div>

      {/* Stats bar */}
      {servers.length > 0 && (
        <div className="hidden grid-cols-2 gap-3 md:grid lg:grid-cols-4">
          <StatCard label="Servers"        value={servers.length} icon={<Server size={15} />}     accent="green" />
          <StatCard label="Running"        value={running}        icon={<Server size={15} />}     accent="green"
            sub={servers.length > 0 ? `${Math.round(running / servers.length * 100)}%` : undefined} />
          <StatCard label="Players online" value={totalPlayers}   icon={<Users size={15} />}      accent="blue" />
          <StatCard label="RAM used"
            value={ramUsed}
            icon={<MemoryStick size={15} />} accent="purple" />
        </div>
      )}

      {/* Tag filter */}
      {allTags.length > 0 && (
        <div className="flex items-center gap-2 max-md:overflow-x-auto max-md:scrollbar-none md:flex-wrap">
          <button
            onClick={() => setActiveTag(null)}
            className={`flex-shrink-0 max-md:min-h-[44px] max-md:min-w-[44px] text-xs px-2.5 py-1 rounded-full border font-mono transition-colors ${!activeTag ? 'border-mc-green text-mc-green bg-mc-green/10' : 'border-mc-border text-mc-muted hover:border-gray-500'}`}
          >
            all
          </button>
          {allTags.map(tag => (
            <button
              key={tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
              className="flex-shrink-0 text-xs px-2.5 py-1 rounded-full border font-mono transition-colors max-md:min-h-[44px] max-md:min-w-[44px]"
              style={activeTag === tag
                ? { borderColor: tagColor(tag), color: tagColor(tag), backgroundColor: tagColor(tag) + '22' }
                : { borderColor: '#333333', color: '#888888' }}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Server list / empty state */}
      {servers.length === 0 ? (
        <EmptyState onAdd={() => navigate('/servers/new')} />
      ) : layout === 'grid' ? (
        <GridLayout selection={selection} servers={visibleServers} now={now} onNavigate={(id) => navigate(`/servers/${id}`)} onAdd={() => navigate('/servers/new')} />
      ) : layout === 'list' ? (
        <ListLayout selection={selection} servers={visibleServers} now={now} onNavigate={(id) => navigate(`/servers/${id}`)} />
      ) : (
        <CompactLayout selection={selection} servers={visibleServers} now={now} onNavigate={(id) => navigate(`/servers/${id}`)} />
      )}
    </div>
  );
}

// ── Layouts ───────────────────────────────────────────────────────────────────

type SV = ReturnType<typeof useServersStore.getState>['servers'][number];

function GridLayout({ servers, selection, now, onNavigate, onAdd }: { servers: SV[]; selection: Selection | null; now: number; onNavigate: (id: string) => void; onAdd: () => void }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      {servers.map((sv) => {
        const isRunning = sv.runtime.status === 'running';
        const ramPct = isRunning ? sv.runtime.metrics.ramMb / sv.memoryMb : null;
        const cpuPct = isRunning ? sv.runtime.metrics.cpuPercent / 100 : null;

        return (
          <ServerButton
            key={sv.id} id={sv.id} name={sv.name} selection={selection} onOpen={onNavigate}
            className={`card text-left group hover:border-mc-green/50 transition-all duration-200 border-l-2 overflow-hidden ${STATUS_BORDER[sv.runtime.status] ?? 'border-l-mc-border'}`}
          >
            <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-gray-100 group-hover:text-mc-green transition-colors duration-200 truncate">
                  {sv.name}
                </div>
                <div className="text-xs text-mc-muted mt-0.5 font-mono">
                  {sv.type} · {sv.mcVersion} · :{sv.port}
                </div>
                {(sv.tags ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {(sv.tags ?? []).map(tag => (
                      <span key={tag} className="text-xs px-1.5 py-px rounded-full border font-mono"
                        style={{ borderColor: tagColor(tag), color: tagColor(tag), backgroundColor: tagColor(tag) + '18' }}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                <StatusBadge status={sv.runtime.status} />
                {isRunning && sv.runtime.startedAt && (
                  <span className="text-xs text-mc-muted font-mono">↑ {fmtDuration(now - sv.runtime.startedAt)}</span>
                )}
                {!isRunning && sv.runtime.stoppedAt && (
                  <span className="text-xs text-mc-muted font-mono">{fmtDuration(now - sv.runtime.stoppedAt)} ago</span>
                )}
              </div>
            </div>

            <div className="px-4 pb-4 border-t border-mc-border/50 pt-3 grid grid-cols-3 gap-2">
              <MiniMetric label="CPU" value={isRunning ? `${sv.runtime.metrics.cpuPercent.toFixed(1)}%` : '—'} pct={cpuPct}
                color={sv.runtime.metrics.cpuPercent > 80 ? 'red' : sv.runtime.metrics.cpuPercent > 50 ? 'yellow' : 'green'} />
              <MiniMetric label="RAM" value={isRunning ? `${sv.runtime.metrics.ramMb} MB` : '—'} pct={ramPct}
                color={ramPct != null && ramPct > 0.9 ? 'red' : ramPct != null && ramPct > 0.7 ? 'yellow' : 'green'} />
              <MiniMetric label="Players" value={isRunning ? `${sv.runtime.metrics.playersOnline}/${sv.runtime.metrics.playersMax}` : '—'} pct={null} color="green"
                extra={sv.runtime.metrics.tps !== null && isRunning
                  ? <span className={`text-xs font-mono ${sv.runtime.metrics.tps >= 19 ? 'text-mc-green' : sv.runtime.metrics.tps >= 15 ? 'text-yellow-400' : 'text-red-400'}`}>
                      {sv.runtime.metrics.tps.toFixed(1)} TPS
                    </span>
                  : undefined} />
            </div>
          </ServerButton>
        );
      })}

      <button
        onClick={onAdd}
        className="card p-5 text-left group hover:border-mc-green/40 transition-all duration-200 border-dashed flex items-center justify-center gap-3 min-h-[120px]"
      >
        <div className="p-2 rounded-lg bg-mc-green/10 text-mc-green group-hover:bg-mc-green/20 transition-colors duration-200">
          <Plus size={18} />
        </div>
        <div>
          <div className="font-semibold text-sm text-gray-400 group-hover:text-mc-green transition-colors duration-200">Add Server</div>
          <div className="text-xs text-mc-muted mt-0.5">New, import, or modpack</div>
        </div>
      </button>
    </div>
  );
}

function ListLayout({ servers, selection, now, onNavigate }: { servers: SV[]; selection: Selection | null; now: number; onNavigate: (id: string) => void }) {
  return (
    <div className="card overflow-hidden p-0">
      {/* Table header */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto_auto] lg:gap-4 px-4 py-2 border-b border-mc-border bg-mc-dark/40 text-xs font-mono text-mc-muted uppercase tracking-wider">
        <span>Server</span>
        <span className="hidden w-20 text-right lg:block">Uptime</span>
        <span className="hidden w-20 text-right lg:block">CPU</span>
        <span className="hidden w-20 text-right lg:block">RAM</span>
        <span className="w-16 text-right lg:w-20">Players</span>
        <span className="w-24 text-right lg:w-20">Status</span>
      </div>

      {servers.length === 0 && (
        <div className="px-4 py-6 text-sm text-mc-muted text-center">No servers match your filter</div>
      )}

      {servers.map((sv, i) => {
        const isRunning = sv.runtime.status === 'running';
        const ramPct = isRunning ? sv.runtime.metrics.ramMb / sv.memoryMb : 0;
        const cpuPct = isRunning ? sv.runtime.metrics.cpuPercent : 0;

        return (
          <ServerButton
            key={sv.id} id={sv.id} name={sv.name} selection={selection} onOpen={onNavigate}
            className={`w-full grid grid-cols-[minmax(0,1fr)_auto_auto] gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto_auto] lg:gap-4 items-center px-4 py-3 text-left border-l-2 transition-colors hover:bg-white/5 group ${
              i > 0 ? 'border-t border-mc-border/40' : ''
            } ${STATUS_ROW[sv.runtime.status] ?? 'border-l-transparent'}`}
          >
            {/* Name + meta */}
            <div className="min-w-0">
              <div className="font-medium text-sm text-gray-200 group-hover:text-mc-green transition-colors truncate">
                {sv.name}
              </div>
              <div className="text-xs text-mc-muted font-mono mt-0.5 truncate">
                {sv.type} · {sv.mcVersion} · :{sv.port}
                {(sv.tags ?? []).length > 0 && (
                  <span className="ml-2">
                    {(sv.tags ?? []).map(tag => (
                      <span key={tag} className="mr-1" style={{ color: tagColor(tag) }}>#{tag}</span>
                    ))}
                  </span>
                )}
              </div>
            </div>

            {/* Uptime */}
            <div className="hidden w-20 text-right lg:block text-xs font-mono text-mc-muted">
              {isRunning && sv.runtime.startedAt ? fmtDuration(now - sv.runtime.startedAt) : '—'}
            </div>

            {/* CPU */}
            <div className="hidden w-20 text-right lg:block">
              <span className={`text-xs font-mono ${
                cpuPct > 80 ? 'text-red-400' : cpuPct > 50 ? 'text-yellow-400' : isRunning ? 'text-gray-300' : 'text-mc-muted'
              }`}>
                {isRunning ? `${sv.runtime.metrics.cpuPercent.toFixed(1)}%` : '—'}
              </span>
            </div>

            {/* RAM */}
            <div className="hidden w-20 text-right lg:block">
              <span className={`text-xs font-mono ${
                ramPct > 0.9 ? 'text-red-400' : ramPct > 0.7 ? 'text-yellow-400' : isRunning ? 'text-gray-300' : 'text-mc-muted'
              }`}>
                {isRunning ? `${sv.runtime.metrics.ramMb} MB` : '—'}
              </span>
            </div>

            {/* Players */}
            <div className="w-16 text-right lg:w-20 text-xs font-mono text-gray-300">
              {isRunning ? `${sv.runtime.metrics.playersOnline}/${sv.runtime.metrics.playersMax}` : '—'}
            </div>

            {/* Status */}
            <div className="flex w-24 lg:w-20 justify-end">
              <StatusBadge status={sv.runtime.status} />
            </div>
          </ServerButton>
        );
      })}
    </div>
  );
}

function CompactLayout({ servers, selection, now, onNavigate }: { servers: SV[]; selection: Selection | null; now: number; onNavigate: (id: string) => void }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5">
      {servers.map((sv) => {
        const isRunning = sv.runtime.status === 'running';

        return (
          <ServerButton
            key={sv.id} id={sv.id} name={sv.name} selection={selection} onOpen={onNavigate}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border border-mc-border border-l-2 hover:bg-white/5 hover:border-mc-green/30 transition-all group ${STATUS_ROW[sv.runtime.status] ?? 'border-l-transparent'}`}
          >
            <StatusBadge status={sv.runtime.status} dot />

            <div className="flex-1 min-w-0 text-left">
              <div className="text-sm font-medium text-gray-200 group-hover:text-mc-green transition-colors truncate leading-snug">
                {sv.name}
              </div>
              <div className="text-xs font-mono text-mc-muted truncate">
                {sv.type} · {sv.mcVersion}
              </div>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0 text-xs font-mono text-mc-muted">
              {isRunning ? (
                <>
                  <span className={`hidden sm:inline ${sv.runtime.metrics.cpuPercent > 80 ? 'text-red-400' : sv.runtime.metrics.cpuPercent > 50 ? 'text-yellow-400' : 'text-gray-400'}`}>
                    {sv.runtime.metrics.cpuPercent.toFixed(0)}%
                  </span>
                  <span className="hidden sm:inline">{sv.runtime.metrics.ramMb}MB</span>
                  <span className="text-mc-green">
                    {sv.runtime.metrics.playersOnline}/{sv.runtime.metrics.playersMax}
                  </span>
                  {sv.runtime.startedAt && (
                    <span>↑{fmtDuration(now - sv.runtime.startedAt)}</span>
                  )}
                </>
              ) : (
                <span className="text-mc-muted/60">
                  {sv.runtime.stoppedAt ? `${fmtDuration(now - sv.runtime.stoppedAt)} ago` : 'stopped'}
                </span>
              )}
            </div>
          </ServerButton>
        );
      })}
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <img src="/favicon.svg" alt="" className="w-12 h-12 mb-5 opacity-40" />
      <div className="text-xs font-mono tracking-widest uppercase text-mc-muted mb-3">no servers yet</div>
      <h2 className="text-xl font-bold text-gray-200 mb-2">Nothing running here</h2>
      <p className="text-mc-muted text-sm mb-6 max-w-sm leading-relaxed">
        Create a new server from scratch, browse modpacks from Modrinth or CurseForge, or import a Prism Launcher export.
      </p>
      <button onClick={onAdd} className="btn-primary">
        <Plus size={15} /> Add your first server
      </button>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

const ACCENT_STYLES = {
  green:  { icon: 'text-mc-green',   bg: 'bg-mc-green/10' },
  blue:   { icon: 'text-blue-400',   bg: 'bg-blue-500/10' },
  purple: { icon: 'text-purple-400', bg: 'bg-purple-500/10' },
  orange: { icon: 'text-orange-400', bg: 'bg-orange-500/10' },
};

function StatCard({ label, value, icon, accent, sub }: {
  label: string; value: string | number;
  icon: React.ReactNode; accent: keyof typeof ACCENT_STYLES;
  sub?: string;
}) {
  const { icon: iconColor, bg } = ACCENT_STYLES[accent];
  return (
    <div className="card p-4 flex items-center gap-3">
      <div className={`p-2 rounded-lg ${bg} ${iconColor} flex-shrink-0`}>{icon}</div>
      <div className="min-w-0">
        <div className="text-xs text-mc-muted font-mono truncate">{label}</div>
        <div className="flex items-baseline gap-1.5">
          <div className="text-xl font-bold text-gray-100 leading-tight">{value}</div>
          {sub && <div className="text-xs text-mc-muted font-mono">{sub}</div>}
        </div>
      </div>
    </div>
  );
}

const BAR_COLORS = {
  green:  'bg-mc-green',
  yellow: 'bg-yellow-400',
  red:    'bg-red-500',
};

function MiniMetric({ label, value, pct, color, extra }: {
  label: string; value: string;
  pct: number | null; color: 'green' | 'yellow' | 'red';
  extra?: React.ReactNode;
}) {
  return (
    <div className="bg-mc-dark rounded p-2">
      <div className="text-xs text-mc-muted font-mono mb-0.5">{label}</div>
      <div className="text-sm font-medium text-gray-200">{value}</div>
      {pct !== null ? (
        <div className="mt-1.5 h-0.5 rounded-full bg-mc-border overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${BAR_COLORS[color]}`}
            style={{ width: `${Math.min(pct * 100, 100)}%` }}
          />
        </div>
      ) : extra ? (
        <div className="mt-1">{extra}</div>
      ) : null}
    </div>
  );
}
