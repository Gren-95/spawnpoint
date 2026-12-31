/**
 * Modrinth .mrpack importer.
 *
 * .mrpack is a zip containing:
 *   modrinth.index.json: metadata, file list with download URLs
 *   overrides/: files placed directly into the game directory
 *   server-overrides/: server-specific overrides (also placed into game dir)
 *
 * Mods are NOT bundled, they are downloaded from their CDN URLs.
 * We only download mods where env.server !== "unsupported".
 */

import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { forEachZipEntry } from '../utils/readZip';
import { safePath } from './FileService';

export interface MrpackImportResult {
  name: string;
  versionId: string;
  mcVersion: string;
  serverType: 'fabric' | 'forge' | 'neoforge' | 'quilt' | 'vanilla';
  loaderVersion?: string;
  modsDownloaded: number;
  modsSkipped: number;
}

interface MrpackFile {
  path: string;
  downloads: string[];
  env?: { client?: string; server?: string };
  hashes?: { sha512?: string };
}

interface MrpackIndex {
  name: string;
  versionId: string;
  files: MrpackFile[];
  dependencies: Record<string, string>;
}

const SKIP_OVERRIDE_PREFIXES = [
  'screenshots/',
  'crash-reports/',
  'logs/',
  'saves/',
  'resourcepacks/',
  'shaderpacks/',
  'replay_recordings/',
];

// The only places the .mrpack format allows. Anything else could point into the home network.
const DOWNLOAD_HOSTS: ReadonlySet<string> = new Set(['cdn.modrinth.com', 'github.com', 'raw.githubusercontent.com', 'gitlab.com']);

function isAllowedDownload(address: string): boolean {
  if (!URL.canParse(address)) return false;
  const { protocol, hostname } = new URL(address);
  return protocol === 'https:' && DOWNLOAD_HOSTS.has(hostname);
}

async function downloadFile({ downloads, hashes }: MrpackFile, dest: string): Promise<void> {
  const url = downloads.find(isAllowedDownload);
  if (!url) throw new Error('its download address is not allowed');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`the download answered ${res.status}`);
  const content = Buffer.from(await res.arrayBuffer());
  if (hashes?.sha512 && createHash('sha512').update(content).digest('hex') !== hashes.sha512) throw new Error('it is not the file the pack asks for');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
}

export async function importMrpack(mrpackPath: string, targetDir: string): Promise<MrpackImportResult> {
  let indexBuf: Buffer | null = null;
  const serverOverrides = new Set<string>();

  await forEachZipEntry(mrpackPath, async ({ name, read, writeTo }) => {
    if (name.endsWith('/')) return;
    if (name === 'modrinth.index.json') {
      indexBuf = await read();
      return;
    }
    const prefix = ['overrides/', 'server-overrides/'].find((p) => name.startsWith(p));
    const relative = prefix && name.slice(prefix.length);
    if (!relative || SKIP_OVERRIDE_PREFIXES.some((p) => relative.startsWith(p))) return;
    // The files made for servers win, in whatever order they are packed.
    if (prefix === 'server-overrides/') serverOverrides.add(relative);
    else if (serverOverrides.has(relative)) return;
    await writeTo(safePath(targetDir, relative));
  });

  if (!indexBuf) throw new Error('modrinth.index.json not found in .mrpack');

  const index: MrpackIndex = JSON.parse((indexBuf as Buffer).toString('utf8'));

  // Detect server type from dependencies
  const deps = index.dependencies ?? {};
  let serverType: MrpackImportResult['serverType'] = 'vanilla';
  let loaderVersion: string | undefined;

  if (deps['fabric-loader'])  { serverType = 'fabric';   loaderVersion = deps['fabric-loader']; }
  else if (deps['quilt-loader']) { serverType = 'quilt';  loaderVersion = deps['quilt-loader']; }
  else if (deps['neoforge'])  { serverType = 'neoforge'; loaderVersion = deps['neoforge']; }
  else if (deps['forge'])     { serverType = 'forge';    loaderVersion = deps['forge']; }

  const mcVersion = deps['minecraft'] ?? '1.21';

  // Download server-compatible mods
  let modsDownloaded = 0;
  let modsSkipped = 0;

  for (const file of index.files) {
    const serverEnv = file.env?.server;
    if (serverEnv === 'unsupported') { modsSkipped++; continue; }
    if (!file.downloads?.length) continue;

    const dest = safePath(targetDir, file.path);
    try {
      await downloadFile(file, dest);
      modsDownloaded++;
    } catch (err) {
      console.warn(`[mrpack] Skipped ${JSON.stringify(file.path)}: ${(err as Error).message}`);
      modsSkipped++;
    }
  }

  return {
    name: index.name,
    versionId: index.versionId,
    mcVersion,
    serverType,
    loaderVersion,
    modsDownloaded,
    modsSkipped,
  };
}
