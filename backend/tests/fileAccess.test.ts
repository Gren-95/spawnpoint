import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { ZipArchive } from 'archiver';
import { createHash } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { deleteEntry, listDir, renameEntry, safePath } from '../src/services/FileService';
import { importMrpack } from '../src/services/MrpackImporter';
import { forEachZipEntry } from '../src/utils/readZip';

let root: string;
let server: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-files-'));
  server = path.join(root, 'server');
  fs.mkdirSync(server);
  fs.writeFileSync(path.join(root, 'secret'), 'secret');
});
afterEach(() => fs.rmSync(root, { recursive: true }));

async function makeZip(files: Record<string, string>): Promise<string> {
  const zipPath = path.join(root, 'pack.zip');
  const output = fs.createWriteStream(zipPath);
  const closed = new Promise((resolve) => output.on('close', resolve));
  const archive = new ZipArchive({});
  archive.pipe(output);
  for (const [name, content] of Object.entries(files)) archive.append(content, { name });
  await archive.finalize();
  await closed;
  return zipPath;
}

test('should stay inside the server folder, also through links', () => {
  fs.symlinkSync(root, path.join(server, 'out'));
  fs.symlinkSync('/nowhere', path.join(server, 'broken'));
  fs.mkdirSync(path.join(server, 'world'));
  fs.symlinkSync(path.join(server, 'world'), path.join(server, 'inside'));
  for (const target of ['../secret', 'out', 'out/secret', 'out/new/file', 'broken']) expect(() => safePath(server, target)).toThrow();
  for (const target of ['', '/world', 'inside/level.dat', 'new/file']) expect(safePath(server, target)).toStartWith(server);
  expect(listDir(server, '').map(({ name }) => name).sort()).toEqual(['broken', 'inside', 'out', 'world']);
});

test('should delete and move a link without touching what it leads to', () => {
  fs.symlinkSync(path.join(root, 'secret'), path.join(server, 'link'));
  renameEntry(server, 'link', 'moved');
  deleteEntry(server, 'moved');
  expect(fs.readdirSync(server)).toEqual([]);
  expect(fs.existsSync(path.join(root, 'secret'))).toBe(true);
  for (const target of ['', '/', '.', 'x/..']) expect(() => deleteEntry(server, target)).toThrow("can't be changed");
});

test('should fail when a file in a zip cannot be written', async () => {
  const zipPath = await makeZip({ 'a/b': 'x' });
  fs.writeFileSync(path.join(server, 'a'), 'a file, not a folder');
  await expect(forEachZipEntry(zipPath, ({ name, writeTo }) => writeTo(path.join(server, name)))).rejects.toThrow();
});

const pack = (files: unknown[], rest: Record<string, string> = {}) => makeZip({
  'modrinth.index.json': JSON.stringify({ name: 'Pack', versionId: '1', dependencies: { minecraft: '1.21.4' }, files }), ...rest,
});

test('should not let a modpack write outside its server', async () => {
  const fetchSpy = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('x'));
  const zipPath = await pack([{ path: '../escaped', downloads: ['https://cdn.modrinth.com/x'] }]);
  await expect(importMrpack(zipPath, server)).rejects.toThrow('Path traversal');
  expect(fs.existsSync(path.join(root, 'escaped'))).toBe(false);
  fetchSpy.mockRestore();
});

test('should only take the right files from places a modpack may use', async () => {
  const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () => new Response('mod')) as unknown as typeof fetch);
  const sha512 = createHash('sha512').update('mod').digest('hex');
  const url = 'https://cdn.modrinth.com/mod.jar';
  const zipPath = await pack([
    { path: 'mods/good.jar', downloads: [url], hashes: { sha512 } },
    { path: 'mods/changed.jar', downloads: [url], hashes: { sha512: 'other' } },
    { path: 'mods/router.jar', downloads: ['http://192.168.0.1/x'] },
    { path: 'mods/lookalike.jar', downloads: ['https://cdn.modrinth.com.evil.example/x'] },
  ], { 'server-overrides/config': 'server', 'overrides/config': 'both' });
  expect(await importMrpack(zipPath, server)).toMatchObject({ modsDownloaded: 1, modsSkipped: 3 });
  expect(fs.readdirSync(path.join(server, 'mods'))).toEqual(['good.jar']);
  expect(fs.readFileSync(path.join(server, 'config'), 'utf8')).toBe('server');
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  fetchSpy.mockRestore();
});
