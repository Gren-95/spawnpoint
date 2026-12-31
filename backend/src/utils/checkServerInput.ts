import { ApiError } from '../errors';
import { JAVA_VERSIONS, SERVER_TYPES } from '../types';

const isWithin = (min: number, max: number) => (value: unknown) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const isText = (maxLength: number) => (value: unknown) => typeof value === 'string' && value.trim() !== '' && value.length <= maxLength;
const isBoolean = (value: unknown) => typeof value === 'boolean';
const isOneOf = (options: readonly string[]) => (value: unknown) => options.includes(value as string);

const RULES: Record<string, [isValid: (value: unknown) => boolean, message: string]> = {
  name: [isText(100), 'The name must have 1 to 100 characters'],
  type: [isOneOf(SERVER_TYPES), 'Unknown server type'],
  mcVersion: [isText(50), "That isn't a Minecraft version"],
  port: [isWithin(1, 65535), 'The port must be a number from 1 to 65535'],
  memoryMb: [isWithin(512, 1024 * 1024), 'The memory must be at least 512 MB'],
  jvmFlags: [(value) => typeof value === 'string' && value.length <= 2000, 'The JVM flags are too long'],
  javaVersion: [isOneOf(JAVA_VERSIONS), 'Unknown Java version'],
  tags: [(value) => Array.isArray(value) && value.every((tag) => typeof tag === 'string'), 'Tags must be a list of words'],
  pauseWhenEmpty: [isBoolean, 'pauseWhenEmpty must be true or false'],
  restartOnCrash: [isBoolean, 'restartOnCrash must be true or false'],
  backupEnabled: [isBoolean, 'backupEnabled must be true or false'],
  backupIntervalHours: [isWithin(1, 30 * 24), 'The time between backups must be 1 hour to 30 days'],
  backupRetainCount: [isWithin(1, 100), 'Keep 1 to 100 backups'],
};

/** Checks only the fields that were sent. */
export function checkServerInput(input: Record<string, unknown>): void {
  for (const [field, [isValid, message]] of Object.entries(RULES)) {
    if (input[field] !== undefined && !isValid(input[field])) throw new ApiError(message, 400);
  }
}
