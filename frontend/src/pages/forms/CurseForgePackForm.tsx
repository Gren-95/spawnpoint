import { useState, useEffect, useRef } from 'react';
import type { NewServerDefaults } from '../../api/settings';
import { Search, Package, Download, ExternalLink, ChevronLeft, ChevronRight, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, imgProxy } from '../../api/client';
import { useJobStore } from '../../stores/jobStore';
import type { JobRecord } from '../../stores/jobStore';
import { JAVA_VERSIONS, MODPACK_MEMORY_MB, fmtDownloads, BackButton } from './shared';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';

interface CfPackHit {
  id: number;
  name: string;
  summary: string;
  downloadCount: number;
  logo?: { url: string };
  links?: { websiteUrl: string };
  latestFilesIndexes: { fileId: number; gameVersion: string; filename: string; releaseType: number }[];
}

interface CfPackFile {
  id: number;
  displayName: string;
  fileName: string;
  downloadUrl: string | null;
  gameVersions: string[];
  releaseType: number; // 1=release, 2=beta, 3=alpha
}

const RELEASE_LABEL: Record<number, string> = { 1: 'Release', 2: 'Beta', 3: 'Alpha' };

const CF_PACK_PAGE_SIZE = 20;

export function CurseForgePackForm({ defaults, onBack, onDone }: { defaults: NewServerDefaults; onBack: () => void; onDone: (id: string) => void }) {
  const [step, setStep] = useState<'search' | 'configure'>('search');
  const upsertJob = useJobStore((s) => s.upsertJob);
  const jobs = useJobStore((s) => s.jobs);

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<CfPackHit[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [selectedPack, setSelectedPack] = useState<CfPackHit | null>(null);
  const [files, setFiles] = useState<CfPackFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [port, setPort] = useState(defaults.port);
  const [memoryMb, setMemoryMb] = useState(Math.max(defaults.memoryMb, MODPACK_MEMORY_MB));
  const [memoryHint, setMemoryHint] = useState('');
  const [javaVersion, setJavaVersion] = useState(defaults.javaVersion);
  const [jobId, setJobId] = useState<string | null>(null);
  const [installError, setInstallError] = useState('');

  const activeJob: JobRecord | null = jobId ? (jobs.find(j => j.id === jobId) ?? null) : null;

  const totalPages = Math.ceil(total / CF_PACK_PAGE_SIZE);

  // Auto-estimate memory and Java when a file version is selected
  useEffect(() => {
    if (!selectedFileId || !selectedPack) return;
    let cancelled = false;
    setMemoryHint('Estimating…');
    api.get<{ modCount: number; suggestedMemoryMb: number; suggestedJavaVersion: string }>(
      `/curseforge/modpacks/${selectedPack.id}/files/${selectedFileId}/estimate-memory`
    ).then(data => {
      if (cancelled) return;
      setMemoryMb(data.suggestedMemoryMb);
      setJavaVersion(data.suggestedJavaVersion);
      setMemoryHint(`${data.modCount} mods detected → ${data.suggestedMemoryMb} MB, Java ${data.suggestedJavaVersion}`);
    }).catch(() => {
      if (!cancelled) setMemoryHint('');
    });
    return () => { cancelled = true; };
  }, [selectedFileId]);

  async function search(q: string, p: number) {
    setSearching(true);
    setSearchError('');
    try {
      const data = await api.get<{ hits: CfPackHit[]; total: number }>(
        `/curseforge/modpacks/search?q=${encodeURIComponent(q)}&offset=${p * CF_PACK_PAGE_SIZE}`
      );
      setHits(data.hits);
      setTotal(data.total);
      setPage(p);
    } catch (err: unknown) {
      setSearchError(err instanceof Error ? err.message : 'Search failed');
    }
    setSearching(false);
  }

  useEffect(() => { search('', 0); }, []);

  const latestPackId = useRef<number>(undefined);

  async function selectPack(hit: CfPackHit) {
    latestPackId.current = hit.id;
    setSelectedPack(hit);
    setName(hit.name);
    setFilesLoading(true);
    setFiles([]);
    setSelectedFileId(null);
    try {
      const data = await api.get<CfPackFile[]>(`/curseforge/modpacks/versions/${hit.id}`);
      if (latestPackId.current !== hit.id) return; // Another pack was picked meanwhile.
      // Only release files by default, fall back to all
      const releases = data.filter(f => f.releaseType === 1);
      const list = releases.length ? releases : data;
      setFiles(list);
      if (list.length) setSelectedFileId(list[0].id);
    } catch (err: unknown) {
      if (latestPackId.current !== hit.id) return;
      setSearchError(err instanceof Error ? err.message : "Couldn't load the versions");
      setSelectedPack(null);
      setFilesLoading(false);
      return;
    }
    setFilesLoading(false);
    setStep('configure');
  }

  // Navigate when job completes
  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.status === 'done' && activeJob.result?.serverId) {
      onDone(activeJob.result.serverId);
    }
  }, [activeJob?.status]);

  async function install(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPack || !selectedFileId) return;
    const file = files.find(f => f.id === selectedFileId);
    if (!file) return;
    if (!file.downloadUrl) {
      setInstallError("This modpack can't be downloaded directly. Get it from CurseForge and import the .zip.");
      return;
    }

    setInstallError('');
    try {
      const res = await fetch('/api/prism/install-from-curseforge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: selectedPack.id, fileId: selectedFileId, name, port, memoryMb, javaVersion }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message ?? 'Install failed');
      const job = await api.get<JobRecord>(`/jobs/${json.data.jobId}`);
      upsertJob(job);
      setJobId(json.data.jobId);
    } catch (err: unknown) {
      setInstallError(err instanceof Error ? err.message : 'Install failed');
    }
  }

  if (step === 'configure' && selectedPack) {
    return (
      <div className="max-w-2xl p-4 md:p-6">
        <button onClick={() => setStep('search')} className="flex items-center gap-1.5 text-sm text-mc-muted hover:text-gray-200 mb-2 md:mb-6 max-md:min-h-[44px] transition-colors">
          <ChevronLeft size={16} /> Back to search
        </button>
        <h1 className="text-2xl font-bold mb-1">Configure Server</h1>
        <p className="text-mc-muted text-sm mb-6">Installing from CurseForge modpack</p>

        <div className="card p-4 flex items-start gap-3 mb-6">
          {selectedPack.logo?.url ? (
            <img src={imgProxy(selectedPack.logo.url)} alt="" className="w-12 h-12 rounded-sm shrink-0 object-cover" />
          ) : (
            <div className="w-12 h-12 rounded-sm bg-mc-dark flex items-center justify-center shrink-0">
              <Package size={20} className="text-mc-muted" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="font-medium text-gray-200">{selectedPack.name}</div>
            <p className="text-xs text-mc-muted mt-0.5 line-clamp-2">{selectedPack.summary}</p>
          </div>
          {selectedPack.links?.websiteUrl && (
            <a href={selectedPack.links.websiteUrl} target="_blank" rel="noreferrer" className="btn-ghost p-1.5 shrink-0" title="View on CurseForge">
              <ExternalLink size={13} />
            </a>
          )}
        </div>

        <form onSubmit={install} className="space-y-5">
          <div>
            <span className="label">Version</span>
            {filesLoading ? (
              <div className="flex items-center gap-2 text-mc-muted text-sm"><Loader2 size={14} className="animate-spin" /> Loading versions…</div>
            ) : (
              <Select
                label="Pack version" value={selectedFileId ?? 0} onChange={setSelectedFileId}
                options={files.map(f => ({
                  value: f.id,
                  label: f.displayName,
                  hint: `${RELEASE_LABEL[f.releaseType] ?? 'Unknown'}, ${f.gameVersions.join(', ')}${f.downloadUrl ? '' : ' (no direct download)'}`,
                }))}
              />
            )}
          </div>

          <div>
            <label htmlFor="server-name" className="label">Server Name</label>
            <input id="server-name" className="input" value={name} onChange={e => setName(e.target.value)} required />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <span className="label">Port</span>
              <NumberInput label="port" min={1} max={65535} value={port} onChange={port => setPort(port)} />
            </div>
            <div>
              <span className="label">Memory (MB)</span>
              <NumberInput label="memory" min={512} step={512} value={memoryMb} onChange={memory => setMemoryMb(memory)} />
              {memoryHint && <p className="text-xs text-mc-muted mt-1">{memoryHint}</p>}
            </div>
            <div>
              <span className="label">Java Version</span>
              <Select label="Java version" value={javaVersion} options={JAVA_VERSIONS} onChange={version => setJavaVersion(version)} />
            </div>
          </div>

          {activeJob && (
            <div className={`rounded-sm p-4 text-sm border ${activeJob.status === 'failed' ? 'bg-red-950/40 border-red-800/40' : 'bg-mc-green/10 border-mc-green/40'}`}>
              {activeJob.status === 'running' || activeJob.status === 'queued' ? (
                <>
                  <div className="flex items-center gap-2 text-mc-green mb-2">
                    <Loader2 size={14} className="animate-spin" />
                    <span className="font-medium">{activeJob.step}</span>
                  </div>
                  <div className="h-1.5 bg-mc-dark rounded-full overflow-hidden">
                    <div className="h-full bg-mc-green rounded-full transition-all duration-500" style={{ width: `${activeJob.progress}%` }} />
                  </div>
                </>
              ) : activeJob.status === 'done' ? (
                <div className="flex items-center gap-2 text-mc-green">
                  <CheckCircle2 size={14} />
                  <span className="font-medium">Installed. Opening the server…</span>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-red-400">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  <span>{activeJob.error ?? 'Install failed'}</span>
                </div>
              )}
            </div>
          )}

          {installError && <div role="alert" className="bg-red-900/30 border border-red-700 text-red-400 rounded-sm px-3 py-2 text-sm">{installError}</div>}

          <button type="submit" className="btn-primary w-full" disabled={!!activeJob || filesLoading || !selectedFileId}>
            {activeJob && (activeJob.status === 'running' || activeJob.status === 'queued')
              ? <><Loader2 size={14} className="animate-spin" /> Installing…</>
              : <><Download size={14} /> Create Server</>}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-2xl p-4 md:p-6 h-full flex flex-col">
      <BackButton onClick={onBack} />
      <h1 className="text-2xl font-bold mb-1">Browse CurseForge Modpacks</h1>
      <p className="text-mc-muted text-sm mb-4">Creates a server with the modpack's mods.</p>

      <form onSubmit={(e) => { e.preventDefault(); search(query, 0); }} className="flex gap-2 mb-4">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-mc-muted pointer-events-none" />
          <input className="input pl-8 w-full" aria-label="Search modpacks" placeholder="Search modpacks…" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <button type="submit" className="btn-primary text-sm" disabled={searching}>
          {searching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />} Search
        </button>
      </form>

      {searchError && <div role="alert" className="bg-red-900/30 border border-red-700 text-red-400 rounded-sm px-3 py-2 text-sm mb-3">{searchError}</div>}

      <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
        {searching && !hits.length ? (
          <div className="text-center py-12 text-mc-muted text-sm">
            <Loader2 size={24} className="animate-spin mx-auto mb-2" /> Searching…
          </div>
        ) : hits.length === 0 ? (
          <div className="card p-8 text-center text-mc-muted text-sm">No modpacks found</div>
        ) : (
          <>
            {total > 0 && <div className="text-xs text-mc-muted">{total.toLocaleString()} modpacks found</div>}
            {hits.map((hit) => (
              <button
                key={hit.id}
                onClick={() => selectPack(hit)}
                className="card p-4 flex items-start gap-3 w-full text-left hover:border-mc-green/50 transition-colors group"
              >
                {hit.logo?.url ? (
                  <img src={imgProxy(hit.logo.url)} alt="" className="w-10 h-10 rounded-sm shrink-0 object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-sm bg-mc-dark flex items-center justify-center shrink-0">
                    <Package size={18} className="text-mc-muted" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-200 group-hover:text-mc-green transition-colors">{hit.name}</span>
                    <span className="text-xs text-mc-muted flex items-center gap-1"><Download size={10} /> {fmtDownloads(hit.downloadCount)}</span>
                  </div>
                  <p className="text-xs text-mc-muted mt-0.5 line-clamp-2">{hit.summary}</p>
                </div>
                <ChevronRight size={16} className="text-mc-muted group-hover:text-mc-green transition-colors shrink-0 mt-1" />
              </button>
            ))}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <button aria-label="Previous page" className="btn-ghost p-1.5" disabled={page === 0 || searching} onClick={() => search(query, page - 1)}>
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs text-mc-muted">Page {page + 1} of {totalPages}</span>
                <button aria-label="Next page" className="btn-ghost p-1.5" disabled={page >= totalPages - 1 || searching} onClick={() => search(query, page + 1)}>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
