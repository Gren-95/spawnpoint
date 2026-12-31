import type { ServerConfig } from '../types';
import { ApiError } from '../errors';
import { cfGet } from './CurseForgeClient';

export interface ModpackChangelog {
  format: 'markdown' | 'html';
  text: string; // Written by the pack's author. Never insert it into a page as HTML.
  pageUrl: string;
}

async function fromModrinth(projectId: string, versionId: string): Promise<ModpackChangelog> {
  const res = await fetch(`https://api.modrinth.com/v2/version/${versionId}`, { headers: { 'User-Agent': 'Spawnpoint/1.0 (self-hosted MC manager)' } });
  if (res.status === 404) throw new ApiError('Modrinth does not know this version', 404);
  if (!res.ok) throw new Error(`Modrinth API error: ${res.status}`);
  const version = await res.json() as { changelog: string | null };
  return { format: 'markdown', text: version.changelog ?? '', pageUrl: `https://modrinth.com/modpack/${projectId}/version/${versionId}` };
}

async function fromCurseForge(projectId: string, fileId: string): Promise<ModpackChangelog> {
  const [changelog, pack] = await Promise.all([
    cfGet<{ data: string }>(`/mods/${projectId}/files/${fileId}/changelog`),
    cfGet<{ data: { links: { websiteUrl: string } } }>(`/mods/${projectId}`),
  ]);
  return { format: 'html', text: changelog.data, pageUrl: `${pack.data.links.websiteUrl}/files/${fileId}` };
}

export function getModpackChangelog({ modpackSource, modpackProjectId }: ServerConfig, versionId: string): Promise<ModpackChangelog> {
  if (!modpackSource || !modpackProjectId) throw new ApiError('This server has no tracked modpack source', 400);
  if (!/^\w+$/.test(versionId)) throw new ApiError('That is not a version', 400); // It becomes part of an address.
  return modpackSource === 'modrinth' ? fromModrinth(modpackProjectId, versionId) : fromCurseForge(modpackProjectId, versionId);
}
