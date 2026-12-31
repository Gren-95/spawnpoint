import fs from 'fs';
import path from 'path';

export const PARTIAL_SUFFIX = '.partial';

/** Clears what a backup left behind when Spawnpoint was stopped halfway. Only right at startup, when none can be running. */
export function removePartialFiles(dir: string): void {
  if (!fs.existsSync(dir)) return;
  for (const file of fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    if (file.endsWith(`.tar.gz${PARTIAL_SUFFIX}`)) fs.rmSync(path.join(dir, file));
  }
}
