import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { nanoid } from 'nanoid';
import { getServer } from '../models/Server';
import { javaForMcVersion } from './prism';
import { SERVERS_DIR } from '../config';
import { ApiError } from '../errors';
import { getModsDir } from '../utils/getModsDir';
import { readZipEntry } from '../utils/readZip';
import { safePath } from '../services/FileService';
import {
  cfEnabled, cfGet, cfPost, cfFingerprint,
  LOADER_TYPES, GAME_ID, CLASS_MOD, CLASS_MODPACK,
} from '../services/CurseForgeClient';

// ── Global router (mounted at /api/curseforge) ────────────────────────────────

export const globalRouter = Router();

globalRouter.get('/status', (_req: Request, res: Response) => {
  res.json({ success: true, data: { enabled: cfEnabled() } });
});

const PACK_PAGE_SIZE = 20;

globalRouter.get('/modpacks/search', async (req: Request, res: Response, next: NextFunction) => {
  if (!cfEnabled()) return next(new ApiError('CurseForge API key not configured', 503));
  try {
    const q = (req.query.q as string) ?? '';
    const offset = parseInt((req.query.offset as string) ?? '0', 10) || 0;

    const resp = await cfGet<{ data: unknown[]; pagination: { totalCount: number } }>(
      `/mods/search?gameId=${GAME_ID}&classId=${CLASS_MODPACK}&searchFilter=${encodeURIComponent(q)}&pageSize=${PACK_PAGE_SIZE}&index=${offset}&sortField=2&sortOrder=desc`
    );

    res.json({ success: true, data: { hits: resp.data, total: resp.pagination.totalCount } });
  } catch (err) { next(err); }
});

globalRouter.get('/modpacks/versions/:projectId', async (req: Request, res: Response, next: NextFunction) => {
  if (!cfEnabled()) return next(new ApiError('CurseForge API key not configured', 503));
  try {
    const resp = await cfGet<{ data: unknown[] }>(`/mods/${req.params.projectId}/files?pageSize=50&sortField=2&sortOrder=desc`);
    res.json({ success: true, data: resp.data });
  } catch (err) { next(err); }
});

function suggestMemoryMb(modCount: number): number {
  if (modCount < 30)  return 2048;
  if (modCount < 80)  return 3072;
  if (modCount < 150) return 4096;
  if (modCount < 250) return 6144;
  return 8192;
}

globalRouter.get('/modpacks/:projectId/files/:fileId/estimate-memory', async (req: Request, res: Response, next: NextFunction) => {
  if (!cfEnabled()) return next(new ApiError('CurseForge API key not configured', 503));
  try {
    const { projectId, fileId } = req.params;
    const fileResp = await cfGet<{ data: { downloadUrl: string | null } }>(`/mods/${projectId}/files/${fileId}`);
    const { downloadUrl } = fileResp.data;
    if (!downloadUrl) {
      return res.json({ success: true, data: { modCount: 0, suggestedMemoryMb: 4096, suggestedJavaVersion: '21' } });
    }

    const tmpPath = path.join(os.tmpdir(), `cf-est-${nanoid(8)}.zip`);
    try {
      const resp = await fetch(downloadUrl, { headers: { 'User-Agent': 'Spawnpoint/1.0' } });
      if (!resp.ok) throw new Error(`Download failed: ${resp.status}`);
      fs.writeFileSync(tmpPath, Buffer.from(await resp.arrayBuffer()));

      const raw = await readZipEntry(tmpPath, 'manifest.json');
      const manifest = JSON.parse(raw.toString('utf8')) as {
        files?: unknown[];
        minecraft?: { version?: string };
      };
      const modCount = (manifest.files ?? []).length;
      const mcVersion = manifest.minecraft?.version ?? '';
      const suggestedJavaVersion = mcVersion ? javaForMcVersion(mcVersion) : '21';

      res.json({ success: true, data: { modCount, suggestedMemoryMb: suggestMemoryMb(modCount), mcVersion, suggestedJavaVersion } });
    } finally {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    }
  } catch (err) { next(err); }
});

// ── Per-server router (mounted at /api/servers/:id/curseforge) ────────────────

const serverRouter = Router({ mergeParams: true });
export default serverRouter;

const MOD_PAGE_SIZE = 20;

// Only mod-capable loaders are supported by CurseForge
const SUPPORTED_LOADERS = new Set(Object.keys(LOADER_TYPES));

serverRouter.get('/search', async (req: Request, res: Response, next: NextFunction) => {
  if (!cfEnabled()) return next(new ApiError('CurseForge API key not configured', 503));
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    if (!SUPPORTED_LOADERS.has(server.type)) {
      return res.json({ success: true, data: { hits: [], total: 0 } });
    }

    const q = (req.query.q as string) ?? '';
    const offset = parseInt((req.query.offset as string) ?? '0', 10) || 0;
    const resp = await cfGet<{ data: unknown[]; pagination: { totalCount: number } }>(
      `/mods/search?gameId=${GAME_ID}&classId=${CLASS_MOD}&gameVersion=${encodeURIComponent(server.mcVersion)}&modLoaderTypes=${encodeURIComponent(JSON.stringify(LOADER_TYPES[server.type]))}&searchFilter=${encodeURIComponent(q)}&pageSize=${MOD_PAGE_SIZE}&index=${offset}&sortField=2&sortOrder=desc`
    );

    res.json({ success: true, data: { hits: resp.data, total: resp.pagination.totalCount } });
  } catch (err) { next(err); }
});

serverRouter.get('/versions/:modId', async (req: Request, res: Response, next: NextFunction) => {
  if (!cfEnabled()) return next(new ApiError('CurseForge API key not configured', 503));
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const answers = await Promise.all((LOADER_TYPES[server.type] ?? []).map((loader) => cfGet<{ data: { id: number }[] }>(
      `/mods/${encodeURIComponent(req.params.modId)}/files?gameVersion=${encodeURIComponent(server.mcVersion)}&modLoaderType=${loader}&pageSize=10&sortField=2&sortOrder=desc`
    )));
    // One file can be for both loaders.
    const files = new Map(answers.flatMap(({ data }) => data).map((file) => [file.id, file]));
    res.json({ success: true, data: [...files.values()] });
  } catch (err) { next(err); }
});

serverRouter.post('/install', async (req: Request, res: Response, next: NextFunction) => {
  if (!cfEnabled()) return next(new ApiError('CurseForge API key not configured', 503));
  try {
    const { fileUrl, fileName } = req.body as { fileUrl: string; fileName: string };
    if (!fileUrl || !fileName) return next(new ApiError('fileUrl and fileName are required', 400));
    if (!fileUrl.startsWith('https://edge.forgecdn.net/') && !fileUrl.startsWith('https://mediafilez.forgecdn.net/')) {
      return next(new ApiError('Only CurseForge CDN URLs are accepted', 400));
    }

    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const serverDir = path.join(SERVERS_DIR, req.params.id);
    const modsDir = getModsDir(serverDir, server.type);
    fs.mkdirSync(modsDir, { recursive: true });

    const resp = await fetch(fileUrl, { headers: { 'User-Agent': 'Spawnpoint/1.0' } });
    if (!resp.ok) throw new Error(`Download failed: ${resp.status}`);
    fs.writeFileSync(safePath(modsDir, path.basename(fileName)), Buffer.from(await resp.arrayBuffer()));

    res.json({ success: true });
  } catch (err) { next(err); }
});

// Fingerprint all JARs and return map of { projectId: fileName }
serverRouter.get('/installed-ids', async (req: Request, res: Response, next: NextFunction) => {
  if (!cfEnabled()) return next(new ApiError('CurseForge API key not configured', 503));
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    const serverDir = path.join(SERVERS_DIR, req.params.id);
    const modsDir = getModsDir(serverDir, server.type);

    if (!fs.existsSync(modsDir)) return res.json({ success: true, data: {} });

    const jars = fs.readdirSync(modsDir).filter((f) => f.endsWith('.jar'));
    if (!jars.length) return res.json({ success: true, data: {} });

    const fingerprintToFile = new Map<number, string>();
    for (const jar of jars) {
      try {
        const buf = fs.readFileSync(path.join(modsDir, jar));
        fingerprintToFile.set(cfFingerprint(buf), jar);
      } catch { /* skip unreadable files */ }
    }

    const resp = await cfPost<{ data: { exactMatches: { file: { modId: number; fileFingerprint: number } }[] } }>(
      '/fingerprints',
      { fingerprints: Array.from(fingerprintToFile.keys()) }
    );

    const result: Record<number, string> = {};
    for (const match of resp.data.exactMatches ?? []) {
      const fileName = fingerprintToFile.get(match.file.fileFingerprint);
      if (fileName) result[match.file.modId] = fileName;
    }

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});
