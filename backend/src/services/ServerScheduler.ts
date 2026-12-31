import { getAllEnabledSchedules } from '../models/Schedule';
import { getServer } from '../models/Server';
import { getTimeZone } from '../models/DashboardSettings';
import { getWallClock } from '../utils/getWallClock';
import { startServer, stopServer, restartServer, getServerRuntime } from './DockerManager';

const CHECK_INTERVAL_MS = 30 * 1000; // Twice a minute, so a slow check cannot skip one.

let interval: NodeJS.Timeout | null = null;
// Track the last minute each schedule fired to avoid double-firing
const fired = new Map<string, string>();

export function startServerScheduler(): void {
  if (interval) return;
  interval = setInterval(tick, CHECK_INTERVAL_MS);
  console.log('[ServerScheduler] Started');
}

async function tick(): Promise<void> {
  const { dayOfWeek, hour, minute, stamp } = getWallClock(new Date(), getTimeZone());

  // Chosen up front, because a restart can take minutes and the next check must not skip or repeat one.
  const due = getAllEnabledSchedules().filter((schedule) => schedule.hour === hour && schedule.minute === minute
    && schedule.days.includes(dayOfWeek) && fired.get(schedule.id) !== stamp);
  due.forEach(({ id }) => fired.set(id, stamp));

  for (const schedule of due) {
    const server = getServer(schedule.serverId);
    if (!server) continue;

    const rt = getServerRuntime(server.id);
    try {
      if (schedule.action === 'start' && (rt.status === 'stopped' || rt.status === 'crashed')) {
        console.log(`[ServerScheduler] Starting "${server.name}" (schedule ${schedule.id})`);
        await startServer(server);
      } else if (schedule.action === 'stop' && rt.status === 'running') {
        console.log(`[ServerScheduler] Stopping "${server.name}" (schedule ${schedule.id})`);
        await stopServer(server.id);
      } else if (schedule.action === 'restart' && rt.status === 'running') {
        console.log(`[ServerScheduler] Restarting "${server.name}" (schedule ${schedule.id})`);
        await restartServer(server);
      }
    } catch (err) {
      console.error(`[ServerScheduler] Failed to ${schedule.action} "${server.name}":`, err);
    }
  }
}
