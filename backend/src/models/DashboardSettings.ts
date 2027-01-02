import { DEFAULT_JVM_FLAGS } from '../config';
import { JAVA_VERSIONS, type JavaVersion, type ServerType } from '../types';
import { deleteSetting, getSetting, setSetting } from './Setting';
import { listServers } from './Server';
import { getGamePorts, getOpenPorts, isSamePort } from '../utils/serverPorts';

export interface ServerDefaults {
  memoryMb: number;
  javaVersion: JavaVersion;
  jvmFlags: string;
  pauseWhenEmpty: boolean;
  restartOnCrash: boolean;
  backupEnabled: boolean;
  backupIntervalHours: number;
  backupRetainCount: number;
}

const TIME_ZONE_KEY = 'time_zone';
const SERVER_DEFAULTS_KEY = 'server_defaults';
const BEDROCK_ADDRESS_KEY = 'bedrock_address';
const FASTER_START_KEY = 'faster_start';

const INITIAL_DEFAULTS: ServerDefaults = {
  memoryMb: 2048, javaVersion: '21', jvmFlags: DEFAULT_JVM_FLAGS, pauseWhenEmpty: true, restartOnCrash: true,
  backupEnabled: false, backupIntervalHours: 24, backupRetainCount: 5,
};
const MAX_INTERVAL_HOURS = 30 * 24;
const MAX_RETAIN_COUNT = 100;
const MIN_MEMORY_MB = 512;
const MAX_FLAGS_LENGTH = 2000;
const FIRST_JAVA_PORT = 25565;
const FIRST_BEDROCK_PORT = 19132;

/** The container's own zone until someone picks one. */
export function getTimeZone(): string {
  return getSetting(TIME_ZONE_KEY) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function setTimeZone(timeZone: string): void {
  setSetting(TIME_ZONE_KEY, timeZone);
}

/** Where Bedrock players connect to. Null means this computer's address on the network. */
export const getBedrockAddress = () => getSetting(BEDROCK_ADDRESS_KEY);

export function setBedrockAddress(address: string): void {
  if (address) setSetting(BEDROCK_ADDRESS_KEY, address);
  else deleteSetting(BEDROCK_ADDRESS_KEY);
}

/** On until someone turns it off. */
export const isFasterStart = () => getSetting(FASTER_START_KEY) !== 'false';

export const setFasterStart = (isOn: boolean) => setSetting(FASTER_START_KEY, String(isOn));

export function getServerDefaults(): ServerDefaults {
  const saved = getSetting(SERVER_DEFAULTS_KEY);
  return saved ? { ...INITIAL_DEFAULTS, ...JSON.parse(saved) } : INITIAL_DEFAULTS; // Version 0.8.0 saved fewer fields.
}

export function setServerDefaults({
  memoryMb, javaVersion, jvmFlags, pauseWhenEmpty, restartOnCrash, backupEnabled, backupIntervalHours, backupRetainCount,
}: ServerDefaults): void {
  setSetting(SERVER_DEFAULTS_KEY, JSON.stringify({
    memoryMb, javaVersion, jvmFlags, pauseWhenEmpty, restartOnCrash, backupEnabled, backupIntervalHours, backupRetainCount,
  }));
}

export function isServerDefaults(value: unknown): value is ServerDefaults {
  if (typeof value !== 'object' || value === null) return false;
  const { memoryMb, javaVersion, jvmFlags, backupIntervalHours, backupRetainCount, ...rest } = value as Record<string, unknown>;
  const isWithin = (number: unknown, min: number, max: number) => Number.isInteger(number) && (number as number) >= min && (number as number) <= max;
  return isWithin(memoryMb, MIN_MEMORY_MB, Infinity)
    && JAVA_VERSIONS.includes(javaVersion as JavaVersion)
    && typeof jvmFlags === 'string' && jvmFlags.length <= MAX_FLAGS_LENGTH
    && isWithin(backupIntervalHours, 1, MAX_INTERVAL_HOURS) && isWithin(backupRetainCount, 1, MAX_RETAIN_COUNT)
    && [rest.pauseWhenEmpty, rest.restartOnCrash, rest.backupEnabled].every((option) => typeof option === 'boolean');
}

/** The defaults no create or import form asks about. */
export function getDefaultOptions() {
  const { pauseWhenEmpty, restartOnCrash, backupEnabled, backupIntervalHours, backupRetainCount } = getServerDefaults();
  return { pauseWhenEmpty, restartOnCrash, backupEnabled, backupIntervalHours, backupRetainCount };
}

/** The default flags are chosen for the default Java version. On another one they could stop the server from starting. */
export function getDefaultFlags(javaVersion: string): string {
  const defaults = getServerDefaults();
  return javaVersion === defaults.javaVersion ? defaults.jvmFlags : DEFAULT_JVM_FLAGS;
}

export function getNextFreePort(type: ServerType = 'vanilla'): number {
  const taken = listServers().flatMap(getOpenPorts);
  let port = type === 'bedrock' ? FIRST_BEDROCK_PORT : FIRST_JAVA_PORT;
  while (getGamePorts({ type, port }).some((needed) => taken.some((open) => isSamePort(open, needed)))) port++;
  return port;
}
