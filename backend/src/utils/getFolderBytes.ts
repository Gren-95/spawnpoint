import fs from 'fs/promises';
import path from 'path';

/** Files that disappear while a server runs count as nothing. */
export async function getFolderBytes(dir: string): Promise<number> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(ignoreMissing([]));
  let bytes = 0;
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    bytes += entry.isDirectory()
      ? await getFolderBytes(full)
      : await fs.lstat(full).then(({ size }) => size).catch(ignoreMissing(0));
  }
  return bytes;
}

const ignoreMissing = <T>(fallback: T) => (err: NodeJS.ErrnoException): T => {
  if (err.code === 'ENOENT') return fallback;
  throw err;
};
