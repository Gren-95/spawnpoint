import { SERVER_MOD_PICKS, type ModPurpose, type ServerModPick } from './serverModPicks';
import { SERVER_LOADER_MAP } from '../utils/modrinthLoaders';
import { getMatchingVersions, getProjects, type ModrinthProject } from './ModrinthClient';

const CACHE_MS = 60 * 60 * 1000;

export interface ModSuggestion {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  icon_url: string | null;
  downloads: number;
  client_side: string;
  purpose: ModPurpose;
}

const cache = new Map<string, { until: number; suggestions: Promise<ModSuggestion[]> }>();

const describe = ({ purpose, summary }: ServerModPick, { id, slug, title, icon_url, downloads, client_side }: ModrinthProject): ModSuggestion =>
  ({ project_id: id, slug, title, description: summary, icon_url, downloads, client_side, purpose });

async function findSuggestions(serverType: string, mcVersion: string): Promise<ModSuggestion[]> {
  const { loaders } = SERVER_LOADER_MAP[serverType];
  const picks = SERVER_MOD_PICKS.filter(({ onlyOn }) => !onlyOn || onlyOn.includes(serverType));
  const projects = new Map((await getProjects(picks.map(({ projectId }) => projectId))).map((project) => [project.id, project]));
  const checked = await Promise.all(picks.map(async (pick) => {
    const project = projects.get(pick.projectId);
    if (!project?.game_versions.includes(mcVersion) || !loaders.some((loader) => project.loaders.includes(loader))) return [];
    // The lists above can match while no single file has both this loader and this version.
    const versions = await getMatchingVersions(project.id, serverType, mcVersion);
    return versions.length > 0 ? [describe(pick, project)] : [];
  }));
  return checked.flat();
}

export function getModSuggestions(serverType: string, mcVersion: string): Promise<ModSuggestion[]> {
  if (!SERVER_LOADER_MAP[serverType]) return Promise.resolve([]);
  const key = `${serverType} ${mcVersion}`;
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.suggestions;
  const suggestions = findSuggestions(serverType, mcVersion);
  cache.set(key, { until: Date.now() + CACHE_MS, suggestions });
  suggestions.catch(() => cache.delete(key));
  return suggestions;
}
