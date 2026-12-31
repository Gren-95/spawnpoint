export const MAX_CRASHES_IN_A_ROW = 3;
const STABLE_AFTER_MS = 10 * 60 * 1000;

/** Counts crashes in a row. A server that stayed up for a while starts again at one. */
export function createCrashCounter() {
  const counts = new Map<string, number>();
  return {
    record(serverId: string, uptimeMs: number): number {
      const count = uptimeMs >= STABLE_AFTER_MS ? 1 : (counts.get(serverId) ?? 0) + 1;
      counts.set(serverId, count);
      return count;
    },
    reset(serverId: string): void {
      counts.delete(serverId);
    },
  };
}
