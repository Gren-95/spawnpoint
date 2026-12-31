import fs from 'fs';
import { deleteBackup } from '../models/Backup';
import type { BackupRecord } from '../types';

/** The file goes first, so a failure never leaves one behind that Spawnpoint no longer knows about. */
export function removeBackup({ id, filePath }: BackupRecord): void {
  fs.rmSync(filePath, { force: true });
  deleteBackup(id);
}
