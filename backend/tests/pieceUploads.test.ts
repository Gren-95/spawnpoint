import { expect, test } from 'bun:test';
import fs from 'fs';
import { createUpload, readUploads, removeAbandonedUploads, writePiece } from '../src/services/pieceUploads';

const list = (id: string, size: number, name = 'pack.zip') => JSON.stringify([{ id, name, size }]);

test('should put pieces together, whatever order they arrive in', async () => {
  const id = await createUpload(Buffer.from('one'));
  await writePiece(id, 6, Buffer.from('three'));
  await writePiece(id, 3, Buffer.from('two'));
  const [file] = readUploads(list(id, 11));
  expect(fs.readFileSync(file.path, 'utf8')).toBe('onetwothree');
  fs.rmSync(file.path);
});

test('should refuse a file that is not complete', async () => {
  const id = await createUpload(Buffer.from('one'));
  expect(() => readUploads(list(id, 11))).toThrow("didn't arrive in full");
  fs.rmSync(readUploads(list(id, 3))[0].path);
});

test('should not reach files outside the upload folder', async () => {
  for (const id of ['../../etc/passwd', '', 'a'.repeat(24)]) {
    expect(() => readUploads(list(id, 1))).toThrow('not found');
    await expect(writePiece(id, 0, Buffer.from('x'))).rejects.toThrow('not found');
  }
  const id = await createUpload(Buffer.from('x'));
  await expect(writePiece(id, -1, Buffer.from('x'))).rejects.toThrow('offset');
  await expect(writePiece(id, NaN, Buffer.from('x'))).rejects.toThrow('offset');
  const [file] = readUploads(list(id, 1, '../../evil.jar'));
  expect(file.originalname).toBe('evil.jar');
  fs.rmSync(file.path);
});

test('should clean up uploads nobody finished', async () => {
  const id = await createUpload(Buffer.from('x'));
  removeAbandonedUploads();
  const [file] = readUploads(list(id, 1));
  removeAbandonedUploads(Date.now() + 25 * 60 * 60 * 1000);
  expect(fs.existsSync(file.path)).toBe(false);
});
