import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ApiError } from '../errors';
import type { ServerConfig, ServerType } from '../types';
import { FABRIC_API } from './installModrinthProject';
import { getMatchingVersions, getNewestVersions, MODRINTH_HEADERS, type ModrinthVersion } from './ModrinthClient';

const GEYSER = 'wKkoqHrH';
const FLOODGATE = 'bWrNNfkb';
const VIAVERSION = 'P1OZGk5p';
const MODRINTH_FILES = 'https://cdn.modrinth.com/';
const FLOODGATE_BUILD = 'https://download.geysermc.org/v2/projects/floodgate/versions/latest/builds/latest'; // Modrinth only has it for mods.
const ANSWER_WITHIN_MS = 15_000;
const DOWNLOAD_WITHIN_MS = 120_000;

// Add-ons such as GeyserExtras.jar belong to the owner.
export const GEYSER_FILE = /^geyser-(spigot|fabric|neoforge)\b.*\.jar$/i;
export const FLOODGATE_FILE = /^floodgate-(spigot|fabric|neoforge)\b.*\.jar$/i;
const VIAVERSION_FILE = /^viaversion\b.*\.jar$/i;
const FABRIC_API_FILE = /^fabric-api\b.*\.jar$/i;

const PLATFORMS: Partial<Record<ServerType, { label: string; loader: string }>> = {
  paper: { label: 'Paper', loader: 'paper' },
  purpur: { label: 'Purpur', loader: 'paper' },
  spigot: { label: 'Spigot', loader: 'spigot' },
  fabric: { label: 'Fabric', loader: 'fabric' },
  neoforge: { label: 'NeoForge', loader: 'neoforge' },
};
const isModded = (type: ServerType) => type === 'fabric' || type === 'neoforge';

interface Support {
  reason?: string; // Why it can't work here.
  needsViaVersion: boolean;
  geyser?: ModrinthVersion;
}

interface PluginFile {
  name: string;
  url: string;
  algorithm: 'sha1' | 'sha256';
  hash: string;
  installedAs: RegExp;
  canStayOld?: boolean;
}

export interface Download {
  name: string;
  content: Buffer;
  replaces: RegExp;
}

const byVersion = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

/** Phones update by themselves, so only the newest Geyser counts. It acts like a player on the newest Minecraft it knows. */
export async function getSupport({ type, mcVersion }: ServerConfig): Promise<Support> {
  const platform = PLATFORMS[type];
  if (!platform) return { reason: 'Only works on Paper, Purpur, Spigot, Fabric and NeoForge servers.', needsViaVersion: false };
  const [geyser] = await getNewestVersions(GEYSER, [platform.loader]);
  if (!geyser) throw new ApiError("Geyser couldn't be found on Modrinth. Try again later.", 502);
  const newest = [...geyser.game_versions].sort(byVersion).at(-1)!;
  if (!geyser.game_versions.includes(mcVersion)) {
    return { reason: `Geyser doesn't work on ${platform.label} ${mcVersion}. The newest version it works on is ${newest}.`, needsViaVersion: false };
  }
  return { reason: undefined, needsViaVersion: mcVersion !== newest, geyser };
}

function fromModrinth(version: ModrinthVersion | undefined, installedAs: RegExp): PluginFile {
  const file = version?.files.find(({ primary }) => primary) ?? version?.files[0];
  if (!file?.url.startsWith(MODRINTH_FILES)) throw new ApiError('Modrinth is missing a plugin that Bedrock players need. Nothing was changed.', 502);
  return { name: file.filename, url: file.url, algorithm: 'sha1', hash: file.hashes.sha1, installedAs };
}

async function findFloodgate({ type, mcVersion }: ServerConfig): Promise<PluginFile> {
  if (isModded(type)) return fromModrinth((await getNewestVersions(FLOODGATE, [type], mcVersion))[0], FLOODGATE_FILE);
  const res = await fetch(FLOODGATE_BUILD, { headers: MODRINTH_HEADERS, signal: AbortSignal.timeout(ANSWER_WITHIN_MS) });
  if (!res.ok) throw new ApiError(`GeyserMC didn't answer (${res.status}). Try again in a moment.`, 502);
  const { downloads: { spigot } } = await res.json() as { downloads: { spigot: { name: string; sha256: string } } };
  return { name: spigot.name, url: `${FLOODGATE_BUILD}/downloads/spigot`, algorithm: 'sha256', hash: spigot.sha256, installedAs: FLOODGATE_FILE };
}

async function listNeeded(server: ServerConfig, { geyser, needsViaVersion }: Support): Promise<PluginFile[]> {
  const needed = [fromModrinth(geyser, GEYSER_FILE), await findFloodgate(server)];
  if (needsViaVersion) needed.push(fromModrinth((await getMatchingVersions(VIAVERSION, 'paper', server.mcVersion))[0], VIAVERSION_FILE));
  if (server.type === 'fabric') needed.push({ ...fromModrinth((await getMatchingVersions(FABRIC_API, 'fabric', server.mcVersion))[0], FABRIC_API_FILE), canStayOld: true });
  return needed;
}

const hashOf = (algorithm: string, content: Buffer) => crypto.createHash(algorithm).update(content).digest('hex');

function isInstalled({ installedAs, canStayOld, algorithm, hash }: PluginFile, modsDir: string): boolean {
  const installed = fs.existsSync(modsDir) ? fs.readdirSync(modsDir).filter((name) => installedAs.test(name)) : [];
  return installed.some((name) => canStayOld || hashOf(algorithm, fs.readFileSync(path.join(modsDir, name))) === hash);
}

async function download({ name, url, algorithm, hash, installedAs }: PluginFile): Promise<Download> {
  const res = await fetch(url, { headers: MODRINTH_HEADERS, signal: AbortSignal.timeout(DOWNLOAD_WITHIN_MS) });
  if (!res.ok) throw new ApiError(`The download failed (${res.status}). Try again in a moment.`, 502);
  const content = Buffer.from(await res.arrayBuffer());
  if (hashOf(algorithm, content) !== hash) throw new ApiError('A download was damaged. Nothing was changed. Try again.', 502);
  return { name: path.basename(name).replace(/[^a-zA-Z0-9._\-]/g, '_'), content, replaces: installedAs };
}

/** Everything that is missing or out of date. */
export async function downloadPlugins(server: ServerConfig, support: Support, modsDir: string): Promise<Download[]> {
  const needed = await listNeeded(server, support);
  return Promise.all(needed.filter((file) => !isInstalled(file, modsDir)).map(download));
}
