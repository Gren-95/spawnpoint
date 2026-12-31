/**
 * Prism Launcher export (.zip) importer.
 *
 * Prism exports an instance as a zip with this structure:
 *   instance.cfg: instance metadata (name, MCVersion, etc.)
 *   mmc-pack.json: component list (mod loader + version)
 *   .minecraft/: the actual game directory
 *     mods/: mod jars
 *     config/: mod configs
 *     ...
 *
 * We use yauzl for streaming extraction, handles ZIP64 and large archives.
 */

import path from 'path';
import { forEachZipEntry } from '../utils/readZip';
import { safePath } from './FileService';

export interface PrismImportResult {
  name: string;
  mcVersion: string;
  serverType: 'fabric' | 'forge' | 'neoforge' | 'quilt' | 'vanilla';
  loaderVersion?: string;
  javaVersion: string; // detected from instance.cfg JavaVersion field
  modsDir: string;
  mods: string[]; // detected mod jar filenames
}

interface MmcComponent { uid: string; version: string; }
interface MmcPack { components: MmcComponent[]; }
interface InstanceCfg { name?: string; MCVersion?: string; javaVersion?: string; }

function parseInstanceCfg(raw: string): InstanceCfg {
  const result: InstanceCfg = {};
  for (const line of raw.split('\n')) {
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key === 'name') result.name = val;
    if (key === 'MCVersion') result.MCVersion = val;
    if (key === 'JavaVersion') result.javaVersion = val;
  }
  return result;
}

// Map a full Java version string (e.g. "21.0.7", "17.0.2", "1.8.0_292") to
// the nearest itzg/minecraft-server JAVA_VERSION tag.
const SUPPORTED_JAVA = [8, 11, 17, 21, 25];
export function resolveJavaVersion(raw: string | undefined): string {
  if (!raw) return '21';
  // Java 8 was versioned as "1.8.x" historically
  const major = raw.startsWith('1.') ? parseInt(raw.split('.')[1]) : parseInt(raw.split('.')[0]);
  if (isNaN(major)) return '21';
  // Find the highest supported version that is <= the detected major
  let best = SUPPORTED_JAVA[0];
  for (const v of SUPPORTED_JAVA) {
    if (v <= major) best = v;
  }
  return String(best);
}

function detectServerType(components: MmcComponent[]): {
  serverType: PrismImportResult['serverType'];
  loaderVersion?: string;
} {
  for (const c of components) {
    if (c.uid === 'net.fabricmc.fabric-loader') return { serverType: 'fabric', loaderVersion: c.version };
    if (c.uid === 'net.minecraftforge') return { serverType: 'forge', loaderVersion: c.version };
    if (c.uid === 'net.neoforged') return { serverType: 'neoforge', loaderVersion: c.version };
    if (c.uid === 'org.quiltmc.quilt-loader') return { serverType: 'quilt', loaderVersion: c.version };
  }
  return { serverType: 'vanilla' };
}

// Directories that only exist client-side, skip them
const SKIP_PREFIXES = [
  'screenshots/',
  'crash-reports/',
  'logs/',
  'saves/',
  'resourcepacks/',
  'shaderpacks/',
  'journeymap/',
  'replay_recordings/',
];

export async function importPrismExport(zipPath: string, targetDir: string): Promise<PrismImportResult> {
  const metaFiles = new Map<string, Buffer>(); // instance.cfg, mmc-pack.json
  const detectedMods: string[] = [];

  await forEachZipEntry(zipPath, async ({ name, read, writeTo }) => {
    if (name.endsWith('/')) return;
    if (name === 'instance.cfg' || name === 'mmc-pack.json') {
      metaFiles.set(name, await read());
      return;
    }
    // Prism exports as 'minecraft/' or '.minecraft/' depending on version.
    const prefix = ['.minecraft/', 'minecraft/'].find((p) => name.startsWith(p));
    const relative = prefix && name.slice(prefix.length);
    if (!relative || SKIP_PREFIXES.some((p) => relative.startsWith(p))) return;

    if (relative.startsWith('mods/') && relative.endsWith('.jar')) detectedMods.push(path.basename(relative));
    await writeTo(safePath(targetDir, relative));
  });

  // Parse metadata
  const instanceCfgRaw = metaFiles.get('instance.cfg')?.toString('utf8') ?? '';
  const mmcPackRaw = metaFiles.get('mmc-pack.json')?.toString('utf8') ?? '{"components":[]}';

  const instanceCfg = parseInstanceCfg(instanceCfgRaw);
  const mmcPack: MmcPack = JSON.parse(mmcPackRaw);

  const vanillaComponent = mmcPack.components.find((c) => c.uid === 'net.minecraft');
  const mcVersion = vanillaComponent?.version ?? instanceCfg.MCVersion ?? '1.21.4';
  const { serverType, loaderVersion } = detectServerType(mmcPack.components);
  const name = instanceCfg.name ?? path.basename(zipPath, '.zip');
  const javaVersion = resolveJavaVersion(instanceCfg.javaVersion);

  return { name, mcVersion, serverType, loaderVersion, javaVersion, modsDir: path.join(targetDir, 'mods'), mods: detectedMods.sort() };
}
