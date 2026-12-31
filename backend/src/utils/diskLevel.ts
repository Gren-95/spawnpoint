export type DiskLevel = 'ok' | 'low' | 'critical';

const LEVELS: DiskLevel[] = ['ok', 'low', 'critical'];
const LOW_PERCENT = 85;
const CRITICAL_PERCENT = 95;
const MARGIN_PERCENT = 2;

export function getDiskLevel(usedPercent: number): DiskLevel {
  if (usedPercent >= CRITICAL_PERCENT) return 'critical';
  return usedPercent >= LOW_PERCENT ? 'low' : 'ok';
}

/** Returns a level only when it got worse. It has to drop clearly below a limit before that limit counts again. */
export function createDiskAlarm() {
  let toldLevel: DiskLevel = 'ok';
  return (usedPercent: number): DiskLevel | null => {
    const level = getDiskLevel(usedPercent);
    if (LEVELS.indexOf(level) > LEVELS.indexOf(toldLevel)) {
      toldLevel = level;
      return level;
    }
    const levelWithMargin = getDiskLevel(usedPercent + MARGIN_PERCENT);
    if (LEVELS.indexOf(levelWithMargin) < LEVELS.indexOf(toldLevel)) toldLevel = levelWithMargin;
    return null;
  };
}
