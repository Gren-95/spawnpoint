import { expect, test } from 'bun:test';
import { isTooLargeForOneRequest, PIECE_BYTES, sendFilesInPieces } from '../src/api/sendFilesInPieces';

function makeForm(...sizes: number[]): FormData {
  const form = new FormData();
  form.append('path', 'mods');
  sizes.forEach((size, i) => form.append('files', new File([new Uint8Array(size).fill(i + 1)], `${i}.jar`)));
  return form;
}

function fakeServer(failures: { status: number }[] = []) {
  const stored: Record<string, Uint8Array[]> = {};
  const largest = { bytes: 0 };
  const send = async <T>(method: string, path: string, piece: Blob): Promise<T> => {
    const failure = failures.shift();
    if (failure) throw failure;
    largest.bytes = Math.max(largest.bytes, piece.size);
    const id = method === 'POST' ? `id${Object.keys(stored).length}` : path.match(/uploads\/(\w+)/)![1];
    const offset = Number(path.match(/offset=(\d+)/)?.[1] ?? 0);
    (stored[id] ??= [])[offset / PIECE_BYTES] = new Uint8Array(await piece.arrayBuffer());
    return { id } as T;
  };
  return { stored, largest, send };
}

test('should only split forms that are too large', () => {
  expect(isTooLargeForOneRequest(makeForm(1000))).toBe(false);
  expect(isTooLargeForOneRequest(makeForm(PIECE_BYTES))).toBe(true);
  expect(isTooLargeForOneRequest(makeForm(...Array(1000).fill(10)))).toBe(true);
});

test('should send every byte in small pieces and keep the order and other fields', async () => {
  const { stored, largest, send } = fakeServer();
  const sizes = [PIECE_BYTES * 2 + 5, 0, PIECE_BYTES];
  const form = await sendFilesInPieces(makeForm(...sizes), send);
  const uploads = JSON.parse(form.get('uploads') as string) as { id: string; name: string; size: number }[];
  expect(form.get('path')).toBe('mods');
  expect(form.has('files')).toBe(false);
  expect(uploads.map(({ name, size }) => [name, size])).toEqual(sizes.map((size, i) => [`${i}.jar`, size]));
  uploads.forEach(({ id, size }, i) => {
    const bytes = stored[id].flatMap((piece) => [...piece]);
    expect(bytes.length).toBe(size);
    expect(bytes.every((byte) => byte === i + 1)).toBe(true);
  });
  expect(largest.bytes).toBe(PIECE_BYTES);
});

test('should try again when the connection drops, but not when the server refuses', async () => {
  await expect(sendFilesInPieces(makeForm(5), fakeServer([{ status: 0 }, { status: 0 }]).send)).resolves.toBeInstanceOf(FormData);
  await expect(sendFilesInPieces(makeForm(5), fakeServer([{ status: 0 }, { status: 0 }, { status: 0 }]).send)).rejects.toEqual({ status: 0 });
  await expect(sendFilesInPieces(makeForm(5), fakeServer([{ status: 507 }]).send)).rejects.toEqual({ status: 507 });
});
