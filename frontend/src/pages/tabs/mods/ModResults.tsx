import { ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, Package, Search } from 'lucide-react';
import { imgProxy } from '../../../api/client';

function fmtDownloads(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

interface ModResultsProps {
  results: unknown[];
  loading: boolean;
  installedIds: Set<string | number>;
  installing: string | null;
  onInstall: (hit: unknown) => void;
  getId: (h: unknown) => string;
  getSlug: (h: unknown) => string;
  getTitle: (h: unknown) => string;
  getDesc: (h: unknown) => string;
  getIcon: (h: unknown) => string | undefined;
  getDownloads: (h: unknown) => number;
  getLinkHref: (h: unknown) => string;
  getDownloadAvailable: (h: unknown) => boolean;
  total: number;
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
  hasFailed: boolean;
  getNeedsPlayers?: (h: unknown) => boolean; // Whether players must install it as well.
}

export function ModResults({
  results, loading, installedIds, installing,
  onInstall, getId, getTitle, getDesc, getIcon, getDownloads, getLinkHref, getDownloadAvailable,
  total, page, totalPages, onPage, hasFailed, getNeedsPlayers,
}: ModResultsProps) {
  if (loading && !results.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-2 text-mc-muted">
        <Loader2 size={24} className="animate-spin" />
        <span className="text-sm">Searching…</span>
      </div>
    );
  }
  if (!results.length && !loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Search size={36} className="text-mc-muted opacity-30 mb-3" />
        <p className="text-sm text-gray-400">{hasFailed ? 'The search did not work. Try again.' : 'Nothing found for this Minecraft version and server type'}</p>
      </div>
    );
  }
  return (
    <>
      {total > 0 && (
        <div className="text-xs text-mc-muted px-1">
          {total.toLocaleString()} results
        </div>
      )}
      <div className="space-y-2">
        {results.map((hit) => {
          const id = getId(hit);
          const isInstalled = installedIds.has(id) || installedIds.has(Number(id));
          const isInstalling = installing === id;
          const canDownload = getDownloadAvailable(hit);
          return (
            <div key={id} className={`card p-3.5 flex flex-wrap items-start gap-3 transition-colors md:flex-nowrap ${isInstalled ? 'border-mc-green/30 bg-mc-green/5' : 'hover:bg-mc-panel/40'}`}>
              {getIcon(hit) ? (
                <img src={imgProxy(getIcon(hit))} alt="" className="w-10 h-10 rounded-lg flex-shrink-0 object-cover" />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-mc-dark border border-mc-border flex items-center justify-center flex-shrink-0">
                  <Package size={18} className="text-mc-muted" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm text-gray-200">{getTitle(hit)}</span>
                  {isInstalled && (
                    <span className="text-xs bg-mc-green/20 text-mc-green border border-mc-green/30 px-1.5 py-0.5 rounded">
                      ✓ Installed
                    </span>
                  )}
                  {getNeedsPlayers?.(hit) && (
                    <span className="rounded border border-yellow-700/60 bg-yellow-900/20 px-1.5 py-0.5 text-xs text-yellow-300">Players need it too</span>
                  )}
                </div>
                <p className="text-xs text-mc-muted mt-0.5 line-clamp-2">{getDesc(hit)}</p>
                <div className="flex items-center gap-3 mt-1.5">
                  <span className="text-xs text-mc-muted flex items-center gap-1">
                    <Download size={10} className="text-mc-muted/60" />
                    {fmtDownloads(getDownloads(hit))}
                  </span>
                </div>
              </div>
              <div className="flex flex-shrink-0 items-center justify-end gap-1.5 max-md:w-full">
                <a href={getLinkHref(hit)} target="_blank" rel="noreferrer" className="btn-ghost p-1.5 text-xs" title="View page">
                  <ExternalLink size={13} />
                </a>
                {canDownload ? (
                  <button
                    className={`text-xs px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors ${
                      isInstalled
                        ? 'bg-mc-green/20 text-mc-green border border-mc-green/30 cursor-default'
                        : 'btn-primary'
                    }`}
                    disabled={!!installing || isInstalled}
                    onClick={() => !isInstalled && onInstall(hit)}
                  >
                    {isInstalling ? <><Loader2 size={12} className="animate-spin" /> Installing…</>
                      : isInstalled ? <>✓ Installed</>
                      : <><Download size={12} /> Install</>}
                  </button>
                ) : (
                  <a href={getLinkHref(hit)} target="_blank" rel="noreferrer" className="text-xs px-3 py-1.5 rounded btn-ghost flex items-center gap-1.5" title="Third-party download disabled by author">
                    <ExternalLink size={12} /> CurseForge
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button className="btn-ghost p-1.5" disabled={page === 0 || loading} onClick={() => onPage(page - 1)} aria-label="Previous page">
            <ChevronLeft size={14} />
          </button>
          <span className="text-xs text-mc-muted">Page {page + 1} of {totalPages}</span>
          <button className="btn-ghost p-1.5" disabled={page >= totalPages - 1 || loading} onClick={() => onPage(page + 1)} aria-label="Next page">
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </>
  );
}
