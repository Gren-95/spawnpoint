import type { Server, ServerStatus } from '../stores/serversStore';

export type BulkAction = 'start' | 'stop' | 'restart';

export interface BulkFailure {
  name: string;
  reason: string;
}

const APPLIES_TO: Record<BulkAction, ServerStatus[]> = {
  start: ['stopped', 'crashed'],
  stop: ['running', 'starting'],
  restart: ['running'],
};

/** Leaves out servers the action has no use for, such as starting one that already runs. */
export const pickTargets = (action: BulkAction, servers: Server[]): Server[] =>
  servers.filter(({ runtime }) => APPLIES_TO[action].includes(runtime.status));

export const countPlayers = (servers: Server[]): number =>
  servers.reduce((sum, { runtime }) => sum + runtime.metrics.playersOnline, 0);

export async function runBulkAction(servers: Server[], act: (server: Server) => Promise<unknown>): Promise<BulkFailure[]> {
  const results = await Promise.allSettled(servers.map(act));
  return results.flatMap((result, i) => (result.status === 'rejected'
    ? [{ name: servers[i].name, reason: (result.reason as Error).message }]
    : []));
}
