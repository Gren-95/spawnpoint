import { afterAll, beforeAll, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createBackupArchive, createWorldBackupArchive, restoreBackupArchive } from '../src/services/BackupService';

let root: string;
let serverDir: string;
const read = (file: string) => fs.readFileSync(path.join(serverDir, file), 'utf8');
const write = (file: string, text: string) => fs.writeFileSync(path.join(serverDir, file), text);

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-backup-'));
  serverDir = path.join(root, 'server');
  fs.mkdirSync(path.join(serverDir, 'world'), { recursive: true });
});
afterAll(() => fs.rmSync(root, { recursive: true }));

test('should restore a full backup exactly and drop files added since', async () => {
  write('world/level.dat', 'before');
  write('server.properties', 'level-name=world');
  const archive = path.join(root, 'full.tar.gz');
  expect(await createBackupArchive(serverDir, archive)).toBe(fs.statSync(archive).size);

  write('world/level.dat', 'after');
  write('extra.txt', 'new');
  await restoreBackupArchive(archive, serverDir, 'full');
  expect(read('world/level.dat')).toBe('before');
  expect(fs.existsSync(path.join(serverDir, 'extra.txt'))).toBe(false);
});

test('should leave other files alone when restoring only the world', async () => {
  write('world/level.dat', 'before');
  const archive = path.join(root, 'world.tar.gz');
  await createWorldBackupArchive(serverDir, archive);

  write('world/level.dat', 'after');
  write('server.properties', 'level-name=world\nmotd=changed');
  await restoreBackupArchive(archive, serverDir, 'world');
  expect(read('world/level.dat')).toBe('before');
  expect(read('server.properties')).toContain('motd=changed');
});
