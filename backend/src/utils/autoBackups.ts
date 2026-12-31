import path from 'path';
import type { BackupRecord } from '../types';

/** Automatic backups are the only ones kept in a folder per server. */
export const isAutoBackup = ({ filePath, serverId }: BackupRecord): boolean => path.basename(path.dirname(filePath)) === serverId;

/** Oldest first, and never one somebody made by hand or the newest automatic one of a server. */
export function chooseBackupsToDelete(newestFirst: BackupRecord[], maxBytes: number): BackupRecord[] {
  const serversWithNewest = new Set<string>();
  const removable = newestFirst.filter((backup) => {
    if (!isAutoBackup(backup)) return false;
    if (serversWithNewest.has(backup.serverId)) return true;
    serversWithNewest.add(backup.serverId);
    return false;
  });

  let total = newestFirst.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0);
  const chosen: BackupRecord[] = [];
  for (const backup of removable.reverse()) {
    if (total <= maxBytes) break;
    chosen.push(backup);
    total -= backup.sizeBytes;
  }
  return chosen;
}
