import { useEffect, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { api } from '../../api/client';
import { parseHtmlChangelog, parseMarkdownChangelog, type ChangelogBlock } from '../../utils/parseChangelog';

interface Changelog {
  blocks: ChangelogBlock[];
  pageUrl: string;
}

export function ModpackChangelog({ serverId, versionId }: { serverId: string; versionId: string }) {
  const [changelog, setChangelog] = useState<Changelog>();
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<{ format: 'markdown' | 'html'; text: string; pageUrl: string }>(`/servers/${serverId}/modpack/versions/${versionId}/changelog`)
      .then(({ format, text, pageUrl }) => setChangelog({ blocks: (format === 'html' ? parseHtmlChangelog : parseMarkdownChangelog)(text), pageUrl }))
      .catch(() => setError("Couldn't load the changes. Close this and try again."));
  }, [serverId, versionId]);

  if (error) return <p role="alert" className="text-red-400">{error}</p>;
  if (!changelog) return <p role="status" className="flex items-center gap-2 text-gray-400"><Loader2 size={12} className="animate-spin" aria-hidden /> Loading…</p>;

  return (
    <div className="space-y-1 text-gray-300">
      {changelog.blocks.length === 0 && <p className="text-gray-400">The author didn't write down what changed.</p>}
      {changelog.blocks.map(({ kind, depth, text }, i) => (
        kind === 'heading'
          ? <p key={i} className="pt-2 font-semibold text-gray-100">{text}</p>
          : <p key={i} className="wrap-break-word" style={kind === 'item' ? { paddingLeft: `${depth + 1}rem` } : undefined}>{kind === 'item' && <span className="-ml-3 mr-1 text-mc-green">•</span>}{text}</p>
      ))}
      <a href={changelog.pageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 pt-2 text-mc-green hover:underline">
        Open the version's page <ExternalLink size={12} aria-hidden />
      </a>
    </div>
  );
}
