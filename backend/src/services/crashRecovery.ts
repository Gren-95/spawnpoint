import { getServer, listServers } from '../models/Server';
import type { CrashIssue, ServerConfig } from '../types';
import { createCrashCounter, MAX_CRASHES_IN_A_ROW } from '../utils/createCrashCounter';
import { DISCORD_COLORS } from './discord';
import { getServerRuntime, startServer } from './DockerManager';
import { notify } from './notify';

const RESTART_DELAY_SECONDS = 10;
const crashes = createCrashCounter();

function describePlan({ restartOnCrash }: ServerConfig, hasGivenUp: boolean): string {
  if (!restartOnCrash) return 'It stays off until you start it.';
  if (hasGivenUp) return `It crashed ${MAX_CRASHES_IN_A_ROW} times in a row, so Spawnpoint will not restart it again.`;
  return `Restarting in ${RESTART_DELAY_SECONDS} seconds.`;
}

export function handleCrash(serverId: string, uptimeMs: number, issues: CrashIssue[]): void {
  const server = getServer(serverId);
  if (!server) return;

  const hasGivenUp = crashes.record(serverId, uptimeMs) >= MAX_CRASHES_IN_A_ROW;
  if (hasGivenUp) crashes.reset(serverId); // Whoever starts it by hand gets a fresh set of tries.

  const plan = describePlan(server, hasGivenUp);
  console.log(`[crash] ${JSON.stringify(server.name)} crashed. ${plan}`);
  void notify('crash', {
    title: `${server.name} crashed`, color: DISCORD_COLORS.bad,
    description: [...issues.map(({ message }) => message), plan].join('\n'),
  });

  if (server.restartOnCrash && !hasGivenUp) setTimeout(restart, RESTART_DELAY_SECONDS * 1000, serverId);
}

async function restart(serverId: string): Promise<void> {
  const server = getServer(serverId);
  // Someone may have started, deleted or switched it off while it waited.
  if (!server?.restartOnCrash || getServerRuntime(serverId).status !== 'crashed') return;
  try {
    const blocker = listServers().find(({ id, port }) => id !== serverId && port === server.port
      && ['running', 'starting'].includes(getServerRuntime(id).status));
    if (blocker) throw new Error(`Port ${server.port} is already in use by "${blocker.name}"`);
    await startServer(server);
  } catch (err) {
    console.error(`[crash] Could not restart ${JSON.stringify(server.name)}:`, err);
    void notify('crash', {
      title: `${server.name} could not be restarted`, color: DISCORD_COLORS.bad,
      description: 'It stays off until you start it. The Spawnpoint log has the details.',
    });
  }
}
