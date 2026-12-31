import { afterAll, beforeAll, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { assertGameFiles, buildHorizonEnv, gameFilesBind, HORIZON_MC_VERSION } from '../src/services/horizon';
import { ServerConfig } from '../src/types';

let dataDir: string;
beforeAll(() => { dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-horizon-')); });
afterAll(() => fs.rmSync(dataDir, { recursive: true }));

test('should explain what to do until the game files are prepared', () => {
  const gameFiles = path.join(dataDir, 'horizon', HORIZON_MC_VERSION);
  expect(() => assertGameFiles(dataDir)).toThrow('horizon-prepare.mjs');

  fs.mkdirSync(gameFiles, { recursive: true });
  expect(() => assertGameFiles(dataDir)).toThrow('horizon-prepare.mjs');

  fs.writeFileSync(path.join(gameFiles, 'registries.json'), '{}');
  expect(() => assertGameFiles(dataDir)).not.toThrow();
});

test('should follow the pause setting', () => {
  expect(buildHorizonEnv({ pauseWhenEmpty: true } as ServerConfig)).toContain('PAUSE_WHEN_EMPTY_SECONDS=300');
  expect(buildHorizonEnv({ pauseWhenEmpty: false } as ServerConfig)).toContain('PAUSE_WHEN_EMPTY_SECONDS=-1');
});

test('should mount the game files read-only', () => {
  expect(gameFilesBind('/srv/data')).toMatch(/^\/srv\/data\/horizon\/26\.4\.1:.*:ro$/);
});
