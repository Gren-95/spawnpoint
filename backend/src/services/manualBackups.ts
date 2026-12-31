import path from 'path';
import { nanoid } from 'nanoid';
import { BACKUPS_DIR, SERVERS_DIR } from '../config';
import { ApiError } from '../errors';
import { createBackup } from '../models/Backup';
import type { BackupRecord, ServerConfig } from '../types';
import { withServerLock } from '../utils/serverLock';
import { createBackupArchive, createWorldBackupArchive, restoreBackupArchive } from './BackupService';
import { getServerRuntime, sendCommand, startServer, stopServer } from './DockerManager';
import { withSavedWorld } from './worldSaving';

export type Progress = (percent: number, step: string) => void;

interface BackupRequest {
  label: string;
  type: 'full' | 'world';
  announceMessage: string;
}

export function makeBackup(server: ServerConfig, { label, type, announceMessage }: BackupRequest, progress: Progress): Promise<BackupRecord> {
  return withServerLock(server.id, 'backup', async () => {
    if (announceMessage && getServerRuntime(server.id).status === 'running') {
      try { await sendCommand(server, `say ${announceMessage}`); } catch { /* best-effort */ }
    }

    const id = nanoid(10);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    const safeName = server.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filePath = path.join(BACKUPS_DIR, `${safeName}_${type}_${timestamp}_${id}.tar.gz`);
    const archive = type === 'world' ? createWorldBackupArchive : createBackupArchive;
    const sizeBytes = await withSavedWorld(server, () => archive(path.join(SERVERS_DIR, server.id), filePath, (percent) => progress(percent, 'Packing files…')));
    return createBackup({ id, serverId: server.id, label, filePath, sizeBytes, type });
  });
}

const CHECK_SHARE = 0.4; // Checking reads the whole backup once, unpacking reads it again and writes.

export async function restoreBackup(server: ServerConfig, backup: BackupRecord, progress: Progress): Promise<void> {
  let wasRunning = false;

  async function stopIfRunning() {
    const { status } = getServerRuntime(server.id);
    if (status === 'stopping') throw new ApiError('Wait until the server has stopped, then restore again', 409);
    wasRunning = status === 'running' || status === 'starting';
    if (!wasRunning) return;
    progress(CHECK_SHARE * 100, 'Stopping the server…');
    await stopServer(server.id);
  }

  await withServerLock(server.id, 'restore', () => restoreBackupArchive(backup.filePath, path.join(SERVERS_DIR, server.id), backup.type, {
    onCheckPercent: (percent) => progress(percent * CHECK_SHARE, 'Checking the backup…'),
    beforeReplacing: stopIfRunning,
    onUnpackPercent: (percent) => progress(CHECK_SHARE * 100 + percent * (1 - CHECK_SHARE), 'Unpacking files…'),
  }));
  if (!wasRunning) return;
  progress(100, 'Starting the server…');
  await startServer(server);
}
