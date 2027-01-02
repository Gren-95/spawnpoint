import { afterAll, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { removeSetupCache } from '../src/utils/setupCache';

const serverDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-cache-'));
afterAll(() => fs.rmSync(serverDir, { recursive: true }));

test('should remove only the setup cache, for every Java version', () => {
  for (const name of ['.setup-cache-java21.jsa', '.setup-cache-java25.jsa', 'server.properties']) fs.writeFileSync(path.join(serverDir, name), '');
  removeSetupCache(serverDir);
  expect(fs.readdirSync(serverDir)).toEqual(['server.properties']);
});
