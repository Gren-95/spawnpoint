import path from 'path';
import { nanoid } from 'nanoid';
import { listServers, updateServer } from '../models/Server';
import { listAllBackups, listBackups, createBackup } from '../models/Backup';
import { getBackupRules } from '../models/BackupRules';
import { getTimeZone } from '../models/DashboardSettings';
import { SERVERS_DIR, BACKUPS_DIR } from '../config';
import type { BackupRecord, ServerConfig } from '../types';
import { chooseBackupsToDelete, isAutoBackup } from '../utils/autoBackups';
import { getWallClock } from '../utils/getWallClock';
import { hasChangedSince } from '../utils/hasChangedSince';
import { isBusy, withServerLock } from '../utils/serverLock';
import { isBackupDue } from '../utils/isBackupDue';
import { createBackupArchive } from './BackupService';
import { DISCORD_COLORS } from './discord';
import { setBackingUp } from './DockerManager';
import { notify } from './notify';
import { withSavedWorld } from './worldSaving';
import { removeBackup } from './removeBackup';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const BYTES_PER_GB = 1024 ** 3;

const failing = new Set<string>(); // Told about already. It retries every few minutes, and one message is enough.
let interval: NodeJS.Timeout | null = null;
let isChecking = false;

export function startBackupScheduler(): void {
  if (interval) return;
  interval = setInterval(check, CHECK_INTERVAL_MS);
  console.log('[BackupScheduler] Started');
}

async function check(): Promise<void> {
  if (isChecking) return; // A big server can take longer than the time between checks.
  isChecking = true;
  try {
    for (const server of listServers()) {
      if (server.backupEnabled) await backUpIfNeeded(server);
    }
  } finally {
    isChecking = false;
  }
}

async function needsBackup(server: ServerConfig): Promise<boolean> {
  const lastAt = server.backupLastAt ? new Date(server.backupLastAt).getTime() : 0;
  const clock = getWallClock(new Date(), getTimeZone());
  if (!isBackupDue(Date.now() - lastAt, server.backupIntervalHours, getBackupRules().quietHours, clock)) return false;
  if (!listBackups(server.id).some(isAutoBackup)) return true;
  return hasChangedSince(path.join(SERVERS_DIR, server.id), lastAt);
}

async function backUpIfNeeded(server: ServerConfig): Promise<void> {
  try {
    if (isBusy(server.id) || !await needsBackup(server) || isBusy(server.id)) return; // Looking for changes can take a while.
    setBackingUp(server.id, true);
    await withServerLock(server.id, 'backup', () => runAutoBackup(server)).finally(() => setBackingUp(server.id, false));
    failing.delete(server.id);
  } catch (err) {
    console.error(`[BackupScheduler] Auto-backup failed for "${server.name}":`, err);
    if (failing.has(server.id)) return;
    failing.add(server.id);
    void notify('backupFailed', {
      title: `Backup of ${server.name} failed`, color: DISCORD_COLORS.bad,
      description: 'Spawnpoint keeps trying. No more messages until one works.',
    });
  }
}

async function runAutoBackup(server: ServerConfig): Promise<void> {
  console.log(`[BackupScheduler] Running auto-backup for "${server.name}"`);
  const startedAt = new Date(); // Whatever changes while it runs belongs to the next one.
  const { stamp } = getWallClock(startedAt, getTimeZone());
  const id = nanoid(10);
  const safeName = server.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filePath = path.join(BACKUPS_DIR, server.id, `${safeName}_auto_${stamp.replace(' ', '_').replace(':', '-')}_${id}.tar.gz`);

  const sizeBytes = await withSavedWorld(server, () => createBackupArchive(path.join(SERVERS_DIR, server.id), filePath));
  createBackup({ id, serverId: server.id, label: `Auto ${stamp}`, filePath, sizeBytes, type: 'full' });
  updateServer(server.id, { backupLastAt: startedAt.toISOString() });

  listBackups(server.id).filter(isAutoBackup).slice(server.backupRetainCount).forEach(removeOldBackup);
  const { maxTotalGb } = getBackupRules();
  if (maxTotalGb) chooseBackupsToDelete(listAllBackups(), maxTotalGb * BYTES_PER_GB).forEach(removeOldBackup);
}

function removeOldBackup(backup: BackupRecord): void {
  removeBackup(backup);
  console.log(`[BackupScheduler] Removed old backup "${backup.label}"`);
}
