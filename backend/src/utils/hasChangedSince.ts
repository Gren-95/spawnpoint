import fs from 'fs/promises';
import path from 'path';

/** Looks at when files were last touched on this disk, because copied and unpacked files keep an old modified time. */
export async function hasChangedSince(dir: string, timeMs: number): Promise<boolean> {
  try {
    return await hasNewerFile(dir, timeMs);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return true; // Something was deleted while looking.
    throw err;
  }
}

async function hasNewerFile(dir: string, timeMs: number): Promise<boolean> {
  if ((await fs.lstat(dir)).ctimeMs >= timeMs) return true;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const hasChanged = entry.isDirectory()
      ? await hasNewerFile(full, timeMs)
      : (await fs.lstat(full)).ctimeMs >= timeMs;
    if (hasChanged) return true;
  }
  return false;
}
