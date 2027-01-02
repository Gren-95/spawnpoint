import fs from 'fs';
import path from 'path';
import { SERVERS_DIR } from '../config';
import type { ServerConfig } from '../types';
import { copyBedrockServer, getBedrockCopyDir } from './bedrockCopy';
import { getServerRuntime, isPaused, sendCommand, waitForConsoleLine } from './DockerManager';

const RETRY_MS = 60_000;
const ANSWER_LIMIT_MS = 120_000; // Saving a big world takes a while.
const HOLD_CHECK_MS = 1000;
const HOLD_IS_READY = /Data saved\. Files are now ready to be copied\./;
const WITHOUT_WORLD: ReadonlySet<string> = new Set(['bungeecord', 'velocity', 'horizon']);

const isRunning = ({ id, type }: ServerConfig) => !WITHOUT_WORLD.has(type) && getServerRuntime(id).status === 'running';

async function hasAnswered(server: ServerConfig, command: string): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), ANSWER_LIMIT_MS); });
  try {
    return await Promise.race([sendCommand(server, command), tooLate]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Bedrock saves in the background and only says it is done when asked. */
async function holdBedrockWorld(server: ServerConfig): Promise<boolean> {
  if (!await hasAnswered(server, 'save hold')) return false;
  const deadline = Date.now() + ANSWER_LIMIT_MS;
  while (Date.now() < deadline && isRunning(server)) {
    const isReady = waitForConsoleLine(server.id, HOLD_IS_READY, HOLD_CHECK_MS);
    await hasAnswered(server, 'save query');
    if (await isReady) return true;
  }
  return false;
}

/** Keeps trying, because a server that no longer saves loses everything when it stops badly. */
export async function resumeSaving(server: ServerConfig): Promise<void> {
  if (!isRunning(server)) return; // It saves by itself after the next start.
  if (!isPaused(server.id) && await hasAnswered(server, server.type === 'bedrock' ? 'save resume' : 'save-on')) return;
  setTimeout(() => void resumeSaving(server), RETRY_MS);
}

const warnUnsaved = ({ name }: ServerConfig) => console.warn(`[backup] "${name}" didn't confirm that it saved, copying its files anyway`);

/** A running Bedrock server never stops writing, so its files are read from a copy. */
async function withBedrockCopy<T>(server: ServerConfig, serverDir: string, readFiles: (dir: string) => Promise<T>): Promise<T> {
  try {
    let copyDir: string;
    try {
      if (!await holdBedrockWorld(server)) warnUnsaved(server);
      copyDir = await copyBedrockServer(serverDir);
    } finally {
      await resumeSaving(server);
    }
    return await readFiles(copyDir);
  } finally {
    removeBedrockCopy(server);
  }
}

export function removeBedrockCopy({ id }: ServerConfig): void {
  fs.rmSync(getBedrockCopyDir(path.join(SERVERS_DIR, id)), { recursive: true, force: true });
}

/** Writes the world to disk and keeps it still while its files are read, from the folder that is passed on. */
export async function withSavedWorld<T>(server: ServerConfig, readFiles: (dir: string) => Promise<T>): Promise<T> {
  const serverDir = path.join(SERVERS_DIR, server.id);
  // A paused server is frozen, so its files don't change.
  if (!isRunning(server) || isPaused(server.id)) return readFiles(serverDir);
  if (server.type === 'bedrock') return withBedrockCopy(server, serverDir, readFiles);
  try {
    const isSaved = await hasAnswered(server, 'save-off') && await hasAnswered(server, 'save-all flush');
    if (!isSaved) warnUnsaved(server);
    return await readFiles(serverDir);
  } finally {
    await resumeSaving(server);
  }
}
