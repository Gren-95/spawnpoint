import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '../../../api/client';
import { ModResults } from './ModResults';

const PURPOSES = [
  { key: 'moderation', label: 'Banning and cheating' },
  { key: 'permissions', label: 'Ranks' },
  { key: 'protection', label: 'Protection' },
  { key: 'commands', label: 'Commands' },
  { key: 'performance', label: 'Speed' },
  { key: 'chat', label: 'Chat and Discord' },
  { key: 'worlds', label: 'Building and worlds' },
];

interface ModSuggestion {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  icon_url?: string;
  downloads: number;
  purpose: string;
}

interface SuggestedModsProps {
  serverId: string;
  installedIds: Set<string>;
  installing: string | null;
  onInstall: (mod: ModSuggestion) => void;
}

export function SuggestedMods({ serverId, installedIds, installing, onInstall }: SuggestedModsProps) {
  const [suggestions, setSuggestions] = useState<ModSuggestion[]>();
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState(PURPOSES[0].key);

  useEffect(() => {
    api.get<ModSuggestion[]>(`/servers/${serverId}/modrinth/suggestions`).then(setSuggestions).catch((err: Error) => setError(err.message));
  }, [serverId]);

  if (error) return <p role="alert" className="text-sm text-red-400">{error}</p>;
  if (!suggestions) return <p role="status" className="flex items-center gap-2 text-sm text-gray-400"><Loader2 size={14} className="animate-spin" aria-hidden /> Checking what fits this server…</p>;

  const purposes = PURPOSES.filter(({ key }) => suggestions.some(({ purpose }) => purpose === key));
  if (purposes.length === 0) return <p className="text-sm text-gray-400">There are no suggestions for this Minecraft version yet. You can still search in the Modrinth tab.</p>;

  const active = purposes.some(({ key }) => key === chosen) ? chosen : purposes[0].key;
  return (
    <>
      <p className="text-sm text-gray-300">These fit this server, and players do not need to install anything.</p>
      <div role="group" aria-label="Purpose" className="flex flex-wrap gap-2">
        {purposes.map(({ key, label }) => (
          <button
            key={key} type="button" aria-pressed={key === active} onClick={() => setChosen(key)}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${key === active ? 'border-mc-green bg-mc-green/15 text-mc-green' : 'border-mc-border text-gray-300 hover:border-gray-500'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <ModResults
        results={suggestions.filter(({ purpose }) => purpose === active)}
        loading={false} hasFailed={false} total={0} page={0} totalPages={1} onPage={() => {}}
        installedIds={installedIds} installing={installing} onInstall={(mod) => onInstall(mod as ModSuggestion)}
        getId={(mod) => (mod as ModSuggestion).project_id}
        getSlug={(mod) => (mod as ModSuggestion).slug}
        getTitle={(mod) => (mod as ModSuggestion).title}
        getDesc={(mod) => (mod as ModSuggestion).description}
        getIcon={(mod) => (mod as ModSuggestion).icon_url}
        getDownloads={(mod) => (mod as ModSuggestion).downloads}
        getLinkHref={(mod) => `https://modrinth.com/mod/${(mod as ModSuggestion).slug}`}
        getDownloadAvailable={() => true}
      />
    </>
  );
}
