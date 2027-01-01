import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import { nanoid } from 'nanoid';
import path from 'path';
import fs from 'fs';
import { listServers, getServer, createServer, updateServer, deleteServer } from '../models/Server';
import {
  startServer, stopServer, restartServer, killServer,
  getServerRuntime, syncContainerStates, removeContainer,
} from '../services/DockerManager';
import { SERVER_TYPES, CrashIssue } from '../types';
import { SERVERS_DIR, BACKUPS_DIR } from '../config';
import { getDefaultFlags, getDefaultOptions, getNextFreePort, getServerDefaults } from '../models/DashboardSettings';
import { getHostDataDir } from '../services/hostDataDir';
import { safePath, readFile, writeFile, parseProperties, stringifyProperties } from '../services/FileService';
import { HORIZON_MC_VERSION } from '../services/horizon';
import { isBedrockVersion } from '../services/bedrock';
import { getStatsHistory } from '../services/statsHistory';
import { listBackups } from '../models/Backup';
import { removeBackup } from '../services/removeBackup';
import { assertNoRunningConflict, assertPortsFree } from '../services/portUse';
import { getGamePorts, isSamePort, parseExtraPorts } from '../utils/serverPorts';
import { checkServerInput } from '../utils/checkServerInput';
import { hideSecrets } from '../utils/hideSecrets';
import { withSavedWorld } from '../services/worldSaving';
import { getFolderBytes } from '../utils/getFolderBytes';
import { assertNotBusy, withServerLock } from '../utils/serverLock';
import { ApiError } from '../errors';

const router = Router();

router.get('/', (_req, res) => {
  const servers = listServers().map(s => ({
    ...hideSecrets(s),
    runtime: getServerRuntime(s.id),
  }));
  res.json({ success: true, data: servers });
});

router.get('/:id', (req, res, next) => {
  const server = getServer(req.params.id);
  if (!server) return next(new ApiError('Server not found', 404));
  res.json({ success: true, data: { ...hideSecrets(server), runtime: getServerRuntime(server.id) } });
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, type, mcVersion, port, memoryMb, jvmFlags, javaVersion } = req.body as {
      name: string; type: string; mcVersion: string;
      port?: number; memoryMb?: number; jvmFlags?: string; javaVersion?: string;
    };

    if (!name || !type || !mcVersion) {
      return next(new ApiError('name, type, mcVersion required', 400));
    }
    checkServerInput(req.body);

    if (type === 'horizon' && mcVersion !== HORIZON_MC_VERSION) {
      return next(new ApiError(`Horizon only runs Minecraft ${HORIZON_MC_VERSION}`, 400));
    }
    if (type === 'bedrock' && !isBedrockVersion(mcVersion)) {
      return next(new ApiError('Use "latest" or a full Bedrock version, such as 1.26.71.1', 400));
    }

    const id = nanoid(10);
    const hostDirectory = path.join(await getHostDataDir(), 'servers', id);
    fs.mkdirSync(path.join(SERVERS_DIR, id), { recursive: true });

    const defaults = getServerDefaults();
    const chosenJava = javaVersion ?? defaults.javaVersion;
    const server = createServer({
      id,
      name,
      type: type as typeof SERVER_TYPES[number],
      mcVersion,
      loaderVersion: null,
      ...getDefaultOptions(),
      port: port ?? getNextFreePort(type as typeof SERVER_TYPES[number]),
      memoryMb: memoryMb ?? defaults.memoryMb,
      jvmFlags: jvmFlags ?? getDefaultFlags(chosenJava),
      javaVersion: chosenJava,
      rconPassword: nanoid(24),
      hostDirectory,
      modpackSource: null,
      modpackProjectId: null,
      modpackVersionId: null,
      modpackSlug: null,
    });

    res.status(201).json({ success: true, data: hideSecrets(server) });
  } catch (err) { next(err); }
});

router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    checkServerInput(req.body);

    const extraPorts = req.body.extraPorts === undefined ? server.extraPorts : parseExtraPorts(req.body.extraPorts, server.type);
    const gamePort = req.body.port ?? server.port;
    if (getGamePorts({ type: server.type, port: gamePort }).some((game) => extraPorts.some((extra) => isSamePort(extra, game)))) {
      return next(new ApiError(`Port ${gamePort} is already the port players join on`, 400));
    }
    await assertPortsFree(extraPorts.filter((port) => !server.extraPorts.some((open) => isSamePort(open, port))), server.id);

    const updated = updateServer(server.id, { ...req.body, extraPorts });

    // If rconPassword changed, propagate to server.properties
    if (req.body.rconPassword && typeof req.body.rconPassword === 'string') {
      const serverDir = path.join(SERVERS_DIR, server.id);
      try {
        const existing = readFile(serverDir, 'server.properties');
        const props = parseProperties(existing);
        props['rcon.password'] = req.body.rconPassword;
        writeFile(serverDir, 'server.properties', stringifyProperties(props));
      } catch { /* file may not exist yet, that's fine, it'll be created on first start */ }
    }

    res.json({ success: true, data: updated && hideSecrets(updated) });
  } catch (err) { next(err); }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    assertNotBusy(server.id);

    const rt = getServerRuntime(server.id);
    if (rt.status === 'running' || rt.status === 'starting') {
      await stopServer(server.id);
    }
    if (rt.status === 'stopping') return next(new ApiError('Wait until the server has stopped, then delete it', 409));
    await removeContainer(server.id);

    if (req.query.wipe === 'true') {
      const serverLocalDir = path.join(SERVERS_DIR, server.id);
      if (fs.existsSync(serverLocalDir)) fs.rmSync(serverLocalDir, { recursive: true });
    }

    if (req.query.backups === 'true') {
      listBackups(server.id).forEach(removeBackup);
      fs.rmSync(path.join(BACKUPS_DIR, server.id), { recursive: true, force: true });
    }

    deleteServer(server.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

// Duplicate server (copies all files, server must be stopped)
router.post('/:id/duplicate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    const rt = getServerRuntime(server.id);
    if (rt.status !== 'stopped' && rt.status !== 'crashed') {
      return next(new ApiError('Server must be stopped before duplicating', 409));
    }

    const { nanoid } = await import('nanoid');
    const newId = nanoid(10);
    const destDir = path.join(SERVERS_DIR, newId);
    const hostDirectory = path.join(await getHostDataDir(), 'servers', newId);

    await withServerLock(server.id, 'copy', async () => {
      try {
        await withSavedWorld(server, (srcDir) => fs.promises.cp(srcDir, destDir, { recursive: true }));
      } catch (err) {
        fs.rmSync(destDir, { recursive: true, force: true });
        throw err;
      }
    });

    const copy = createServer({
      ...server,
      id: newId,
      name: `${server.name} (copy)`,
      rconPassword: nanoid(24),
      hostDirectory,
    });

    res.status(201).json({ success: true, data: hideSecrets(copy) });
  } catch (err) { next(err); }
});

// The last hour, for the charts
router.get('/:id/stats', (req: Request, res: Response, next: NextFunction) => {
  const server = getServer(req.params.id);
  if (!server) return next(new ApiError('Server not found', 404));
  res.json({ success: true, data: getStatsHistory(server.id) });
});

// Disk usage
router.get('/:id/disk-usage', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    const [serverFiles, backups] = await Promise.all([SERVERS_DIR, BACKUPS_DIR].map((dir) => getFolderBytes(path.join(dir, server.id))));
    res.json({ success: true, data: { serverFiles, backups, total: serverFiles + backups } });
  } catch (err) { next(err); }
});

function isNewerVersion(latest: string, current: string): boolean {
  const parse = (v: string) => v.split('.').map((n) => parseInt(n, 10) || 0);
  const l = parse(latest);
  const c = parse(current);
  for (let i = 0; i < Math.max(l.length, c.length); i++) {
    const lv = l[i] ?? 0;
    const cv = c[i] ?? 0;
    if (lv > cv) return true;
    if (lv < cv) return false;
  }
  return false;
}

// MC version check, cached manifest from Mojang
let versionCache: { latestRelease: string; latestSnapshot: string; fetchedAt: number } | null = null;

router.get('/:id/version-check', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const now = Date.now();
    if (!versionCache || now - versionCache.fetchedAt > 6 * 60 * 60 * 1000) {
      const resp = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
      if (!resp.ok) throw new Error('Failed to fetch Mojang version manifest');
      const manifest = await resp.json() as { latest: { release: string; snapshot: string } };
      versionCache = { latestRelease: manifest.latest.release, latestSnapshot: manifest.latest.snapshot, fetchedAt: now };
    }

    res.json({
      success: true,
      data: {
        current: server.mcVersion,
        latestRelease: versionCache.latestRelease,
        latestSnapshot: versionCache.latestSnapshot,
        hasUpdate: isNewerVersion(versionCache.latestRelease, server.mcVersion),
      },
    });
  } catch (err) { next(err); }
});

// Server lifecycle
router.post('/:id/start', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    assertNoRunningConflict(server);
    await startServer(server);
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.post('/:id/stop', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    await stopServer(server.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.post('/:id/restart', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    await restartServer(server);
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.post('/:id/kill', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    await killServer(server.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

// Remove mods identified in crash diagnosis as client-only, then clear diagnosis
router.post('/:id/fix-crash', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const rt = getServerRuntime(server.id);
    const issues = rt.crashDiagnosis ?? [];
    const removed: string[] = [];

    const serverDir = path.join(SERVERS_DIR, server.id);
    for (const issue of issues as CrashIssue[]) {
      if (issue.type === 'client_only_mod' && issue.modFile) {
        const modPath = safePath(path.join(serverDir, 'mods'), issue.modFile);
        if (fs.existsSync(modPath)) {
          fs.unlinkSync(modPath);
          removed.push(issue.modFile);
        }
      }
    }

    res.json({ success: true, data: { removed } });
  } catch (err) { next(err); }
});

export default router;
