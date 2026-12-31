import { DEFAULT_JVM_FLAGS } from '../config';
import { JAVA_VERSIONS, type JavaVersion } from '../types';
import { getSetting, setSetting } from './Setting';
import { listServers } from './Server';

export interface ServerDefaults {
  memoryMb: number;
  javaVersion: JavaVersion;
  jvmFlags: string;
  pauseWhenEmpty: boolean;
  restartOnCrash: boolean;
}

const TIME_ZONE_KEY = 'time_zone';
const SERVER_DEFAULTS_KEY = 'server_defaults';

const INITIAL_DEFAULTS: ServerDefaults = {
  memoryMb: 2048, javaVersion: '21', jvmFlags: DEFAULT_JVM_FLAGS, pauseWhenEmpty: true, restartOnCrash: true,
};
const MIN_MEMORY_MB = 512;
const MAX_FLAGS_LENGTH = 2000;
const FIRST_PORT = 25565;

/** The container's own zone until someone picks one. */
export function getTimeZone(): string {
  return getSetting(TIME_ZONE_KEY) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function setTimeZone(timeZone: string): void {
  setSetting(TIME_ZONE_KEY, timeZone);
}

export function getServerDefaults(): ServerDefaults {
  const saved = getSetting(SERVER_DEFAULTS_KEY);
  return saved ? { ...INITIAL_DEFAULTS, ...JSON.parse(saved) } : INITIAL_DEFAULTS; // Version 0.8.0 saved fewer fields.
}

export function setServerDefaults({ memoryMb, javaVersion, jvmFlags, pauseWhenEmpty, restartOnCrash }: ServerDefaults): void {
  setSetting(SERVER_DEFAULTS_KEY, JSON.stringify({ memoryMb, javaVersion, jvmFlags, pauseWhenEmpty, restartOnCrash }));
}

export function isServerDefaults(value: unknown): value is ServerDefaults {
  if (typeof value !== 'object' || value === null) return false;
  const { memoryMb, javaVersion, jvmFlags, pauseWhenEmpty, restartOnCrash } = value as Record<string, unknown>;
  return Number.isInteger(memoryMb) && (memoryMb as number) >= MIN_MEMORY_MB
    && JAVA_VERSIONS.includes(javaVersion as JavaVersion)
    && typeof jvmFlags === 'string' && jvmFlags.length <= MAX_FLAGS_LENGTH
    && typeof pauseWhenEmpty === 'boolean' && typeof restartOnCrash === 'boolean';
}

/** The default flags are chosen for the default Java version. On another one they could stop the server from starting. */
export function getDefaultFlags(javaVersion: string): string {
  const defaults = getServerDefaults();
  return javaVersion === defaults.javaVersion ? defaults.jvmFlags : DEFAULT_JVM_FLAGS;
}

export function getNextFreePort(): number {
  const taken = new Set(listServers().map(({ port }) => port));
  let port = FIRST_PORT;
  while (taken.has(port)) port++;
  return port;
}
