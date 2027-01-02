import { ApiError } from '../errors';
import { SERVER_LOADER_MAP, sortByLoader } from '../utils/modrinthLoaders';

const API = 'https://api.modrinth.com/v2';
const ANSWER_WITHIN_MS = 15_000;
export const MODRINTH_HEADERS = { 'User-Agent': 'Spawnpoint/1.0 (self-hosted MC manager)' };

export interface ModrinthProject {
  id: string;
  slug: string;
  title: string;
  icon_url: string | null;
  downloads: number;
  client_side: string;
  loaders: string[];
  game_versions: string[];
}

export interface ModrinthVersion {
  project_id: string;
  version_type: string;
  loaders: string[];
  game_versions: string[];
  files: { url: string; filename: string; primary: boolean; hashes: { sha1: string } }[];
  dependencies: { project_id: string | null; dependency_type: string }[];
}

async function get<T>(path: string, query: Record<string, string[]>): Promise<T> {
  const params = new URLSearchParams(Object.fromEntries(Object.entries(query).map(([key, list]) => [key, JSON.stringify(list)])));
  const res = await fetch(`${API}${path}?${params}`, { headers: MODRINTH_HEADERS, signal: AbortSignal.timeout(ANSWER_WITHIN_MS) });
  if (!res.ok) throw new ApiError(`Modrinth didn't answer (${res.status}). Try again in a moment.`, 502);
  return await res.json() as T;
}

export const getProjects = (ids: string[]) => get<ModrinthProject[]>('/projects', { ids });

/** Newest first, whether finished or beta. Some projects only publish betas. */
export const getNewestVersions = (projectId: string, loaders: string[], mcVersion?: string) => (
  get<ModrinthVersion[]>(`/project/${projectId}/version`, { loaders, ...(mcVersion ? { game_versions: [mcVersion] } : {}) })
);

/** Versions of a project that run on this server, best match first. */
export async function getMatchingVersions(projectId: string, serverType: string, mcVersion: string): Promise<ModrinthVersion[]> {
  if (!/^\w+$/.test(projectId)) throw new ApiError("That isn't a Modrinth project", 400); // It becomes part of an address.
  const { loaders } = SERVER_LOADER_MAP[serverType];
  return sortByLoader(await get<ModrinthVersion[]>(`/project/${projectId}/version`, { loaders, game_versions: [mcVersion] }), loaders);
}
