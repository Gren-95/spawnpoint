import { useState, useEffect, useRef } from 'react';
import { Package, Upload, Trash2, X, Search, Download, ExternalLink, Loader2, Lock, AlertTriangle, RefreshCw, Sparkles } from 'lucide-react';
import { api, uploadFiles } from '../../api/client';
import { ScrollableTabs } from '../../components/ScrollableTabs';
import { OpenPort } from './mods/OpenPort';
import { ModResults } from './mods/ModResults';
import { SuggestedMods } from './mods/SuggestedMods';
import { useServersStore, type ExtraPort } from '../../stores/serversStore';
import { getModBrowserNotice } from '../../utils/getModBrowserNotice';

interface Entry { name: string; path: string; size: number; mtime: string; }

interface ModrinthHit {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  icon_url?: string;
  downloads: number;
  follows: number;
  latest_version?: string;
  versions: string[];
  categories: string[];
  client_side: string;
}

interface CfHit {
  id: number;
  name: string;
  summary: string;
  downloadCount: number;
  logo?: { url: string };
  links?: { websiteUrl: string };
  allowModDistribution: boolean | null;
  latestFilesIndexes: { fileId: number; gameVersion: string; filename: string }[];
}

interface CfFile {
  id: number;
  displayName: string;
  fileName: string;
  downloadUrl: string | null;
  gameVersions: string[];
}

interface MissingMod {
  projectId: number;
  fileId: number;
  name: string;
  slug: string;
  url: string;
}

function fmtSize(b: number) {
  return b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function fmtRelative(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 30) return new Date(isoStr).toLocaleDateString();
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  if (m > 0) return `${m}m ago`;
  return 'just now';
}

function parseVersion(name: string): string {
  let base = name.replace(/\.(jar|zip|mrpack)$/i, '');
  base = base.replace(/^\[[\d.x]+\]\s*/, '');
  base = base.replace(/\s*\(\d+\)\s*$/, '');
  // Match explicit v- or r-prefixed dotted version (e.g. v2.1, r5.7.1 for shader packs)
  const vMatch = base.match(/[ _-][vr](\d+\.\d+[\w.+\-]*)/i);
  if (vMatch) return vMatch[1].replace(/[_-](neoforge|forge|fabric|quilt|release|hotfix)$/i, '');
  // Match v-prefixed single-number version (e.g. cosmeticarmorreworked-1.21.1-v1)
  const vSimple = base.match(/[ _-]v(\d+)(?=[_\- ]|$)/i);
  if (vSimple) return vSimple[1];
  // x-suffixed MC versions like 1.21.x also count as MC
  const isMc = (s: string) => /^1\.(1[6-9]|2[0-4])(\.\d+)?([.-]x)?$/i.test(s);
  const tokens = base.split(/[-_ ]/);
  const dotted = tokens.filter(t => /^\d+\.\d+/.test(t));
  const modVer = dotted.find(t => !isMc(t));
  if (modVer) return modVer;
  // No non-MC dotted version, look for a number or dotted number right after the MC version token
  const mcIdx = tokens.findIndex(t => isMc(t));
  if (mcIdx !== -1 && mcIdx + 1 < tokens.length) {
    const candidate = tokens[mcIdx + 1];
    if (/^\d[\d.]*$/.test(candidate)) return candidate;
  }
  return '';
}

const PAGE_SIZE = 20;

type View = 'installed' | 'suggested' | 'modrinth' | 'curseforge';

/** Returns true if an installed jar filename looks like it matches a CurseForge slug.
 *  Handles cases where the slug has extra suffix words (e.g. "more-overlays-updated"
 *  vs filename "moreoverlays-1.24.4.jar") by also checking whether the filename stem
 *  appears inside the slug. */
function slugMatchesFilename(filename: string, slug: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const nFile = norm(filename);
  const nSlug = norm(slug);
  // Forward: slug contained in filename (most common case)
  if (nFile.includes(nSlug)) return true;
  // Reverse: filename stem (first hyphen-separated token, before version numbers)
  // contained in slug, catches "moreoverlays" inside "moreoverlaysupdated"
  // Split on hyphens, underscores, and spaces to isolate the stem (e.g. "RCT" from "RCT Trainers+ [1.6] v2.1.zip")
  const stem = norm(filename.replace(/\.(jar|zip)$/i, '').split(/[-_ ]/)[0]);
  if (stem.length >= 6 && nSlug.includes(stem)) return true;
  // Slug starts with the stem abbreviation (e.g. "rct" → "rcttrainertexturesplus")
  if (stem.length >= 3 && nSlug.startsWith(stem)) return true;
  // Acronym: stem is a prefix of slug word initials
  // catches "bwncr" → "bad-wither-no-cookie-reloaded"
  const words = slug.split(/[-_\s]+/).filter(Boolean);
  if (words.length >= 3) {
    const acronym = words.map((w) => w[0]).join('').toLowerCase();
    if (stem.length >= 3 && acronym.startsWith(stem)) return true;
  }
  return false;
}

export default function ModsTab({ serverId }: { serverId: string }) {
  const [mods, setMods] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [localSearch, setLocalSearch] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [cfEnabled, setCfEnabled] = useState(false);

  const [view, setView] = useState<View>('installed');
  const [mrQuery, setMrQuery] = useState('');
  const [mrResults, setMrResults] = useState<ModrinthHit[]>([]);
  const [mrTotal, setMrTotal] = useState(0);
  const [mrPage, setMrPage] = useState(0);
  const [mrLoading, setMrLoading] = useState(false);
  const [mrError, setMrError] = useState('');
  const [installNote, setInstallNote] = useState('');
  const [neededPort, setNeededPort] = useState<ExtraPort>();
  const [installing, setInstalling] = useState<string | null>(null);
  const [installedMrIds, setInstalledMrIds] = useState<Set<string>>(new Set());
  const [mrIdsLoaded, setMrIdsLoaded] = useState(false);

  const [cfQuery, setCfQuery] = useState('');
  const [cfResults, setCfResults] = useState<CfHit[]>([]);
  const [cfTotal, setCfTotal] = useState(0);
  const [cfPage, setCfPage] = useState(0);
  const [cfLoading, setCfLoading] = useState(false);
  const [cfError, setCfError] = useState('');
  const [cfInstalling, setCfInstalling] = useState<number | null>(null);
  const [installedCfIds, setInstalledCfIds] = useState<Set<number>>(new Set());
  const [cfIdsLoaded, setCfIdsLoaded] = useState(false);

  const [confirmRemovePath, setConfirmRemovePath] = useState<string | null>(null);
  const [missingMods, setMissingMods] = useState<MissingMod[]>([]);
  const [missingLoading, setMissingLoading] = useState(false);
  const [autoInstalling, setAutoInstalling] = useState<Map<number, 'loading' | 'done' | 'notfound' | 'error'>>(new Map());
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadToast, setUploadToast] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);

  const server = useServersStore((s) => s.servers.find((sv) => sv.id === serverId));
  const notice = server && view !== 'installed' ? getModBrowserNotice(view === 'curseforge' ? view : 'modrinth', server.type) : null;
  const modsDir = ['paper', 'spigot', 'purpur', 'bungeecord', 'velocity'].includes(server?.type ?? '') ? 'plugins' : 'mods';

  useEffect(() => {
    loadInstalled();
    api.get<{ enabled: boolean }>('/curseforge/status')
      .then((d) => setCfEnabled(d.enabled))
      .catch(() => {});
    loadMissingMods();
  }, [serverId]);

  async function loadInstalled() {
    setLoading(true);
    try {
      const data = await api.get<Entry[]>(`/servers/${serverId}/files/mods`);
      setMods(data);
    } catch { /* empty */ }
    setLoading(false);
  }

  async function loadMissingMods() {
    setMissingLoading(true);
    try {
      const data = await api.get<MissingMod[]>(`/servers/${serverId}/files/mods/missing`);
      setMissingMods(data);
    } catch { /* empty */ }
    setMissingLoading(false);
  }

  async function remove(entry: Entry) {
    if (confirmRemovePath !== entry.path) { setConfirmRemovePath(entry.path); return; }
    setConfirmRemovePath(null);
    setUploadError('');
    try {
      await api.delete(`/servers/${serverId}/files`, { path: entry.path });
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : "Couldn't remove the mod");
    }
    loadInstalled();
  }

  async function uploadFileList(files: FileList | File[]) {
    const list = files instanceof FileList ? files : (() => { const dt = new DataTransfer(); files.forEach(f => dt.items.add(f)); return dt.files; })();
    if (list.length === 0) return;
    setUploading(true);
    setUploadError('');
    try {
      await uploadFiles(`/servers/${serverId}/files/upload`, list, { path: modsDir });
      const count = list.length;
      setUploadToast(`Uploaded ${count} file${count !== 1 ? 's' : ''}`);
      setTimeout(() => setUploadToast(null), 3000);
      loadInstalled();
      // Re-check missing mods so resolved ones disappear
      loadMissingMods();
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    }
    setUploading(false);
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) await uploadFileList(e.target.files);
    e.target.value = '';
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDropActive(false);
    const files = Array.from(e.dataTransfer.files).filter(f => /\.(jar|zip)$/i.test(f.name));
    if (files.length > 0) uploadFileList(files);
  }

  async function searchModrinth(query: string, page: number) {
    setMrLoading(true);
    setMrError('');
    try {
      const data = await api.get<{ hits: ModrinthHit[]; total: number }>(
        `/servers/${serverId}/modrinth/search?q=${encodeURIComponent(query)}&offset=${page * PAGE_SIZE}`
      );
      setMrResults(data.hits);
      setMrTotal(data.total);
      setMrPage(page);
    } catch (err: unknown) {
      setMrError(err instanceof Error ? err.message : 'Search failed');
    }
    setMrLoading(false);
  }

  function loadInstalledMrIds() {
    api.get<Record<string, string>>(`/servers/${serverId}/modrinth/installed-ids`)
      .then((ids) => setInstalledMrIds(new Set(Object.keys(ids))))
      .catch(() => {});
  }

  async function installModrinth({ project_id, title }: { project_id: string; title: string }) {
    setInstalling(project_id);
    setMrError('');
    setInstallNote('');
    setNeededPort(undefined);
    try {
      const { alsoInstalled, needsPort, note } = await api.post<{ alsoInstalled: string[]; needsPort?: ExtraPort; note?: string }>(`/servers/${serverId}/modrinth/projects/${project_id}/install`);
      setInstallNote(`${title} is installed${alsoInstalled.length > 0 ? `, along with ${alsoInstalled.join(' and ')}, which it needs` : ''}. Restart the server to use it.${note ? ` ${note}` : ''}`);
      setNeededPort(needsPort);
      setInstalledMrIds((prev) => new Set(prev).add(project_id));
      loadInstalled();
      loadInstalledMrIds();
    } catch (err: unknown) {
      setMrError(err instanceof Error ? err.message : 'Install failed');
    }
    setInstalling(null);
  }

  function openModrinth(next: 'suggested' | 'modrinth') {
    setView(next);
    setMrError('');
    setInstallNote('');
    setNeededPort(undefined);
    if (next === 'modrinth' && !mrResults.length) searchModrinth('', 0);
    if (mrIdsLoaded) return;
    setMrIdsLoaded(true);
    loadInstalledMrIds();
  }

  async function searchCurseForge(query: string, page: number) {
    setCfLoading(true);
    setCfError('');
    try {
      const data = await api.get<{ hits: CfHit[]; total: number }>(
        `/servers/${serverId}/curseforge/search?q=${encodeURIComponent(query)}&offset=${page * PAGE_SIZE}`
      );
      setCfResults(data.hits);
      setCfTotal(data.total);
      setCfPage(page);
    } catch (err: unknown) {
      setCfError(err instanceof Error ? err.message : 'Search failed');
    }
    setCfLoading(false);
  }

  async function installCurseForge(hit: CfHit) {
    setCfInstalling(hit.id);
    setCfError('');
    try {
      const files = await api.get<CfFile[]>(`/servers/${serverId}/curseforge/versions/${hit.id}`);
      if (!files.length) throw new Error('No compatible version found');
      const latest = files[0];
      if (!latest.downloadUrl) throw new Error('The author blocks direct downloads. Get it from CurseForge.');
      await api.post(`/servers/${serverId}/curseforge/install`, { fileUrl: latest.downloadUrl, fileName: latest.fileName });
      setInstalledCfIds((prev) => new Set(prev).add(hit.id));
      loadInstalled();
      api.get<Record<number, string>>(`/servers/${serverId}/curseforge/installed-ids`)
        .then((data) => setInstalledCfIds(new Set(Object.keys(data).map(Number))))
        .catch(() => {});
    } catch (err: unknown) {
      setCfError(err instanceof Error ? err.message : 'Install failed');
    }
    setCfInstalling(null);
  }

  const mrTotalPages = Math.ceil(mrTotal / PAGE_SIZE);
  const cfTotalPages = Math.ceil(cfTotal / PAGE_SIZE);

  const filteredMods = mods.filter(m => !localSearch || m.name.toLowerCase().includes(localSearch.toLowerCase()));

  async function autoInstall(mod: MissingMod) {
    setAutoInstalling((m) => new Map(m).set(mod.projectId, 'loading'));
    try {
      await api.post(`/servers/${serverId}/modrinth/resolve-missing`, { name: mod.name });
      setAutoInstalling((m) => new Map(m).set(mod.projectId, 'done'));
      // Refresh installed list so the new file appears
      loadInstalled();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setAutoInstalling((m) => new Map(m).set(mod.projectId, msg.includes('not found') || msg.includes('No compatible') ? 'notfound' : 'error'));
    }
  }

  async function searchInCF(name: string) {
    setView('curseforge');
    setCfQuery(name);
    searchCurseForge(name, 0);
    if (!cfIdsLoaded) {
      setCfIdsLoaded(true);
      api.get<Record<number, string>>(`/servers/${serverId}/curseforge/installed-ids`)
        .then((d) => setInstalledCfIds(new Set(Object.keys(d).map(Number))))
        .catch(() => {});
    }
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Tab bar */}
      <div className="flex flex-shrink-0 items-center gap-1 border-b border-mc-border bg-mc-panel/30 md:px-3">
        <ScrollableTabs label="Mod sources" activeKey={view}>
        <button
          onClick={() => setView('installed')}
          aria-current={view === 'installed' || undefined}
          className={`flex items-center gap-1.5 px-3 py-2.5 text-xs rounded-t border-b-2 max-md:min-h-[44px] transition-colors whitespace-nowrap flex-shrink-0 -mb-px ${
            view === 'installed' ? 'border-mc-green text-mc-green bg-mc-green/5' : 'border-transparent text-mc-muted hover:text-gray-300'
          }`}
        >
          <Package size={12} />
          Installed
          <span className={`min-w-[18px] text-center text-xs px-1 rounded ${view === 'installed' ? 'bg-mc-green/20 text-mc-green' : 'bg-mc-dark text-mc-muted'}`}>
            {mods.length}
          </span>
        </button>

        <button
          onClick={() => openModrinth('suggested')}
          aria-current={view === 'suggested' || undefined}
          className={`flex items-center gap-1.5 px-3 py-2.5 text-xs rounded-t border-b-2 max-md:min-h-[44px] transition-colors whitespace-nowrap flex-shrink-0 -mb-px ${
            view === 'suggested' ? 'border-mc-green text-mc-green bg-mc-green/5' : 'border-transparent text-mc-muted hover:text-gray-300'
          }`}
        >
          <Sparkles size={12} />
          Suggested
        </button>

        <button
          onClick={() => openModrinth('modrinth')}
          aria-current={view === 'modrinth' || undefined}
          className={`flex items-center gap-1.5 px-3 py-2.5 text-xs rounded-t border-b-2 max-md:min-h-[44px] transition-colors whitespace-nowrap flex-shrink-0 -mb-px ${
            view === 'modrinth' ? 'border-mc-green text-mc-green bg-mc-green/5' : 'border-transparent text-mc-muted hover:text-gray-300'
          }`}
        >
          <Search size={12} />
          Modrinth
        </button>

        <button
          onClick={async () => {
            if (!cfEnabled) return;
            setView('curseforge');
            if (!cfResults.length) searchCurseForge('', 0);
            if (!cfIdsLoaded) {
              setCfIdsLoaded(true);
              api.get<Record<number, string>>(`/servers/${serverId}/curseforge/installed-ids`)
                .then((d) => setInstalledCfIds(new Set(Object.keys(d).map(Number))))
                .catch(() => {});
            }
          }}
          title={!cfEnabled ? 'Needs a CurseForge API key. Add it in Settings.' : undefined}
          aria-current={view === 'curseforge' || undefined}
          className={`flex items-center gap-1.5 px-3 py-2.5 text-xs rounded-t border-b-2 max-md:min-h-[44px] transition-colors whitespace-nowrap flex-shrink-0 -mb-px ${
            view === 'curseforge'
              ? 'border-mc-green text-mc-green bg-mc-green/5'
              : !cfEnabled
                ? 'border-transparent text-mc-muted/40 cursor-not-allowed'
                : 'border-transparent text-mc-muted hover:text-gray-300'
          }`}
        >
          <Search size={12} />
          CurseForge
          {!cfEnabled && <Lock size={10} className="text-mc-muted/40" />}
        </button>

        </ScrollableTabs>
        <div className="flex flex-shrink-0 items-center gap-1">
          <input ref={fileRef} type="file" multiple accept=".jar,.zip" className="hidden" onChange={onUpload} />
          <button onClick={() => fileRef.current?.click()} aria-label="Upload .jar or .zip" className="btn-ghost text-xs" disabled={uploading}>
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            <span className="hidden md:inline">{uploading ? 'Uploading…' : 'Upload .jar/.zip'}</span>
          </button>
        </div>
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {/* Installed mods */}
        {view === 'installed' && (
          <>
            {uploadError && (
              <div className="bg-red-900/30 border border-red-700/50 text-red-400 rounded-lg px-3 py-2 text-sm">
                {uploadError}
              </div>
            )}
            {uploadToast && (
              <div className="bg-mc-green/10 border border-mc-green/30 text-mc-green rounded-lg px-3 py-2 text-sm">
                {uploadToast}
              </div>
            )}

            {(() => {
              const needsDownload = missingMods.filter(
                (mod) => !mods.some((m) => slugMatchesFilename(m.name, mod.slug))
              );
              if (needsDownload.length === 0) return null;
              return (
                <div className="border border-orange-700/40 bg-orange-900/15 rounded-lg overflow-hidden">
                  <div className="flex items-center gap-2 px-3 py-2.5 border-b border-orange-700/30">
                    <AlertTriangle size={13} className="text-orange-400 flex-shrink-0" />
                    <span className="text-sm font-medium text-orange-300">
                      {needsDownload.length} mod{needsDownload.length !== 1 ? 's' : ''} require manual download
                    </span>
                    <span className="text-xs text-orange-400/70 ml-1">Author blocks downloads</span>
                    <div className="ml-auto flex items-center gap-2">
                      <button
                        onClick={() => needsDownload.filter((m) => !autoInstalling.get(m.projectId)).forEach((mod) => autoInstall(mod))}
                        disabled={needsDownload.every((m) => autoInstalling.get(m.projectId) === 'done' || autoInstalling.get(m.projectId) === 'loading')}
                        className="text-xs px-2 py-1 rounded text-mc-green hover:bg-mc-green/10 border border-mc-green/30 hover:border-mc-green/50 flex items-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Auto-install all via Modrinth"
                      >
                        <Download size={11} />
                        Install All
                      </button>
                      <button
                        onClick={loadMissingMods}
                        disabled={missingLoading}
                        className="text-orange-400/60 hover:text-orange-300 transition-colors p-0.5"
                        title="Refresh"
                      >
                        <RefreshCw size={11} className={missingLoading ? 'animate-spin' : ''} />
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-orange-700/20">
                    {needsDownload.map((mod) => {
                      const status = autoInstalling.get(mod.projectId);
                      return (
                        <div key={mod.projectId} className="flex items-center gap-3 px-3 py-2">
                          <Package size={13} className={`flex-shrink-0 ${status === 'done' ? 'text-mc-green/60' : 'text-orange-400/60'}`} />
                          <span className="text-sm text-gray-300 flex-1 min-w-0 truncate">{mod.name}</span>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {status === 'done' ? (
                              <span className="text-xs text-mc-green font-mono">Installed</span>
                            ) : status === 'notfound' ? (
                              <>
                                <span className="text-xs text-mc-muted font-mono">Not on Modrinth:</span>
                                <a
                                  href={`https://www.curseforge.com/minecraft/mc-mods/${mod.slug}/files/${mod.fileId}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs px-2 py-1 rounded text-orange-300 hover:bg-orange-500/15 border border-orange-700/50 hover:border-orange-600/60 flex items-center gap-1 transition-colors"
                                >
                                  <ExternalLink size={11} />
                                  Download
                                </a>
                              </>
                            ) : status === 'error' ? (
                              <>
                                <span className="text-xs text-red-400 font-mono">Failed</span>
                                <button
                                  onClick={() => autoInstall(mod)}
                                  className="text-xs px-2 py-1 rounded text-mc-muted hover:text-gray-200 border border-mc-border flex items-center gap-1 transition-colors"
                                >
                                  Retry
                                </button>
                              </>
                            ) : status === 'loading' ? (
                              <span className="flex items-center gap-1 text-xs text-mc-muted">
                                <Loader2 size={11} className="animate-spin" />
                                Installing…
                              </span>
                            ) : (
                              <button
                                onClick={() => autoInstall(mod)}
                                className="text-xs px-2 py-1 rounded text-mc-green hover:bg-mc-green/10 border border-mc-green/30 hover:border-mc-green/50 flex items-center gap-1 transition-colors"
                              >
                                <Download size={11} />
                                Install
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Drop zone for manually downloaded files */}
                  {(() => {
                    const notFound = needsDownload.filter((m) => autoInstalling.get(m.projectId) === 'notfound');
                    if (notFound.length === 0) return null;
                    return (
                      <div
                        className={`border-t border-orange-700/30 px-3 py-3 transition-colors ${dropActive ? 'bg-orange-500/10' : ''}`}
                        onDragOver={(e) => { e.preventDefault(); setDropActive(true); }}
                        onDragEnter={(e) => { e.preventDefault(); setDropActive(true); }}
                        onDragLeave={() => setDropActive(false)}
                        onDrop={onDrop}
                      >
                        <div className={`border-2 border-dashed rounded-lg px-4 py-3 flex flex-col items-center gap-2 transition-colors ${dropActive ? 'border-orange-400/60 bg-orange-500/10' : 'border-orange-700/40'}`}>
                          <div className="flex items-center gap-2 text-xs text-orange-300/80">
                            <Upload size={13} />
                            <span>Drop .jar or .zip files here</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => notFound.forEach((mod) => window.open(`https://www.curseforge.com/minecraft/mc-mods/${mod.slug}/files/${mod.fileId}`, '_blank'))}
                              className="text-xs px-2 py-1 rounded text-orange-300 hover:bg-orange-500/15 border border-orange-700/50 hover:border-orange-600/60 flex items-center gap-1 transition-colors"
                            >
                              <ExternalLink size={11} />
                              Open All Download Pages
                            </button>
                            <span className="text-xs text-mc-muted">or</span>
                            <label className="text-xs px-2 py-1 rounded text-mc-muted hover:text-gray-200 border border-mc-border hover:border-mc-border/80 flex items-center gap-1 transition-colors cursor-pointer">
                              <Upload size={11} />
                              Browse Files
                              <input type="file" multiple accept=".jar,.zip" className="hidden" onChange={onUpload} />
                            </label>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {mods.length > 0 && (
              <div className="flex items-center gap-2 bg-mc-dark border border-mc-border rounded-lg px-3 py-2">
                <Search size={13} className="text-mc-muted flex-shrink-0" />
                <input
                  type="text"
                  placeholder="Filter installed mods…"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  className="bg-transparent text-sm text-gray-300 placeholder-mc-muted outline-none flex-1"
                />
                {localSearch && (
                  <span className="text-xs text-mc-muted">{filteredMods.length}/{mods.length}</span>
                )}
              </div>
            )}
            {loading ? (
              <div className="flex items-center justify-center py-12 gap-2 text-mc-muted">
                <Loader2 size={16} className="animate-spin" />
                <span className="text-sm">Loading…</span>
              </div>
            ) : mods.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Package size={36} className="text-mc-muted opacity-30 mb-3" />
                <p className="text-sm text-mc-muted">No mods or plugins installed</p>
                <p className="text-xs text-mc-muted/60 mt-1">Upload a .jar or see Suggested</p>
              </div>
            ) : filteredMods.length === 0 ? (
              <div className="card p-6 text-center text-mc-muted text-sm">No mods match your filter</div>
            ) : (
              <div className="card overflow-hidden">
                <table className="phone-rows w-full text-sm">
                  <thead className="text-xs text-mc-muted border-b border-mc-border bg-mc-panel/60">
                    <tr>
                      <th className="text-left px-4 py-2.5">Name</th>
                      <th className="text-right px-4 py-2.5 hidden sm:table-cell">Version</th>
                      <th className="text-right px-4 py-2.5 hidden md:table-cell">Updated</th>
                      <th className="text-right px-4 py-2.5">Size</th>
                      <th className="px-4 py-2.5 w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMods.map((mod) => (
                      <tr key={mod.path} className="border-b border-mc-border/40 hover:bg-mc-panel/40 transition-colors">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <Package size={13} className="text-mc-muted flex-shrink-0" />
                            <span className="font-mono text-xs text-gray-200 md:max-w-64 md:truncate">{mod.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right text-mc-muted text-xs font-mono hidden sm:table-cell">
                          {parseVersion(mod.name) || <span className="opacity-40">—</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right text-mc-muted text-xs hidden md:table-cell" title={new Date(mod.mtime).toLocaleString()}>
                          {fmtRelative(mod.mtime)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-mc-muted text-xs">{fmtSize(mod.size)}</td>
                        <td className="px-4 py-2.5 text-right">
                          {confirmRemovePath === mod.path ? (
                            <div className="flex items-center gap-1 justify-end">
                              <button onClick={() => remove(mod)} className="text-xs text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded border border-red-700/50 hover:bg-red-900/30 transition-colors">
                                Remove?
                              </button>
                              <button aria-label="Cancel" onClick={() => setConfirmRemovePath(null)} className="p-1 text-mc-muted hover:text-gray-300 transition-colors">
                                <X size={11} />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => remove(mod)}
                              className="p-1 rounded hover:bg-red-900/30 text-mc-muted hover:text-red-400 transition-colors"
                              title="Remove mod"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* Modrinth browser */}
        {notice && (
          <div className="flex items-start gap-3 rounded-lg border border-mc-border bg-mc-panel px-4 py-3 text-sm text-gray-300">
            <AlertTriangle size={16} className="mt-0.5 flex-shrink-0 text-yellow-400" aria-hidden />
            <p>{notice}</p>
          </div>
        )}

        {installNote && (view === 'suggested' || view === 'modrinth') && (
          <p role="status" className="rounded-lg border border-mc-green/30 bg-mc-green/10 px-3 py-2 text-sm text-gray-200">{installNote}</p>
        )}
        {neededPort && (view === 'suggested' || view === 'modrinth') && <OpenPort key={neededPort.port} serverId={serverId} needed={neededPort} />}

        {view === 'suggested' && !notice && (
          <>
            {mrError && <p role="alert" className="bg-red-900/30 border border-red-700/50 text-red-400 rounded-lg px-3 py-2 text-sm">{mrError}</p>}
            <SuggestedMods serverId={serverId} installedIds={installedMrIds} installing={installing} onInstall={installModrinth} />
          </>
        )}

        {view === 'modrinth' && !notice && (
          <>
            <form onSubmit={(e) => { e.preventDefault(); searchModrinth(mrQuery, 0); }} className="flex gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-mc-muted pointer-events-none" />
                <input className="input pl-9 w-full" placeholder="Search Modrinth mods…" value={mrQuery} onChange={(e) => setMrQuery(e.target.value)} />
              </div>
              <button type="submit" className="btn-primary text-sm" disabled={mrLoading}>
                {mrLoading ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />} Search
              </button>
            </form>
            <div className="text-xs text-yellow-400/70 bg-yellow-900/15 border border-yellow-800/30 rounded-lg px-3 py-2">
              Players need most mods too, except server-only ones.
            </div>
            {mrError && <div className="bg-red-900/30 border border-red-700/50 text-red-400 rounded-lg px-3 py-2 text-sm">{mrError}</div>}
            <ModResults
              results={mrResults}
              loading={mrLoading}
              installedIds={installedMrIds}
              installing={installing}
              onInstall={(hit) => installModrinth(hit as ModrinthHit)}
              getId={(h) => (h as ModrinthHit).project_id}
              getSlug={(h) => (h as ModrinthHit).slug}
              getTitle={(h) => (h as ModrinthHit).title}
              getDesc={(h) => (h as ModrinthHit).description}
              getIcon={(h) => (h as ModrinthHit).icon_url}
              getDownloads={(h) => (h as ModrinthHit).downloads}
              getLinkHref={(h) => `https://modrinth.com/mod/${(h as ModrinthHit).slug}`}
              getDownloadAvailable={() => true}
              getNeedsPlayers={(h) => modsDir === 'mods' && (h as ModrinthHit).client_side === 'required'}
              total={mrTotal}
              page={mrPage}
              totalPages={mrTotalPages}
              onPage={(p) => searchModrinth(mrQuery, p)}
              hasFailed={mrError !== ''}
            />
          </>
        )}

        {/* CurseForge browser */}
        {view === 'curseforge' && !notice && (
          <>
            <form onSubmit={(e) => { e.preventDefault(); searchCurseForge(cfQuery, 0); }} className="flex gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-mc-muted pointer-events-none" />
                <input className="input pl-9 w-full" placeholder="Search CurseForge mods…" value={cfQuery} onChange={(e) => setCfQuery(e.target.value)} />
              </div>
              <button type="submit" className="btn-primary text-sm" disabled={cfLoading}>
                {cfLoading ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />} Search
              </button>
            </form>
            <div className="text-xs text-yellow-400/70 bg-yellow-900/15 border border-yellow-800/30 rounded-lg px-3 py-2">
              Players need most mods too, except server-only ones.
            </div>
            {cfError && <div className="bg-red-900/30 border border-red-700/50 text-red-400 rounded-lg px-3 py-2 text-sm">{cfError}</div>}
            <ModResults
              results={cfResults}
              loading={cfLoading}
              installedIds={installedCfIds}
              installing={cfInstalling !== null ? String(cfInstalling) : null}
              onInstall={(hit) => installCurseForge(hit as CfHit)}
              getId={(h) => String((h as CfHit).id)}
              getSlug={(h) => String((h as CfHit).id)}
              getTitle={(h) => (h as CfHit).name}
              getDesc={(h) => (h as CfHit).summary}
              getIcon={(h) => (h as CfHit).logo?.url}
              getDownloads={(h) => (h as CfHit).downloadCount}
              getLinkHref={(h) => (h as CfHit).links?.websiteUrl ?? `https://www.curseforge.com/minecraft/mc-mods/${(h as CfHit).id}`}
              getDownloadAvailable={(h) => (h as CfHit).allowModDistribution !== false}
              total={cfTotal}
              page={cfPage}
              totalPages={cfTotalPages}
              onPage={(p) => searchCurseForge(cfQuery, p)}
              hasFailed={cfError !== ''}
            />
          </>
        )}
      </div>
    </div>
  );
}
