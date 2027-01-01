import { expect, test } from 'bun:test';
import { forgetStats, getStatsHistory, recordStats } from '../src/services/statsHistory';

const metrics = { cpuPercent: 10, ramMb: 500, tps: null, playersOnline: 1, playersMax: 20 };
const HOUR = 3_600_000;

test('should keep a sample every 15 seconds with the average CPU', () => {
  recordStats('a', metrics, 0);
  recordStats('a', { ...metrics, cpuPercent: 20 }, 5_000);
  recordStats('a', { ...metrics, cpuPercent: 60, ramMb: 600 }, 15_000);
  expect(getStatsHistory('a', 15_000)).toEqual([
    { at: 0, cpuPercent: 10, ramMb: 500, playersOnline: 1 },
    { at: 15_000, cpuPercent: 40, ramMb: 600, playersOnline: 1 },
  ]);
});

test('should only keep the last hour', () => {
  for (let at = 0; at <= 2 * HOUR; at += 15_000) recordStats('b', metrics, at);
  expect(getStatsHistory('b', 2 * HOUR)).toHaveLength(241);
  expect(getStatsHistory('b', 4 * HOUR)).toEqual([]);
});

test('should keep servers apart and forget a deleted one', () => {
  recordStats('c', metrics, 0);
  recordStats('d', metrics, 0);
  forgetStats('c');
  expect(getStatsHistory('c', 0)).toEqual([]);
  expect(getStatsHistory('d', 0)).toHaveLength(1);
});
