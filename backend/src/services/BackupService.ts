import { TarArchive } from 'archiver';
import fs from 'fs';
import path from 'path';
import { createWriteStream } from 'fs';
import { parseProperties } from './FileService';
import { splitLoaderId } from '../utils/splitLoaderId';
import { ApiError } from '../errors';
import { getFolderBytes } from '../utils/getFolderBytes';
import { PARTIAL_SUFFIX } from '../utils/removePartialFiles';
import { runTar } from '../utils/runTar';
import { isSetupCacheFile } from '../utils/setupCache';

export interface ModpackInfo {
  name?: string;
  version?: string;
  mcVersion?: string;
  loader?: string;
  loaderVersion?: string;
}

function readTomlField(content: string, key: string): string | undefined {
  const m = content.match(new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, 'm'));
  return m?.[1] || undefined;
}

/** Detects modpack name/version from common manifest formats. */
export function detectModpackInfo(serverDir: string): ModpackInfo {
  const info: ModpackInfo = {};

  if (fs.existsSync(path.join(serverDir, 'bedrock_server_how_to.html'))) return { loader: 'bedrock', mcVersion: 'latest' };

  // BCC (BetterCompatibilityChecker), used by ATM, AllTheMods, etc.
  try {
    const bcc = fs.readFileSync(path.join(serverDir, 'config', 'bcc-common.toml'), 'utf8');
    const name = readTomlField(bcc, 'modpackName');
    const version = readTomlField(bcc, 'modpackVersion');
    if (name) info.name = name;
    if (version) info.version = version;
    if (info.name || info.version) return info;
  } catch { /* not present */ }

  // Packwiz pack.toml, common format for Fabric/Quilt/Forge modpacks
  try {
    const toml = fs.readFileSync(path.join(serverDir, 'pack.toml'), 'utf8');
    const name = readTomlField(toml, 'name');
    const version = readTomlField(toml, 'version');
    if (name) info.name = name;
    if (version) info.version = version;
    // Packwiz versions block: [versions] / minecraft = "x.y.z" / fabric = "x.y.z"
    const mcMatch = toml.match(/^\s*minecraft\s*=\s*"([^"]+)"/m);
    if (mcMatch) info.mcVersion = mcMatch[1];
    const fabricMatch = toml.match(/^\s*fabric\s*=\s*"([^"]+)"/m);
    const forgeMatch = toml.match(/^\s*forge\s*=\s*"([^"]+)"/m);
    const neoforgeMatch = toml.match(/^\s*neoforge\s*=\s*"([^"]+)"/m);
    const quiltMatch = toml.match(/^\s*quilt-loader\s*=\s*"([^"]+)"/m);
    if (fabricMatch) { info.loader = 'fabric'; info.loaderVersion = fabricMatch[1]; }
    else if (neoforgeMatch) { info.loader = 'neoforge'; info.loaderVersion = neoforgeMatch[1]; }
    else if (forgeMatch) { info.loader = 'forge'; info.loaderVersion = forgeMatch[1]; }
    else if (quiltMatch) { info.loader = 'quilt'; info.loaderVersion = quiltMatch[1]; }
    if (info.name || info.version) return info;
  } catch { /* not present */ }

  // FTB server pack, version.json
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(serverDir, 'version.json'), 'utf8'));
    if (raw.name) info.name = raw.name;
    if (raw.version) info.version = String(raw.version);
    if (raw.minecraft) info.mcVersion = raw.minecraft;
    if (info.name || info.version) return info;
  } catch { /* not present */ }


  // CurseForge manifest.json
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(serverDir, 'manifest.json'), 'utf8'));
    if (raw.name) info.name = raw.name;
    if (raw.version) info.version = raw.version;
    if (raw.minecraft?.version) info.mcVersion = raw.minecraft.version;
    if (raw.minecraft?.modLoaders?.[0]?.id) {
      const loaderStr: string = raw.minecraft.modLoaders[0].id;
      const [loader, loaderVer] = splitLoaderId(loaderStr);
      info.loader = loader;
      info.loaderVersion = loaderVer;
    }
    if (info.name || info.version) return info;
  } catch { /* not present */ }

  // Modrinth modrinth.index.json
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(serverDir, 'modrinth.index.json'), 'utf8'));
    if (raw.name) info.name = raw.name;
    if (raw.versionId) info.version = raw.versionId;
    if (raw.dependencies?.minecraft) info.mcVersion = raw.dependencies.minecraft;
    const loaderEntry = Object.entries(raw.dependencies ?? {}).find(([k]) => k !== 'minecraft');
    if (loaderEntry) { info.loader = loaderEntry[0]; info.loaderVersion = loaderEntry[1] as string; }
    if (info.name || info.version) return info;
  } catch { /* not present */ }

  // MultiMC / Prism mmc-pack.json
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(serverDir, 'mmc-pack.json'), 'utf8'));
    const mc = raw.components?.find((c: { uid: string }) => c.uid === 'net.minecraft');
    if (mc?.version) info.mcVersion = mc.version;
    const forge = raw.components?.find((c: { uid: string }) => c.uid === 'net.minecraftforge');
    const fabric = raw.components?.find((c: { uid: string }) => c.uid === 'net.fabricmc.fabric-loader');
    const neo = raw.components?.find((c: { uid: string }) => c.uid === 'net.neoforged');
    if (forge) { info.loader = 'forge'; info.loaderVersion = forge.version; }
    else if (neo) { info.loader = 'neoforge'; info.loaderVersion = neo.version; }
    else if (fabric) { info.loader = 'fabric'; info.loaderVersion = fabric.version; }
  } catch { /* not present */ }

  // itzg/minecraft-server loader manifests (fallback, gives MC + loader versions)
  if (!info.loader) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(serverDir, '.fabric-manifest.json'), 'utf8'));
      if (!info.mcVersion && raw.origin?.game) info.mcVersion = raw.origin.game;
      info.loader = 'fabric';
      if (raw.origin?.loader) info.loaderVersion = raw.origin.loader;
    } catch { /* not present */ }
  }
  if (!info.loader) {
    const neoforgeManifests = [
      { file: '.neoforge-manifest.json', loader: 'neoforge', mcKey: 'minecraftVersion', verKey: 'forgeVersion' },
      { file: '.forge-manifest.json',    loader: 'forge',    mcKey: 'minecraftVersion', verKey: 'forgeVersion' },
    ];
    for (const { file, loader, mcKey, verKey } of neoforgeManifests) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(serverDir, file), 'utf8'));
        if (!info.mcVersion && raw[mcKey]) info.mcVersion = raw[mcKey];
        info.loader = loader;
        if (raw[verKey]) info.loaderVersion = raw[verKey];
        break;
      } catch { /* not present */ }
    }
  }
  if (!info.loader) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(serverDir, '.papermc-manifest.json'), 'utf8'));
      if (!info.mcVersion && raw.minecraftVersion) info.mcVersion = raw.minecraftVersion;
      info.loader = raw.project ?? 'paper';
      if (raw.build) info.loaderVersion = String(raw.build);
    } catch { /* not present */ }
  }

  // MC version from server.properties as last resort
  if (!info.mcVersion) {
    try {
      const props = parseProperties(fs.readFileSync(path.join(serverDir, 'server.properties'), 'utf8'));
      if (props['mc-version'] || props['version']) info.mcVersion = props['mc-version'] ?? props['version'];
    } catch { /* not present */ }
  }

  return info;
}

/** Returns world directory names under serverDir.
 *  Scans for level.dat, every Minecraft world root (vanilla, Spigot, or mod-added)
 *  always contains one. Checks top-level dirs and one level deeper to catch worlds
 *  nested inside a parent directory (e.g. some modpacks use saves/worldName/). */
export function detectWorldDirs(serverDir: string): string[] {
  let levelName = 'world';
  try {
    const props = parseProperties(fs.readFileSync(path.join(serverDir, 'server.properties'), 'utf8'));
    if (props['level-name']) levelName = props['level-name'];
  } catch { /* no server.properties yet */ }

  const found = new Set<string>();

  let entries: string[] = [];
  try { entries = fs.readdirSync(serverDir); } catch { return []; }

  for (const entry of entries) {
    const full = path.join(serverDir, entry);
    try { if (!fs.statSync(full).isDirectory()) continue; } catch { continue; }

    // Direct hit: level.dat in this top-level dir
    if (fs.existsSync(path.join(full, 'level.dat'))) {
      found.add(entry);
      continue;
    }

    // One level deeper, catches layouts like saves/worldName/level.dat
    let sub: string[] = [];
    try { sub = fs.readdirSync(full); } catch { continue; }
    for (const child of sub) {
      const childFull = path.join(full, child);
      try { if (!fs.statSync(childFull).isDirectory()) continue; } catch { continue; }
      if (fs.existsSync(path.join(childFull, 'level.dat'))) {
        found.add(`${entry}/${child}`);
      }
    }
  }

  // Order: standard names first, then extras alphabetically
  const standard = [levelName, `${levelName}_nether`, `${levelName}_the_end`];
  const ordered = standard.filter((d) => found.has(d));
  const extras = [...found].filter((d) => !standard.includes(d)).sort();
  return [...ordered, ...extras];
}

type OnPercent = (percent: number) => void;

async function getTotalBytes(dirs: string[]): Promise<number> {
  const sizes = await Promise.all(dirs.map(getFolderBytes));
  return sizes.reduce((sum, size) => sum + size, 0);
}

/** The file gets its real name when it is complete. A failed write, such as on a full disk, removes it and throws. */
async function writeArchive(outputPath: string, sources: { from: string; to: string | false }[], onPercent?: OnPercent): Promise<number> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const totalBytes = onPercent ? await getTotalBytes(sources.map(({ from }) => from)) : 0;
  const partialPath = outputPath + PARTIAL_SUFFIX;
  try {
    const sizeBytes = await new Promise<number>((resolve, reject) => {
      const output = createWriteStream(partialPath);
      const archive = new TarArchive({ gzip: true });
      output.on('close', () => resolve(archive.pointer()));
      output.on('error', reject);
      archive.on('error', reject);
      // A running server can grow while it is packed.
      if (totalBytes) archive.on('progress', ({ fs: { processedBytes } }) => onPercent?.(Math.min((processedBytes / totalBytes) * 100, 100)));
      archive.pipe(output);
      for (const { from, to } of sources) archive.directory(from, to, (entry) => (isSetupCacheFile(entry.name) ? false : entry));
      archive.finalize();
    });
    fs.renameSync(partialPath, outputPath);
    return sizeBytes;
  } catch (err) {
    fs.rmSync(partialPath, { force: true });
    if ((err as NodeJS.ErrnoException).code === 'ENOSPC') throw new ApiError('There is no space left on the disk', 507);
    throw err;
  }
}

export function createBackupArchive(serverDir: string, outputPath: string, onPercent?: OnPercent): Promise<number> {
  return writeArchive(outputPath, [{ from: serverDir, to: false }], onPercent);
}

export async function createWorldBackupArchive(serverDir: string, outputPath: string, onPercent?: OnPercent): Promise<number> {
  const worldDirs = detectWorldDirs(serverDir);
  if (worldDirs.length === 0) throw new ApiError('No world found. Has the server started at least once?', 409);
  return writeArchive(outputPath, worldDirs.map((dir) => ({ from: path.join(serverDir, dir), to: dir })), onPercent);
}

/** Throws if any entry in the tar archive contains path traversal sequences. */
async function listSafePaths(archivePath: string, onPercent?: OnPercent): Promise<string[]> {
  const paths: string[] = [];
  try {
    await runTar(['-tz'], archivePath, { onLine: (line) => paths.push(line), onPercent });
  } catch (err) {
    console.error("[backup] Couldn't read an archive:", err);
    throw new ApiError('This backup is damaged or not a .tar.gz file', 400);
  }
  if (paths.some((entry) => entry.split('/').includes('..'))) throw new ApiError('This backup contains unsafe paths', 400);
  return paths;
}

async function extractArchive(archivePath: string, serverDir: string, onPercent?: OnPercent): Promise<void> {
  fs.mkdirSync(serverDir, { recursive: true });
  try {
    await runTar(['-xz', '-C', serverDir], archivePath, { onPercent });
  } catch (err) {
    console.error("[backup] Couldn't unpack an archive:", err);
    throw new ApiError("Couldn't unpack the backup. Check that there is enough free disk space.", 500);
  }
}

interface RestoreSteps {
  onCheckPercent?: OnPercent;
  beforeReplacing?: () => Promise<void>; // The backup is fine, and nothing has been deleted yet.
  onUnpackPercent?: OnPercent;
}

export async function restoreBackupArchive(
  archivePath: string, serverDir: string, type: 'full' | 'world', { onCheckPercent, beforeReplacing, onUnpackPercent }: RestoreSteps = {},
): Promise<void> {
  const paths = await listSafePaths(archivePath, onCheckPercent);
  await beforeReplacing?.();

  if (type === 'full') {
    fs.rmSync(serverDir, { recursive: true, force: true });
  } else {
    // Skips ".", which would stand for the whole server.
    const dirsInArchive = paths.flatMap((entry) => entry.split('/').find((part) => part && part !== '.') ?? []);
    for (const dir of new Set([...detectWorldDirs(serverDir), ...dirsInArchive])) {
      fs.rmSync(path.join(serverDir, dir), { recursive: true, force: true });
    }
  }
  await extractArchive(archivePath, serverDir, onUnpackPercent);
}
