import { RCON_PORT_INSIDE_CONTAINER } from '../config';
import { ServerConfig, ServerType } from '../types';
import { getSetupCacheFile } from '../utils/setupCache';

const INITIAL_HEAP_MB = 1024;
const HEAP_OVERHEAD_FACTOR = 1.25; // Metaspace, threads and code cache live outside the heap.
const FIXED_OVERHEAD_MB = 1024;
const BYTES_PER_MB = 1024 * 1024;

const PAUSE_AFTER_EMPTY_SECONDS = 300;
const PAUSE_AFTER_START_SECONDS = 600;

const FIRST_JAVA_WITH_PERIODIC_GC = 12;
const JAVA_WITH_SETUP_CACHE: ReadonlySet<string> = new Set(['21', '25']); // Older versions refuse to start with these options.
const PROXY_TYPES: ReadonlySet<ServerType> = new Set(['bungeecord', 'velocity']);

const LOADER_VERSION_ENV: Partial<Record<ServerType, string>> = {
  forge: 'FORGE_VERSION',
  neoforge: 'NEOFORGE_VERSION',
  fabric: 'FABRIC_LOADER_VERSION',
  quilt: 'QUILT_LOADER_VERSION',
};

/** Minecraft pauses itself when empty from 1.21.2 on, including the year-based versions (26.1). */
export function hasNativePause(mcVersion: string): boolean {
  const [major, minor = 0, patch = 0] = mcVersion.split('.').map((part) => parseInt(part, 10));
  if (major !== 1) return major > 1;
  return minor > 21 || (minor === 21 && patch >= 2);
}

function pauseEnv({ type, mcVersion, pauseWhenEmpty }: ServerConfig): string[] {
  if (PROXY_TYPES.has(type)) return [];
  if (hasNativePause(mcVersion)) {
    return [`PAUSE_WHEN_EMPTY_SECONDS=${pauseWhenEmpty ? PAUSE_AFTER_EMPTY_SECONDS : -1}`];
  }
  if (!pauseWhenEmpty) return [];
  return [
    'ENABLE_AUTOPAUSE=true',
    `AUTOPAUSE_TIMEOUT_EST=${PAUSE_AFTER_EMPTY_SECONDS}`,
    `AUTOPAUSE_TIMEOUT_INIT=${PAUSE_AFTER_START_SECONDS}`,
    'MAX_TICK_TIME=-1', // The watchdog would read a pause as a hung tick and kill the server.
  ];
}

/** Applied before the server's own JVM flags, so those win. None of these choose a collector. */
function tuningFlags(javaVersion: string): string[] {
  const flags = [
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+DisableExplicitGC', // Some mods call System.gc(), which freezes the server.
    '-XX:+PerfDisableSharedMem',
    '-XX:G1NewSizePercent=20',
    '-XX:G1ReservePercent=20',
    '-XX:G1HeapRegionSize=8M',
    '-XX:MinHeapFreeRatio=15',
    '-XX:MaxHeapFreeRatio=35',
  ];
  if (parseInt(javaVersion, 10) >= FIRST_JAVA_WITH_PERIODIC_GC) {
    flags.push('-XX:G1PeriodicGCInterval=120000'); // Hands unused heap back while the server is quiet.
  }
  return flags;
}

/** The image runs a small Java program several times before Minecraft. This more than halves the time each run takes. */
function setupHelperEnv(javaVersion: string): string[] {
  if (!JAVA_WITH_SETUP_CACHE.has(javaVersion)) return [];
  const options = [
    '-XX:TieredStopAtLevel=1',
    '-XX:+UseSerialGC',
    '-XX:+AutoCreateSharedArchive',
    `-XX:SharedArchiveFile=/data/${getSetupCacheFile(javaVersion)}`,
    '-Xlog:disable', // Remarks about the cache would show up in the console.
  ];
  return [`MC_IMAGE_HELPER_OPTS=${options.join(' ')}`];
}

export function buildServerEnv(config: ServerConfig, isFasterStart: boolean): string[] {
  const loaderVersionEnv = LOADER_VERSION_ENV[config.type];
  return [
    `TYPE=${config.type.toUpperCase()}`,
    `VERSION=${config.mcVersion}`,
    'EULA=TRUE',
    `INIT_MEMORY=${Math.min(INITIAL_HEAP_MB, config.memoryMb)}M`,
    `MAX_MEMORY=${config.memoryMb}M`,
    `JVM_XX_OPTS=${tuningFlags(config.javaVersion).join(' ')}`,
    `JVM_OPTS=${config.jvmFlags}`,
    `RCON_PASSWORD=${config.rconPassword}`,
    'ENABLE_RCON=true',
    `RCON_PORT=${RCON_PORT_INSIDE_CONTAINER}`,
    'SERVER_PORT=25565',
    `JAVA_VERSION=${config.javaVersion}`,
    ...(loaderVersionEnv && config.loaderVersion ? [`${loaderVersionEnv}=${config.loaderVersion}`] : []),
    ...pauseEnv(config),
    ...(isFasterStart ? setupHelperEnv(config.javaVersion) : []),
  ];
}

/** A ceiling that protects the host. It sits well above the heap so a healthy server never reaches it. */
export function containerMemoryBytes(memoryMb: number): number {
  return Math.ceil(memoryMb * HEAP_OVERHEAD_FACTOR + FIXED_OVERHEAD_MB) * BYTES_PER_MB;
}
