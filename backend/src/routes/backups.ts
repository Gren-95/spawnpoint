import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import { nanoid } from 'nanoid';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { getServer } from '../models/Server';
import { listBackups, getBackup, createBackup } from '../models/Backup';
import { detectWorldDirs, detectModpackInfo } from '../services/BackupService';
import { startJob } from '../services/JobRunner';
import { makeBackup, restoreBackup } from '../services/manualBackups';
import { assertNotBusy } from '../utils/serverLock';
import { SERVERS_DIR, BACKUPS_DIR } from '../config';
import { getTimeZone } from '../models/DashboardSettings';
import { getWallClock } from '../utils/getWallClock';
import { removeBackup } from '../services/removeBackup';
import { moveFile } from '../utils/moveFile';
import { attachUploads } from '../middleware/attachUploads';
import { removeUploadsAfter } from '../utils/removeUploadsAfter';
import { ApiError } from '../errors';

const upload = multer({ dest: '/tmp/mc-backups/' });

const router = Router({ mergeParams: true });

router.get('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const serverDir = path.join(SERVERS_DIR, server.id);
    const worldDirs = detectWorldDirs(serverDir);
    const modpackInfo = detectModpackInfo(serverDir);

    res.json({
      success: true,
      data: {
        backups: listBackups(req.params.id),
        worldDirs,
        modpackInfo,
      },
    });
  } catch (err) { next(err); }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const label = (req.body.label as string) || getWallClock(new Date(), getTimeZone()).stamp;
    const type: 'full' | 'world' = req.body.type === 'world' ? 'world' : 'full';
    const announceMessage = typeof req.body.announceMessage === 'string' ? req.body.announceMessage.trim() : '';

    const request = { label, type, announceMessage };

    if (req.body.background === true) {
      assertNotBusy(server.id);
      const job = startJob({ type: 'backup', label: `Back up ${server.name}`, serverId: server.id }, (progress) => makeBackup(server, request, progress));
      res.status(202).json({ success: true, data: job });
      return;
    }
    const record = await makeBackup(server, request, () => undefined);
    res.status(201).json({ success: true, data: record });
  } catch (err) { next(err); }
});

router.get('/:backupId/download', (req: Request, res: Response, next: NextFunction) => {
  try {
    const backup = getBackup(req.params.backupId);
    if (!backup || backup.serverId !== req.params.id) {
      return next(new ApiError('Backup not found', 404));
    }
    res.download(backup.filePath, path.basename(backup.filePath), { dotfiles: 'allow' });
  } catch (err) { next(err); }
});

router.post('/:backupId/restore', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const backup = getBackup(req.params.backupId);
    if (!backup || backup.serverId !== server.id) {
      return next(new ApiError('Backup not found', 404));
    }
    if (!fs.existsSync(backup.filePath)) {
      return next(new ApiError('Backup file missing from disk', 404));
    }

    if (req.body.background === true) {
      assertNotBusy(server.id);
      const job = startJob({ type: 'restore', label: `Restore ${server.name}`, serverId: server.id }, (progress) => restoreBackup(server, backup, progress));
      res.status(202).json({ success: true, data: job });
      return;
    }
    await restoreBackup(server, backup, () => undefined);
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.post('/upload', upload.single('file'), attachUploads, removeUploadsAfter(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    if (!req.file) return next(new ApiError('No file uploaded', 400));

    const originalName = req.file.originalname;
    if (!originalName.endsWith('.tar.gz')) {
      return next(new ApiError('Only .tar.gz backup files are accepted', 400));
    }

    const id = nanoid(10);
    const destPath = path.join(BACKUPS_DIR, `${server.id}-${id}.tar.gz`);
    await moveFile(req.file.path, destPath);

    const type: 'full' | 'world' = originalName.includes('_world_') ? 'world' : 'full';
    const label = originalName.replace(/\.tar\.gz$/, '');
    const sizeBytes = fs.statSync(destPath).size;

    const record = createBackup({ id, serverId: server.id, label, filePath: destPath, sizeBytes, type });
    res.status(201).json({ success: true, data: record });
  } catch (err) { next(err); }
}));

router.delete('/:backupId', (req: Request, res: Response, next: NextFunction) => {
  try {
    const backup = getBackup(req.params.backupId);
    if (!backup || backup.serverId !== req.params.id) {
      return next(new ApiError('Backup not found', 404));
    }
    assertNotBusy(req.params.id);
    removeBackup(backup);
    res.json({ success: true });
  } catch (err) { next(err); }
});

export default router;
