import type { ServerConfig } from '../types';
import { getServerRuntime, isPaused, sendCommand } from './DockerManager';

const RETRY_MS = 60_000;
const ANSWER_LIMIT_MS = 120_000; // Saving a big world takes a while.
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

/** Keeps trying, because a server that no longer saves loses everything when it stops badly. */
export async function resumeSaving(server: ServerConfig): Promise<void> {
  if (!isRunning(server)) return; // It saves by itself after the next start.
  if (!isPaused(server.id) && await hasAnswered(server, 'save-on')) return;
  setTimeout(() => void resumeSaving(server), RETRY_MS);
}

/** Writes the world to disk and keeps it still while its files are read. */
export async function withSavedWorld<T>(server: ServerConfig, readFiles: () => Promise<T>): Promise<T> {
  // A paused server is frozen, so its files don't change.
  if (!isRunning(server) || isPaused(server.id)) return readFiles();
  try {
    const isSaved = await hasAnswered(server, 'save-off') && await hasAnswered(server, 'save-all flush');
    if (!isSaved) console.warn(`[backup] "${server.name}" didn't confirm that it saved, copying its files anyway`);
    return await readFiles();
  } finally {
    await resumeSaving(server);
  }
}
