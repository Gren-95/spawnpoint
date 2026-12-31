/**
 * Background job runner.
 * Jobs are stored in SQLite and progress is broadcast over WebSocket.
 */

import path from 'path';
import fs from 'fs';
import os from 'os';
import { nanoid } from 'nanoid';
import { createJob, updateJob, getJob } from '../models/Job';
import { broadcastAll } from '../ws/wsServer';
import { importMrpack } from './MrpackImporter';
import { importCurseForgeModpack } from './CurseForgeModpackImporter';
import { cfGet } from './CurseForgeClient';
import { createServer, getServer, updateServer } from '../models/Server';
import { createBackup } from '../models/Backup';
import { createBackupArchive } from './BackupService';
import { stopServer, startServer, getServerRuntime } from './DockerManager';
import { SERVERS_DIR, BACKUPS_DIR } from '../config';
import { getDefaultFlags, getDefaultOptions, getNextFreePort, getServerDefaults } from '../models/DashboardSettings';
import { getHostDataDir } from './hostDataDir';
import { DISCORD_COLORS } from './discord';
import { notify } from './notify';
import { getModsDir } from '../utils/getModsDir';
import { withServerLock } from '../utils/serverLock';
import type { JobRecord, JobType, ServerConfig } from '../types';

type Progress = (progress: number, step: string) => void;

function emit(job: JobRecord): void {
  broadcastAll({ type: 'job_update', job });
}

function notifyInstall(job: JobRecord, outcome: string, color: number, description?: string): void {
  if (job.type !== 'install_modpack' && job.type !== 'update_modpack') return;
  void notify('install', { title: `${job.label}: ${outcome}`, description, color });
}

/** Runs in the background. The returned job is followed through job_update messages. */
export function startJob(data: Parameters<typeof createJob>[0], fn: (progress: Progress) => Promise<unknown>): JobRecord {
  const job = createJob(data);
  void run(job.id, fn);
  return getJob(job.id)!;
}

async function run(jobId: string, fn: (progress: Progress) => Promise<unknown>): Promise<void> {
  const started = updateJob(jobId, { status: 'running', progress: 0, step: 'Starting…' });
  if (started) emit(started);

  try {
    let last = '';
    const progress: Progress = (exact, step) => {
      const p = Math.floor(exact);
      if (last === `${p} ${step}`) return; // Packing reports every single file.
      last = `${p} ${step}`;
      const updated = updateJob(jobId, { progress: p, step });
      if (updated) emit(updated);
    };
    const result = await fn(progress);
    const done = updateJob(jobId, { status: 'done', progress: 100, step: 'Complete', result });
    if (done) {
      emit(done);
      notifyInstall(done, 'done', DISCORD_COLORS.good);
    }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const failed = updateJob(jobId, { status: 'failed', step: 'Failed', error });
    if (failed) {
      emit(failed);
      notifyInstall(failed, 'failed', DISCORD_COLORS.bad, error);
    }
  }
}

/** Leaves no half-filled folder behind when the import fails. */
async function importIntoNewServer<T>(importPack: (packPath: string, serverDir: string) => Promise<T>, packPath: string, serverDir: string): Promise<T> {
  fs.mkdirSync(serverDir, { recursive: true });
  try {
    return await importPack(packPath, serverDir);
  } catch (err) {
    fs.rmSync(serverDir, { recursive: true, force: true });
    throw err;
  } finally {
    fs.rmSync(packPath, { force: true });
  }
}

export function enqueueInstallModrinth(params: {
  packUrl: string;
  name?: string;
  port?: number;
  memoryMb?: number;
  javaVersion?: string;
  projectId?: string | null;
  versionId?: string | null;
}): JobRecord {
  const displayName = params.name ?? 'modpack';
  const job = createJob({ type: 'install_modpack' as JobType, label: `Install ${displayName}` });

  run(job.id, async (progress) => {
    progress(5, 'Downloading pack…');
    const tmpPath = path.join(os.tmpdir(), `mrpack-${nanoid(10)}.mrpack`);
    const resp = await fetch(params.packUrl, { headers: { 'User-Agent': 'Spawnpoint/1.0' } });
    if (!resp.ok) throw new Error(`Download failed: ${resp.status}`);
    fs.writeFileSync(tmpPath, Buffer.from(await resp.arrayBuffer()));

    progress(25, 'Installing mods…');
    const id = nanoid(10);
    const serverLocalDir = path.join(SERVERS_DIR, id);
    const hostDirectory = path.join(await getHostDataDir(), 'servers', id);
    const result = await importIntoNewServer(importMrpack, tmpPath, serverLocalDir);

    progress(90, 'Creating server…');
    const serverName = params.name || result.name;
    const defaults = getServerDefaults();
    const javaVersion = params.javaVersion ?? defaults.javaVersion;
    const server = createServer({
      id,
      name: serverName,
      type: result.serverType,
      mcVersion: result.mcVersion,
      loaderVersion: result.loaderVersion ?? null,
      ...getDefaultOptions(),
      port: params.port ?? getNextFreePort(),
      memoryMb: params.memoryMb ?? 4096,
      jvmFlags: getDefaultFlags(javaVersion),
      javaVersion,
      rconPassword: nanoid(24),
      hostDirectory,
      modpackSource: 'modrinth',
      modpackProjectId: params.projectId ?? null,
      modpackVersionId: params.versionId ?? null,
      modpackSlug: serverName,
    });

    // Store server ID in job record so frontend can navigate
    updateJob(job.id, { serverId: server.id });
    return { serverId: server.id };
  });

  return getJob(job.id)!;
}

export function enqueueInstallCurseForge(params: {
  projectId: number;
  fileId: number;
  name?: string;
  port?: number;
  memoryMb?: number;
  javaVersion?: string;
}): JobRecord {
  const displayName = params.name ?? 'modpack';
  const job = createJob({ type: 'install_modpack' as JobType, label: `Install ${displayName}` });

  run(job.id, async (progress) => {
    progress(5, 'Fetching download URL…');
    const fileResp = await cfGet<{ data: { downloadUrl: string | null; fileName: string } }>(
      `/mods/${params.projectId}/files/${params.fileId}`
    );
    if (!fileResp.data.downloadUrl) {
      throw new Error("This modpack file isn't available for direct download from CurseForge.");
    }

    progress(15, 'Downloading pack…');
    const tmpPath = path.join(os.tmpdir(), `cf-modpack-${nanoid(10)}.zip`);
    const dlResp = await fetch(fileResp.data.downloadUrl, { headers: { 'User-Agent': 'Spawnpoint/1.0' } });
    if (!dlResp.ok) throw new Error(`Download failed: ${dlResp.status}`);
    fs.writeFileSync(tmpPath, Buffer.from(await dlResp.arrayBuffer()));

    progress(25, 'Installing mods…');
    const id = nanoid(10);
    const serverLocalDir = path.join(SERVERS_DIR, id);
    const hostDirectory = path.join(await getHostDataDir(), 'servers', id);
    const result = await importIntoNewServer(importCurseForgeModpack, tmpPath, serverLocalDir);

    progress(90, 'Creating server…');
    const serverName = params.name || result.name;
    const defaults = getServerDefaults();
    const javaVersion = params.javaVersion ?? defaults.javaVersion;
    const server = createServer({
      id,
      name: serverName,
      type: result.serverType,
      mcVersion: result.mcVersion,
      loaderVersion: result.loaderVersion ?? null,
      ...getDefaultOptions(),
      port: params.port ?? getNextFreePort(),
      memoryMb: params.memoryMb ?? 4096,
      jvmFlags: getDefaultFlags(javaVersion),
      javaVersion,
      rconPassword: nanoid(24),
      hostDirectory,
      modpackSource: 'curseforge',
      modpackProjectId: String(params.projectId),
      modpackVersionId: String(params.fileId),
      modpackSlug: serverName,
    });

    updateJob(job.id, { serverId: server.id });
    return { serverId: server.id };
  });

  return getJob(job.id)!;
}

export function enqueueUpdateModpack(params: {
  serverId: string;
  versionId: string;
}): JobRecord {
  const server = getServer(params.serverId);
  const label = server
    ? `Update ${server.modpackSlug ?? server.name}`
    : 'Update modpack';

  const job = createJob({ type: 'update_modpack' as JobType, label, serverId: params.serverId });

  run(job.id, (progress) => updateModpack(params.serverId, params.versionId, progress));

  return getJob(job.id)!;
}

async function findPackAddress({ modpackSource, modpackProjectId }: ServerConfig, versionId: string): Promise<string> {
  if (modpackSource === 'modrinth') {
    const res = await fetch(`https://api.modrinth.com/v2/version/${encodeURIComponent(versionId)}`, {
      headers: { 'User-Agent': 'Spawnpoint/1.0 (self-hosted MC manager)' },
    });
    if (!res.ok) throw new Error(`Modrinth version fetch failed: ${res.status}`);
    const { files } = await res.json() as { files: { url: string; primary: boolean }[] };
    const file = files.find(({ primary }) => primary) ?? files[0];
    if (!file) throw new Error('No downloadable file found for this version');
    return file.url;
  }
  const { data } = await cfGet<{ data: { downloadUrl: string | null } }>(`/mods/${modpackProjectId}/files/${encodeURIComponent(versionId)}`);
  if (!data.downloadUrl) throw new Error('CurseForge: file not available for direct download');
  return data.downloadUrl;
}

async function downloadPack(server: ServerConfig, versionId: string): Promise<string> {
  const res = await fetch(await findPackAddress(server, versionId), { headers: { 'User-Agent': 'Spawnpoint/1.0' } });
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  const packPath = path.join(os.tmpdir(), `modpack-update-${nanoid(10)}`);
  await fs.promises.writeFile(packPath, Buffer.from(await res.arrayBuffer()));
  return packPath;
}

async function backUpBeforeUpdate(server: ServerConfig, serverDir: string): Promise<string> {
  const id = nanoid(10);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
  const safeName = server.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filePath = path.join(BACKUPS_DIR, `${safeName}_pre-update_${timestamp}_${id}.tar.gz`);
  const sizeBytes = await createBackupArchive(serverDir, filePath);
  createBackup({ id, serverId: server.id, label: `Pre-update backup (${server.modpackSlug ?? server.modpackSource})`, filePath, sizeBytes, type: 'full' });
  return id;
}

function removeMods(modsDir: string): void {
  if (!fs.existsSync(modsDir)) return;
  for (const entry of fs.readdirSync(modsDir, { withFileTypes: true })) {
    if (entry.isFile()) fs.rmSync(path.join(modsDir, entry.name));
  }
}

/** Nothing is removed until the new pack has arrived and a backup is made. */
async function updateModpack(serverId: string, versionId: string, progress: Progress) {
  const server = getServer(serverId);
  if (!server) throw new Error('Server not found');
  if (!server.modpackSource || !server.modpackProjectId) throw new Error('No tracked modpack source');
  const serverDir = path.join(SERVERS_DIR, serverId);
  let wasRunning = false;
  let hasChanged = false;

  try {
    const result = await withServerLock(serverId, 'update', async () => {
      progress(5, 'Downloading new version…');
      const packPath = await downloadPack(server, versionId);
      try {
        const { status } = getServerRuntime(serverId);
        wasRunning = status === 'running' || status === 'starting';
        if (wasRunning) {
          progress(20, 'Stopping server…');
          await stopServer(serverId);
        }
        progress(30, 'Creating backup…');
        const backupId = await backUpBeforeUpdate(server, serverDir);

        progress(60, 'Installing mods…');
        hasChanged = true;
        removeMods(getModsDir(serverDir, server.type));
        const importPack = server.modpackSource === 'modrinth' ? importMrpack : importCurseForgeModpack;
        const { mcVersion, serverType, loaderVersion, modsDownloaded } = await importPack(packPath, serverDir);
        updateServer(serverId, { modpackVersionId: versionId, loaderVersion: loaderVersion ?? null, mcVersion, type: serverType });
        return { serverId, backupCreated: true, backupId, modsDownloaded };
      } finally {
        fs.rmSync(packPath, { force: true });
      }
    });
    if (wasRunning) {
      progress(95, 'Restarting server…');
      await startServer(getServer(serverId)!);
    }
    return result;
  } catch (err) {
    if (hasChanged) throw new Error(`${(err as Error).message}. The server is off. Restore the pre-update backup to go back.`);
    if (wasRunning && getServerRuntime(serverId).status === 'stopped') await startServer(server);
    throw err;
  }
}
