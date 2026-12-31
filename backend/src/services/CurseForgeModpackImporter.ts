/**
 * CurseForge modpack importer.
 *
 * CurseForge modpack .zip contains:
 *   manifest.json: metadata + list of { projectID, fileID, required }
 *   overrides/: files placed directly into the game directory
 *
 * Mods are NOT bundled, each file ID must be resolved via the CF API to get
 * a download URL. Files where the author disabled third-party distribution
 * have downloadUrl === null and are skipped.
 */

import fs from 'fs';
import path from 'path';
import { cfPost } from './CurseForgeClient';
import { safePath } from './FileService';
import { forEachZipEntry } from '../utils/readZip';
import { splitLoaderId } from '../utils/splitLoaderId';

export interface MissingMod {
  projectId: number;
  fileId: number;
  name: string;
  slug: string;
  fileName?: string;
  url: string;
}

export interface CfModpackImportResult {
  name: string;
  version: string;
  mcVersion: string;
  serverType: 'fabric' | 'forge' | 'neoforge' | 'quilt' | 'vanilla';
  loaderVersion?: string;
  modsDownloaded: number;
  modsSkipped: number;
  missingMods: MissingMod[];
}

interface CfManifest {
  name: string;
  version: string;
  minecraft: {
    version: string;
    modLoaders: { id: string; primary: boolean }[];
  };
  files: { projectID: number; fileID: number; required: boolean }[];
  overrides?: string;
}

interface CfFileObject {
  id: number;
  modId: number;
  fileName: string;
  downloadUrl: string | null;
}

const SKIP_OVERRIDE_PREFIXES = [
  'screenshots/', 'crash-reports/', 'logs/', 'saves/',
  'resourcepacks/', 'shaderpacks/', 'replay_recordings/',
];

export async function importCurseForgeModpack(
  zipPath: string,
  targetDir: string,
): Promise<CfModpackImportResult> {
  let manifestBuf: Buffer | null = null;
  const overridePrefix = 'overrides/';

  await forEachZipEntry(zipPath, async ({ name, read, writeTo }) => {
    if (name.endsWith('/')) return;
    if (name === 'manifest.json') {
      manifestBuf = await read();
      return;
    }
    if (!name.startsWith(overridePrefix)) return;
    const relative = name.slice(overridePrefix.length);
    if (SKIP_OVERRIDE_PREFIXES.some((p) => relative.startsWith(p))) return;
    await writeTo(safePath(targetDir, relative));
  });

  if (!manifestBuf) throw new Error('manifest.json not found in modpack zip');

  const manifest: CfManifest = JSON.parse((manifestBuf as Buffer).toString('utf8'));
  const mcVersion = manifest.minecraft?.version ?? '1.21';
  const primaryLoader = manifest.minecraft?.modLoaders?.find((l) => l.primary) ?? manifest.minecraft?.modLoaders?.[0];

  let serverType: CfModpackImportResult['serverType'] = 'vanilla';
  let loaderVersion: string | undefined;

  if (primaryLoader) {
    const [loaderName, lv] = splitLoaderId(primaryLoader.id);
    loaderVersion = lv;
    if (loaderName === 'forge')    serverType = 'forge';
    else if (loaderName === 'fabric')   serverType = 'fabric';
    else if (loaderName === 'neoforge') serverType = 'neoforge';
    else if (loaderName === 'quilt')    serverType = 'quilt';
  }

  // Batch-resolve file download URLs (groups of 50 to stay within API limits)
  const required = manifest.files.filter((f) => f.required);
  const fileIdToProjectId = new Map<number, number>(required.map((f) => [f.fileID, f.projectID]));
  const allFileIds = required.map((f) => f.fileID);

  const resolvedFiles: CfFileObject[] = [];
  const BATCH = 50;
  for (let i = 0; i < allFileIds.length; i += BATCH) {
    const batch = allFileIds.slice(i, i + BATCH);
    const resp = await cfPost<{ data: CfFileObject[] }>('/mods/files', { fileIds: batch });
    resolvedFiles.push(...resp.data);
  }

  // Download server-side mods; track those with no download URL for the missing list
  let modsDownloaded = 0;
  let modsSkipped = 0;
  const skippedProjectIds = new Map<number, number>(); // projectId → fileId

  for (const file of resolvedFiles) {
    const projectId = fileIdToProjectId.get(file.id);

    if (!file.downloadUrl) {
      if (projectId) skippedProjectIds.set(projectId, file.id);
      modsSkipped++;
      continue;
    }

    if (!projectId) { modsSkipped++; continue; }

    const dest = safePath(path.join(targetDir, 'mods'), path.basename(file.fileName));
    fs.mkdirSync(path.dirname(dest), { recursive: true });

    try {
      const res = await fetch(file.downloadUrl, { headers: { 'User-Agent': 'Spawnpoint/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      modsDownloaded++;
    } catch {
      skippedProjectIds.set(projectId, file.id); // Listed as missing, so it can be added by hand.
      modsSkipped++;
    }
  }

  // Look up mod info for skipped mods so we can show them in the UI
  const missingMods: MissingMod[] = [];
  if (skippedProjectIds.size > 0) {
    try {
      const modIds = Array.from(skippedProjectIds.keys());
      const resp = await cfPost<{ data: { id: number; name: string; slug: string; links?: { websiteUrl?: string } }[] }>(
        '/mods', { modIds }
      );
      for (const mod of resp.data) {
        missingMods.push({
          projectId: mod.id,
          fileId: skippedProjectIds.get(mod.id) ?? 0,
          name: mod.name,
          slug: mod.slug,
          fileName: resolvedFiles.find(({ id }) => id === skippedProjectIds.get(mod.id))?.fileName,
          url: mod.links?.websiteUrl ?? `https://www.curseforge.com/minecraft/mc-mods/${mod.slug}`,
        });
      }
    } catch { /* best-effort, missing names degrade gracefully */ }
  }

  // Persist to disk so the UI can surface them without re-importing
  const missingPath = path.join(targetDir, 'missing-mods.json');
  if (missingMods.length > 0) {
    fs.writeFileSync(missingPath, JSON.stringify(missingMods, null, 2));
  } else if (fs.existsSync(missingPath)) {
    fs.unlinkSync(missingPath);
  }

  return {
    name: manifest.name,
    version: manifest.version ?? '1.0.0',
    mcVersion,
    serverType,
    loaderVersion,
    modsDownloaded,
    modsSkipped,
    missingMods,
  };
}
