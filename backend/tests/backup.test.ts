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

const pack = (name: string, dir: string, entries: string[]) => {
  const archive = path.join(root, name);
  expect(Bun.spawnSync(['tar', '-czf', archive, '-C', dir, ...entries]).exitCode).toBe(0);
  return archive;
};

test('should restore a backup with more files than fit in one buffer', async () => {
  const source = path.join(root, 'big');
  const folder = path.join(source, 'config', 'a-long-folder-name'.repeat(8));
  fs.mkdirSync(folder, { recursive: true });
  for (let i = 0; i < 8000; i++) fs.writeFileSync(path.join(folder, `file-${i}`), '');
  const target = path.join(root, 'big-restored');
  await restoreBackupArchive(pack('big.tar.gz', source, ['.']), target, 'full');
  expect(fs.readdirSync(path.join(target, 'config', path.basename(folder))).length).toBe(8000);
}, 20_000);

test('should refuse a damaged backup without touching the server or naming paths', async () => {
  write('world/level.dat', 'mine');
  const broken = path.join(root, 'broken.tar.gz');
  fs.writeFileSync(broken, 'not a backup');
  await expect(restoreBackupArchive(broken, serverDir, 'full')).rejects.toThrow('This backup is damaged or not a .tar.gz file');
  expect(read('world/level.dat')).toBe('mine');
});

test('should refuse paths that leave the folder but allow dots in names', async () => {
  const source = path.join(root, 'dots');
  fs.mkdirSync(path.join(source, 'inner'), { recursive: true });
  fs.writeFileSync(path.join(source, 'my..mod.jar'), 'x');
  await restoreBackupArchive(pack('dots.tar.gz', source, ['my..mod.jar']), path.join(root, 'dots-restored'), 'full');
  expect(fs.existsSync(path.join(root, 'dots-restored', 'my..mod.jar'))).toBe(true);
  const unsafe = pack('unsafe.tar.gz', path.join(source, 'inner'), ['-P', '../my..mod.jar']);
  await expect(restoreBackupArchive(unsafe, serverDir, 'full')).rejects.toThrow('unsafe paths');
});

test('should keep the rest of the server when a world backup was packed from "."', async () => {
  const source = path.join(root, 'dot-world');
  fs.mkdirSync(path.join(source, 'world'), { recursive: true });
  fs.writeFileSync(path.join(source, 'world', 'level.dat'), 'restored');
  write('keep.txt', 'keep');
  await restoreBackupArchive(pack('dot-world.tar.gz', source, ['.']), serverDir, 'world');
  expect([read('world/level.dat'), read('keep.txt')]).toEqual(['restored', 'keep']);
});

test('should report progress up to 100 while packing and restoring', async () => {
  const source = path.join(root, 'progress');
  fs.mkdirSync(source);
  for (let i = 0; i < 20; i++) fs.writeFileSync(path.join(source, `${i}`), crypto.getRandomValues(new Uint8Array(60_000)));
  const archive = path.join(root, 'progress.tar.gz');
  const [packed, checked, unpacked]: number[][] = [[], [], []];
  await createBackupArchive(source, archive, (percent) => packed.push(percent));
  let filesWhenStopping = 0;
  await restoreBackupArchive(archive, source, 'full', {
    onCheckPercent: (percent) => checked.push(percent),
    beforeReplacing: async () => { filesWhenStopping = fs.readdirSync(source).length; },
    onUnpackPercent: (percent) => unpacked.push(percent),
  });
  for (const steps of [packed, checked, unpacked]) {
    expect(steps.length).toBeGreaterThan(5);
    expect(steps).toEqual(steps.toSorted((a, b) => a - b));
    expect(steps.at(-1)).toBe(100);
  }
  expect([filesWhenStopping, fs.readdirSync(source).length]).toEqual([20, 20]);
});

test('should not stop the server for a damaged backup', async () => {
  let hasStopped = false;
  const restore = restoreBackupArchive(path.join(root, 'broken.tar.gz'), serverDir, 'full', { beforeReplacing: async () => { hasStopped = true; } });
  await expect(restore).rejects.toThrow('damaged');
  expect(hasStopped).toBe(false);
});

test('should leave the setup cache out of a full backup', async () => {
  write('.setup-cache-java21.jsa', 'cache');
  const archive = path.join(root, 'cache.tar.gz');
  await createBackupArchive(serverDir, archive);

  await restoreBackupArchive(archive, serverDir, 'full');
  expect(fs.existsSync(path.join(serverDir, '.setup-cache-java21.jsa'))).toBe(false);
  expect(fs.existsSync(path.join(serverDir, 'world/level.dat'))).toBe(true);
});
