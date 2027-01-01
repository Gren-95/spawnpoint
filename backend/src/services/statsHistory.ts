import type { ServerMetrics } from '../types';

const KEEP_MS = 60 * 60 * 1000;
const SAMPLE_MS = 15_000;

export interface StatsSample {
  at: number;
  cpuPercent: number;
  ramMb: number;
  playersOnline: number;
}

interface History {
  samples: StatsSample[];
  cpuReadings: number[]; // Since the last sample.
}

// Only in memory: it is for looking at the last hour, not for keeping.
const histories = new Map<string, History>();

/** Called for every reading. CPU jumps around, so a sample holds its average. */
export function recordStats(serverId: string, { cpuPercent, ramMb, playersOnline }: ServerMetrics, at = Date.now()): void {
  const history = histories.get(serverId) ?? { samples: [], cpuReadings: [] };
  histories.set(serverId, history);
  history.cpuReadings.push(cpuPercent);
  const last = history.samples.at(-1);
  if (last && at - last.at < SAMPLE_MS) return;

  const average = history.cpuReadings.reduce((sum, reading) => sum + reading, 0) / history.cpuReadings.length;
  history.samples.push({ at, cpuPercent: Math.round(average * 10) / 10, ramMb, playersOnline });
  history.cpuReadings = [];
  if (at - history.samples[0].at > KEEP_MS) history.samples = history.samples.filter((sample) => at - sample.at <= KEEP_MS);
}

export function getStatsHistory(serverId: string, now = Date.now()): StatsSample[] {
  return (histories.get(serverId)?.samples ?? []).filter(({ at }) => now - at <= KEEP_MS);
}

export const forgetStats = (serverId: string): boolean => histories.delete(serverId);
