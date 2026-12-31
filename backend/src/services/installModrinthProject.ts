import fs from 'fs';
import path from 'path';
import { SERVERS_DIR } from '../config';
import { SERVER_MOD_PICKS } from './serverModPicks';
import { ApiError } from '../errors';
import type { ExtraPort, ServerConfig } from '../types';
import { getModsDir } from '../utils/getModsDir';
import { SERVER_LOADER_MAP } from '../utils/modrinthLoaders';
import { isSamePort } from '../utils/serverPorts';
import { readPluginJava } from '../utils/readPluginJava';
import { getMatchingVersions, getProjects, MODRINTH_HEADERS, type ModrinthVersion } from './ModrinthClient';

export const FABRIC_API = 'P7dR8mSH';
export const QUILT_FABRIC_API = 'qvIfYCYJ'; // Contains Fabric API, so a server must not have both.
const CDN = 'https://cdn.modrinth.com/';
const MAX_TRIES = 12; // Versions to go back in search of one that runs on the server's Java.

interface ReadyFile {
  version: ModrinthVersion;
  name: string;
  content: Buffer;
}

interface InstallResult {
  alsoInstalled: string[]; // Names of the other projects that had to be installed with it.
  needsPort?: ExtraPort; // Not open yet. Only the owner decides to open it.
  note?: string;
}

const nameOf = async (projectId: string) => (await getProjects([projectId]))[0]?.title ?? projectId;

async function download(version: ModrinthVersion): Promise<ReadyFile> {
  const file = version.files.find(({ primary }) => primary) ?? version.files[0];
  if (!file?.url.startsWith(CDN)) throw new ApiError('Modrinth has no file for this version', 502);
  const res = await fetch(file.url, { headers: MODRINTH_HEADERS });
  if (!res.ok) throw new ApiError(`The download failed (${res.status}). Try again in a moment.`, 502);
  return { version, name: path.basename(file.filename).replace(/[^a-zA-Z0-9._\-]/g, '_'), content: Buffer.from(await res.arrayBuffer()) };
}

/** Plugins can need a newer Java than the server has, which Modrinth does not say. Then an older version may still do. */
async function downloadRunnable(projectId: string, versions: ModrinthVersion[], { type, javaVersion }: ServerConfig): Promise<ReadyFile> {
  if (SERVER_LOADER_MAP[type].projectType !== 'plugin') return download(versions[0]);
  let neededJava = Infinity;
  for (const version of versions.slice(0, MAX_TRIES)) {
    const file = await download(version);
    const java = await readPluginJava(file.content);
    if (java === null || java <= parseInt(javaVersion, 10)) return file;
    neededJava = Math.min(neededJava, java);
  }
  throw new ApiError(`${await nameOf(projectId)} needs Java ${neededJava}, and this server uses Java ${parseInt(javaVersion, 10)}. Change it in Settings.`, 409);
}

/** Quilt has its own Fabric API, but not for every Minecraft version. */
async function chooseFabricApi(mcVersion: string, installedIds: Set<string>): Promise<string> {
  const installed = [QUILT_FABRIC_API, FABRIC_API].find((id) => installedIds.has(id));
  if (installed) return installed;
  return (await getMatchingVersions(QUILT_FABRIC_API, 'quilt', mcVersion)).length > 0 ? QUILT_FABRIC_API : FABRIC_API;
}

/** Downloads the project first, then everything it cannot run without that is not installed yet. */
export async function collectFiles(projectId: string, server: ServerConfig, installedIds: Set<string>): Promise<ReadyFile[]> {
  const { type, mcVersion } = server;
  const files: ReadyFile[] = [];
  const fabricApi = type === 'quilt' ? await chooseFabricApi(mcVersion, installedIds) : FABRIC_API;
  const wanted = projectId === FABRIC_API ? fabricApi : projectId;
  const seen = new Set([...installedIds].filter((id) => id !== wanted));
  const queue = [wanted];
  const pick = SERVER_MOD_PICKS.find((entry) => entry.projectId === projectId);
  if (pick && ['fabric', 'quilt'].includes(type)) queue.push(fabricApi); // Several need it without telling Modrinth so.
  if (pick?.alsoNeeds?.[type]) queue.push(pick.alsoNeeds[type]);

  for (const id of queue) {
    if (seen.has(id)) continue;
    seen.add(id);
    const versions = await getMatchingVersions(id, type, mcVersion);
    if (versions.length === 0) {
      if (id === wanted) throw new ApiError(`There is no version for ${type} ${mcVersion}`, 404);
      throw new ApiError(`This needs ${await nameOf(id)}, which has no version for ${type} ${mcVersion}. Nothing was installed.`, 409);
    }
    const file = await downloadRunnable(id, versions, server);
    files.push(file);
    for (const { project_id, dependency_type } of file.version.dependencies) {
      if (dependency_type === 'required' && project_id) queue.push(project_id === FABRIC_API ? fabricApi : project_id);
    }
  }
  return files;
}

export async function installModrinthProject(projectId: string, server: ServerConfig, installedIds: Set<string>): Promise<InstallResult> {
  if (!SERVER_LOADER_MAP[server.type]) throw new ApiError("This server type can't run mods or plugins", 400);
  const files = await collectFiles(projectId, server, installedIds); // Nothing is written until all of them have arrived.
  const modsDir = getModsDir(path.join(SERVERS_DIR, server.id), server.type);
  fs.mkdirSync(modsDir, { recursive: true });
  for (const { name, content } of files) fs.writeFileSync(path.join(modsDir, name), content);

  const extraIds = files.slice(1).map(({ version }) => version.project_id);
  const alsoInstalled = extraIds.length > 0 ? (await getProjects(extraIds)).map(({ title }) => title) : [];
  const { port, note } = SERVER_MOD_PICKS.find((pick) => pick.projectId === projectId) ?? {};
  const needsPort = port && !server.extraPorts.some((open) => isSamePort(open, port)) ? port : undefined;
  return { alsoInstalled, needsPort, note };
}
