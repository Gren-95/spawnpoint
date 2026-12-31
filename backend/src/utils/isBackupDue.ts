import type { WallClock } from './getWallClock';

export interface QuietHours {
  from: number; // Hour of the day, 0 to 23.
  to: number; // Can be smaller than from, for a window past midnight.
}

const MS_PER_HOUR = 60 * 60 * 1000;
const ONE_MINUTE = 1 / 60;

export function isBackupDue(elapsedMs: number, intervalHours: number, quietHours: QuietHours | null, clock: WallClock): boolean {
  const elapsed = elapsedMs / MS_PER_HOUR;
  if (!quietHours) return elapsed >= intervalHours;

  const windowLength = (quietHours.to - quietHours.from + 24) % 24;
  const sinceOpened = (clock.hour - quietHours.from + 24) % 24 + clock.minute / 60;
  if (sinceOpened >= windowLength) return false;
  if (elapsed >= intervalHours) return true;

  // Each backup ends a little later than the last. Without this it would slip out of the window and skip a night.
  const isFirstTonight = elapsed > sinceOpened + ONE_MINUTE;
  return isFirstTonight && elapsed >= intervalHours - windowLength;
}
