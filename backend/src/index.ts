import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { initDb } from './db/database';
import { listServers } from './models/Server';
import { syncContainerStates, setBroadcast, setCrashHandler, checkDockerAvailable, sendCommand, isPaused } from './services/DockerManager';
import { init as initMessageScheduler } from './services/MessageScheduler';
import { startServerScheduler } from './services/ServerScheduler';
import { handleCrash } from './services/crashRecovery';
import { startBackupScheduler } from './services/BackupScheduler';
import { removeBedrockCopy, resumeSaving } from './services/worldSaving';
import { startDiskSpaceMonitor } from './services/diskSpace';
import { broadcastToServer, createWsServer } from './ws/wsServer';
import { ApiError } from './errors';
import { errorHandler } from './middleware/errorHandler';
import { refuseForeignRequests } from './middleware/refuseForeignRequests';
import { authMiddleware } from './middleware/auth';
import { requireMcpKey } from './middleware/requireMcpKey';
import { PORT, PUBLIC_DIR, BACKUPS_DIR, CORS_ORIGIN, CORS_ORIGINS, APP_VERSION } from './config';

import authRouter from './routes/auth';
import serversRouter from './routes/servers';
import filesRouter from './routes/files';
import backupsRouter from './routes/backups';
import consoleRouter from './routes/console';
import prismRouter from './routes/prism';
import playersRouter from './routes/players';
import importBackupRouter from './routes/importBackup';
import messagesRouter from './routes/messages';
import schedulesRouter from './routes/schedules';
import crossplayRouter from './routes/crossplay';
import modrinthRouter from './routes/modrinth';
import curseforgeServerRouter, { globalRouter as curseforgeGlobalRouter } from './routes/curseforge';
import imageProxyRouter from './routes/imageProxy';
import modpackUpdateRouter from './routes/modpackUpdate';
import jobsRouter from './routes/jobs';
import diskSpaceRouter from './routes/diskSpace';
import settingsRouter from './routes/settings';
import uploadsRouter from './routes/uploads';
import mcpRouter from './routes/mcp';
import { removePartialFiles } from './utils/removePartialFiles';
import { resetStaleJobs } from './models/Job';

async function main(): Promise<void> {
  initDb();
  resetStaleJobs();
  removePartialFiles(BACKUPS_DIR);

  const app = express();
  if (CORS_ORIGIN) {
    const isWildcard = CORS_ORIGIN === '*';
    app.use(cors({
      origin: isWildcard ? '*' : CORS_ORIGINS,
      // credentials + wildcard is rejected by browsers and is a misconfiguration
      credentials: !isWildcard,
    }));
  }
  app.use('/api', refuseForeignRequests);
  // Has its own key instead of the dashboard's sign-in, checked before anything is read.
  app.use('/mcp', refuseForeignRequests, requireMcpKey, mcpRouter);
  app.use(express.json({ limit: '50mb' }));

  app.use((req, _res, next) => {
    req.body ??= {}; // Express leaves it out when nothing was sent.
    next();
  });

  // Image proxy (public, browser loads images without session cookies)
  app.use('/api/image-proxy', imageProxyRouter);

  // Health check (public)
  app.get('/api/health', async (_req, res) => {
    const dockerAvailable = await checkDockerAvailable();
    res.json({ success: true, data: { dockerAvailable, version: APP_VERSION } });
  });

  // Auth routes are public (login/logout/check)
  app.use('/api/auth', authRouter);

  // All other API routes require authentication
  app.use('/api', authMiddleware);

  // Protected API routes
  app.use('/api/servers', serversRouter);
  app.use('/api/servers/:id/files', filesRouter);
  app.use('/api/servers/:id/backups', backupsRouter);
  app.use('/api/servers/:id/console', consoleRouter);
  app.use('/api/servers/:id/players', playersRouter);
  app.use('/api/prism', prismRouter);
  app.use('/api/backups', importBackupRouter);
  app.use('/api/servers/:id/messages', messagesRouter);
  app.use('/api/servers/:id/schedules', schedulesRouter);
  app.use('/api/servers/:id/crossplay', crossplayRouter);
app.use('/api/servers/:id/modrinth', modrinthRouter);
  app.use('/api/servers/:id/curseforge', curseforgeServerRouter);
  app.use('/api/curseforge', curseforgeGlobalRouter);
  app.use('/api/servers/:id/modpack', modpackUpdateRouter);
  app.use('/api/jobs', jobsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/disk-space', diskSpaceRouter);
  app.use('/api/uploads', uploadsRouter);

  // MCP clients look here for a sign-in page. Without this they would get the dashboard.
  app.use('/.well-known', (_req, _res, next) => next(new ApiError('Not found', 404)));

  // Serve frontend (no auth, the SPA handles the login UI)
  if (fs.existsSync(PUBLIC_DIR)) {
    app.use(express.static(PUBLIC_DIR));
    app.get('/{*page}', (_req, res) => {
      res.sendFile(path.join(PUBLIC_DIR, 'index.html'), { dotfiles: 'allow' });
    });
  }

  app.use(errorHandler);

  const server = http.createServer(app);
  createWsServer(server);

  setBroadcast(broadcastToServer);
  setCrashHandler(handleCrash);
  initMessageScheduler(sendCommand, isPaused);
  startServerScheduler();
  startBackupScheduler();
  startDiskSpaceMonitor();

  const dockerAvailable = await checkDockerAvailable();
  if (!dockerAvailable) {
    console.error("[docker] Docker daemon is unavailable. Check that /var/run/docker.sock is mounted. Server controls won't work.");
  }

  const servers = listServers();
  await syncContainerStates(servers);
  // A backup may have been cut off.
  servers.forEach((server) => {
    removeBedrockCopy(server);
    void resumeSaving(server);
  });

  server.listen(PORT, () => {
    console.log(`Spawnpoint running on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
