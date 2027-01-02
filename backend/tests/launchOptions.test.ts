import { describe, expect, test } from 'bun:test';
import { buildServerEnv, containerMemoryBytes, hasNativePause } from '../src/services/launchOptions';
import { ServerConfig } from '../src/types';
import { splitLoaderId } from '../src/utils/splitLoaderId';

const BASE: ServerConfig = {
  id: 'abc', name: 'Test', type: 'fabric', mcVersion: '1.21.1', port: 25565,
  jvmFlags: '-XX:+UseG1GC', memoryMb: 4096, javaVersion: '21', rconPassword: 'secret',
  hostDirectory: '/data/abc', tags: [], backupEnabled: false, backupIntervalHours: 24,
  backupRetainCount: 5, backupLastAt: null, loaderVersion: '0.16.9', pauseWhenEmpty: true, restartOnCrash: false,
  createdAt: '', updatedAt: '',
};

function envOf(changes: Partial<ServerConfig> = {}, isFasterStart = true): Record<string, string> {
  return Object.fromEntries(buildServerEnv({ ...BASE, ...changes }, isFasterStart).map((entry) => {
    const split = entry.indexOf('=');
    return [entry.slice(0, split), entry.slice(split + 1)];
  }));
}

describe('memory', () => {
  test('should start with a small heap and grow to the configured size', () => {
    expect(envOf()).toMatchObject({ INIT_MEMORY: '1024M', MAX_MEMORY: '4096M' });
  });

  test('should never start above the configured size', () => {
    expect(envOf({ memoryMb: 512 })).toMatchObject({ INIT_MEMORY: '512M', MAX_MEMORY: '512M' });
  });

  test('should leave room outside the heap in the container limit', () => {
    expect(containerMemoryBytes(4096)).toBe(6144 * 1024 * 1024);
  });
});

describe('JVM flags', () => {
  test('should pass the server flags separately so they override the tuning', () => {
    expect(envOf().JVM_OPTS).toBe('-XX:+UseG1GC');
    expect(envOf().JVM_XX_OPTS).not.toContain('UseG1GC');
  });

  test.each(['8', '11'])('should not use periodic collection on Java %s, which rejects the flag', (javaVersion) => {
    expect(envOf({ javaVersion }).JVM_XX_OPTS).not.toContain('G1PeriodicGCInterval');
  });

  test.each(['17', '21-graal'])('should use periodic collection on Java %s', (javaVersion) => {
    expect(envOf({ javaVersion }).JVM_XX_OPTS).toContain('G1PeriodicGCInterval');
  });
});

describe('setup helper', () => {
  test.each(['21', '25'])('should reuse its loaded classes between starts on Java %s', (javaVersion) => {
    expect(envOf({ javaVersion }).MC_IMAGE_HELPER_OPTS).toContain(`-XX:SharedArchiveFile=/data/.setup-cache-java${javaVersion}.jsa`);
  });

  test.each(['8', '11', '17', '21-graal'])('should keep its own options on Java %s, where the cache is not supported or tested', (javaVersion) => {
    expect(envOf({ javaVersion })).not.toHaveProperty('MC_IMAGE_HELPER_OPTS');
  });

  test('should keep its own options when faster starts are off', () => {
    expect(envOf({}, false)).not.toHaveProperty('MC_IMAGE_HELPER_OPTS');
  });
});

describe('loader version', () => {
  test.each([
    ['forge', 'FORGE_VERSION'], ['neoforge', 'NEOFORGE_VERSION'],
    ['fabric', 'FABRIC_LOADER_VERSION'], ['quilt', 'QUILT_LOADER_VERSION'],
  ] as const)('should pin the pack version for %s', (type, name) => {
    expect(envOf({ type })[name]).toBe('0.16.9');
  });

  test('should pin nothing when the version is unknown or the type has no loader', () => {
    expect(envOf({ loaderVersion: null })).not.toHaveProperty('FABRIC_LOADER_VERSION');
    expect(Object.values(envOf({ type: 'paper' }))).not.toContain('0.16.9');
  });

  test('should keep dashes that belong to the version', () => {
    expect(splitLoaderId('neoforge-21.1.0-beta')).toEqual(['neoforge', '21.1.0-beta']);
    expect(splitLoaderId('forge')).toEqual(['forge', '']);
  });
});

describe('pausing when empty', () => {
  test.each([['1.20.1', false], ['1.21', false], ['1.21.1', false], ['1.21.2', true], ['1.22', true], ['26.1', true]])(
    'should know whether %s pauses by itself', (version, expected) => {
      expect(hasNativePause(version)).toBe(expected);
    },
  );

  test('should freeze older versions with the watchdog off', () => {
    expect(envOf()).toMatchObject({ ENABLE_AUTOPAUSE: 'true', MAX_TICK_TIME: '-1' });
  });

  test('should use the built-in pause on newer versions', () => {
    const env = envOf({ mcVersion: '1.21.4' });
    expect(env.PAUSE_WHEN_EMPTY_SECONDS).toBe('300');
    expect(env).not.toHaveProperty('ENABLE_AUTOPAUSE');
  });

  test('should keep running when turned off', () => {
    expect(envOf({ pauseWhenEmpty: false })).not.toHaveProperty('ENABLE_AUTOPAUSE');
    expect(envOf({ pauseWhenEmpty: false, mcVersion: '1.21.4' }).PAUSE_WHEN_EMPTY_SECONDS).toBe('-1');
  });

  test('should never pause a proxy', () => {
    const env = envOf({ type: 'velocity' });
    expect(env).not.toHaveProperty('ENABLE_AUTOPAUSE');
    expect(env).not.toHaveProperty('PAUSE_WHEN_EMPTY_SECONDS');
  });
});
