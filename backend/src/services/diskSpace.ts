import fs from 'fs/promises';
import { DATA_DIR } from '../config';
import { createDiskAlarm, getDiskLevel, type DiskLevel } from '../utils/diskLevel';
import { DISCORD_COLORS } from './discord';
import { notify } from './notify';

export interface DiskSpace {
  freeBytes: number;
  usedPercent: number;
  level: DiskLevel;
}

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const BYTES_PER_GB = 1024 ** 3;
const checkAlarm = createDiskAlarm();

/** Counts like df: space only root may use is not free. */
export async function getDiskSpace(): Promise<DiskSpace> {
  const { bsize, blocks, bfree, bavail } = await fs.statfs(DATA_DIR);
  const used = blocks - bfree;
  const usedPercent = (used / (used + bavail)) * 100;
  return { freeBytes: bavail * bsize, usedPercent, level: getDiskLevel(usedPercent) };
}

export function startDiskSpaceMonitor(): void {
  void check();
  setInterval(check, CHECK_INTERVAL_MS);
}

async function check(): Promise<void> {
  try {
    const { freeBytes, usedPercent } = await getDiskSpace();
    const level = checkAlarm(usedPercent);
    if (!level) return;
    const left = `${(freeBytes / BYTES_PER_GB).toFixed(1)} GB is left (${Math.floor(usedPercent)}% used).`;
    console.warn(`[disk] ${left}`);
    void notify('diskSpace', {
      title: level === 'critical' ? 'The disk is almost full' : 'The disk is filling up', color: DISCORD_COLORS.bad,
      description: `${left} When it is full, servers cannot save their worlds and backups fail.`,
    });
  } catch (err) {
    console.error('[disk] Could not check the free space:', err);
  }
}
