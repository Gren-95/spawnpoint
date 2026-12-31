import { NavLink, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { Plus, LayoutDashboard, X, LogOut, Search, Bell, Settings, Heart } from 'lucide-react';
import { GithubIcon } from '../GithubIcon';
import { useServersStore } from '../../stores/serversStore';
import { useJobStore } from '../../stores/jobStore';
import StatusBadge from '../StatusBadge';
import NotificationsDrawer from '../NotificationsDrawer';

const SEARCH_THRESHOLD = 3;

function DockerIcon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor">
      <path d="M13.983 11.078h2.119a.186.186 0 00.186-.185V9.006a.186.186 0 00-.186-.186h-2.119a.185.185 0 00-.185.185v1.888c0 .102.083.185.185.185m-2.954-5.43h2.118a.186.186 0 00.186-.186V3.574a.186.186 0 00-.186-.185h-2.118a.185.185 0 00-.185.185v1.888c0 .102.082.185.185.185m0 2.716h2.118a.187.187 0 00.186-.186V6.29a.186.186 0 00-.186-.185h-2.118a.185.185 0 00-.185.185v1.887c0 .102.082.185.185.186m-2.93 0h2.12a.186.186 0 00.184-.186V6.29a.185.185 0 00-.185-.185H8.1a.185.185 0 00-.185.185v1.887c0 .102.083.185.185.186m-2.964 0h2.119a.186.186 0 00.185-.186V6.29a.185.185 0 00-.185-.185H5.136a.186.186 0 00-.186.185v1.887c0 .102.084.185.186.186m5.893 2.715h2.118a.186.186 0 00.186-.185V9.006a.186.186 0 00-.186-.186h-2.118a.185.185 0 00-.185.185v1.888c0 .102.082.185.185.185m-2.93 0h2.12a.185.185 0 00.184-.185V9.006a.185.185 0 00-.184-.186h-2.12a.185.185 0 00-.184.185v1.888c0 .102.083.185.185.185m-2.964 0h2.119a.185.185 0 00.185-.185V9.006a.185.185 0 00-.184-.186h-2.12a.186.186 0 00-.186.185v1.888c0 .102.084.185.186.185m-2.92 0h2.12a.185.185 0 00.184-.185V9.006a.185.185 0 00-.184-.186h-2.12a.185.185 0 00-.184.185v1.888c0 .102.082.185.185.185M23.763 9.89c-.065-.051-.672-.51-1.954-.51-.338.001-.676.03-1.01.087-.248-1.7-1.653-2.53-1.716-2.566l-.344-.199-.226.327c-.284.438-.49.922-.612 1.43-.23.97-.09 1.882.403 2.661-.595.332-1.55.413-1.744.42H.751a.751.751 0 00-.75.748 11.376 11.376 0 00.692 4.062c.545 1.428 1.355 2.48 2.41 3.124 1.18.723 3.1 1.137 5.275 1.137.983.003 1.963-.086 2.93-.266a12.248 12.248 0 003.823-1.389c.98-.567 1.86-1.288 2.61-2.136 1.252-1.418 1.998-2.997 2.553-4.4h.221c1.372 0 2.215-.549 2.68-1.009.309-.293.55-.65.707-1.046l.098-.288Z"/>
    </svg>
  );
}

export default function Sidebar({ onClose }: { onClose?: () => void }) {
  const servers = useServersStore((s) => s.servers);
  const unseenCount = useJobStore((s) => s.unseenCount);
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [version, setVersion] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifToggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    fetch('/api/health')
      .then(r => r.json())
      .then(json => setVersion(json.data?.version ?? null))
      .catch(() => {});
    fetch('/api/auth/check')
      .then(r => r.json())
      .then(json => setAuthRequired(json.data?.required ?? false))
      .catch(() => {});
  }, []);

  function nav(path: string) {
    navigate(path);
    onClose?.();
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  const filteredServers = servers.filter(sv => {
    if (!search) return true;
    const q = search.toLowerCase();
    return sv.name.toLowerCase().includes(q) ||
      sv.type.toLowerCase().includes(q) ||
      sv.mcVersion.includes(q) ||
      (sv.tags ?? []).some(t => t.toLowerCase().includes(q));
  });

  const running = servers.filter(s => s.runtime.status === 'running').length;

  return (
    <aside className="touch-rows w-72 md:w-56 h-full shrink-0 bg-mc-panel border-r border-mc-border flex flex-col">

      {/* Logo */}
      <div className="px-4 py-3.5 border-b border-mc-border flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="w-5 h-5 shrink-0" />
            <span className="font-bold text-mc-green tracking-tight leading-none">Spawnpoint</span>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="Close menu" className="-my-2 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-gray-300 hover:text-white md:hidden">
            <X size={18} aria-hidden />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto p-2 flex flex-col gap-3">

        {/* Dashboard */}
        <NavLink
          to="/"
          end
          onClick={onClose}
          className={({ isActive }) =>
            `flex items-center gap-2.5 px-3 py-2 rounded text-sm transition-all duration-150 border ${
              isActive
                ? 'bg-mc-green/15 text-mc-green border-mc-green/30'
                : 'text-gray-400 hover:text-gray-100 hover:bg-white/5 border-transparent'
            }`
          }
        >
          <LayoutDashboard size={14} className="shrink-0" />
          <span className="font-medium">Dashboard</span>
        </NavLink>

        {/* Servers section */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 px-1">
            <span className="text-xs font-mono tracking-widest uppercase text-mc-muted">Servers</span>
            <div className="flex-1 h-px bg-mc-border" />
            {servers.length > 0 && (
              <span className="text-xs font-mono text-mc-muted">
                {running > 0 ? <span className="text-mc-green">{running}</span> : '0'}/{servers.length}
              </span>
            )}
          </div>

          {servers.length > SEARCH_THRESHOLD && (
            <div className="flex items-center gap-1.5 field-group bg-mc-dark border border-mc-field rounded-sm px-2 py-1.5">
              <Search size={11} className="text-mc-muted shrink-0" />
              <input
                type="text"
                aria-label="Filter servers" placeholder="Filter…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-transparent text-xs text-gray-300 placeholder-mc-muted outline-hidden flex-1 min-w-0"
              />
            </div>
          )}

          <div className="space-y-0.5">
            {filteredServers.map((sv) => (
              <NavLink
                key={sv.id}
                to={`/servers/${sv.id}`}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2 rounded text-sm transition-all duration-150 group border ${
                    isActive
                      ? 'bg-mc-green/15 text-mc-green border-mc-green/30'
                      : 'text-gray-400 hover:text-gray-100 hover:bg-white/5 border-transparent'
                  }`
                }
              >
                <StatusBadge status={sv.runtime.status} dot />
                <span className="truncate flex-1 min-w-0 text-xs" title={sv.name}>{sv.name}</span>
                <span className="text-xs font-mono text-mc-muted shrink-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  {sv.type}
                </span>
              </NavLink>
            ))}

            {search && filteredServers.length === 0 && (
              <p className="px-3 py-2 text-xs text-mc-muted font-mono">no match</p>
            )}

            {servers.length === 0 && (
              <p className="px-3 py-2 text-xs text-mc-muted font-mono">no servers yet</p>
            )}
          </div>
        </div>
      </nav>

      {/* Footer */}
      <div className="border-t border-mc-border p-2 space-y-1">
        <button
          onClick={() => nav('/servers/new')}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-sm text-sm text-mc-green hover:bg-mc-green/10 border border-mc-green/25 hover:border-mc-green/50 transition-all duration-150"
        >
          <Plus size={14} className="shrink-0" />
          <span className="font-medium">Add Server</span>
        </button>

        {/* Notifications */}
        <button
          ref={notifToggle}
          aria-expanded={notifOpen}
          onClick={() => setNotifOpen((v) => !v)}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded text-sm transition-all duration-150 ${
            notifOpen
              ? 'bg-white/8 text-gray-200'
              : 'text-mc-muted hover:text-gray-200 hover:bg-white/5'
          }`}
        >
          <div className="relative shrink-0">
            <Bell size={13} />
            {unseenCount > 0 && (
              <span className="absolute -top-2 -right-2 min-w-4 h-4 bg-mc-green rounded-full text-[11px] font-bold text-black flex items-center justify-center px-0.5 leading-none">
                {unseenCount > 9 ? '9+' : unseenCount}
              </span>
            )}
          </div>
          <span>Notifications</span>
        </button>

        <NavLink
          to="/settings"
          onClick={onClose}
          className={({ isActive }) =>
            `w-full flex items-center gap-2 px-3 py-2 rounded text-sm transition-all duration-150 ${
              isActive ? 'bg-white/8 text-gray-200' : 'text-mc-muted hover:text-gray-200 hover:bg-white/5'
            }`
          }
        >
          <Settings size={13} className="shrink-0" />
          <span>Settings</span>
        </NavLink>

        {authRequired && (
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-sm text-sm text-mc-muted hover:text-red-400 hover:bg-red-500/5 transition-all duration-150"
          >
            <LogOut size={13} className="shrink-0" />
            <span>Sign out</span>
          </button>
        )}

        <div className="pt-1 border-t border-mc-border mt-1">
          <div className="flex items-center justify-center gap-2">
            <a
              href="https://github.com/Gren-95/spawnpoint"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 px-1 py-1.5 rounded-sm text-xs text-mc-muted hover:text-gray-200 hover:bg-white/5 transition-all duration-150"
            >
              <GithubIcon size={13} />
              <span>GitHub</span>
            </a>
            <a
              href="https://hub.docker.com/r/fossfrog/spawnpoint"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 px-1 py-1.5 rounded-sm text-xs text-mc-muted hover:text-gray-200 hover:bg-white/5 transition-all duration-150"
            >
              <DockerIcon size={13} />
              <span>Docker</span>
            </a>
            <a
              href="https://paypal.me/gren9559"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 px-1 py-1.5 rounded-sm text-xs text-mc-muted hover:text-gray-200 hover:bg-white/5 transition-all duration-150"
            >
              <Heart size={13} />
              <span>Fund</span>
            </a>
          </div>
          {version && (
            <p className="text-xs font-mono text-mc-muted py-1 text-center">{version}</p>
          )}
        </div>
      </div>

      <NotificationsDrawer isOpen={notifOpen} toggle={notifToggle} onClose={() => setNotifOpen(false)} onOpenServer={() => { setNotifOpen(false); onClose?.(); }} />
    </aside>
  );
}
