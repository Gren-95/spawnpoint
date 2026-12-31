import type { QuietHours } from '../utils/isBackupDue';
import { getSetting, setSetting } from './Setting';

export interface BackupRules {
  quietHours: QuietHours | null;
  maxTotalGb: number | null;
}

const KEY = 'backup_rules';
const NO_RULES: BackupRules = { quietHours: null, maxTotalGb: null };
const MAX_GB = 1_000_000;

export function getBackupRules(): BackupRules {
  const saved = getSetting(KEY);
  return saved ? JSON.parse(saved) : NO_RULES;
}

export function setBackupRules({ quietHours, maxTotalGb }: BackupRules): void {
  setSetting(KEY, JSON.stringify({ quietHours: quietHours && { from: quietHours.from, to: quietHours.to }, maxTotalGb }));
}

const isIntegerBetween = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

function isQuietHours(value: unknown): value is QuietHours {
  if (typeof value !== 'object' || value === null) return false;
  const { from, to } = value as Record<string, unknown>;
  return isIntegerBetween(from, 0, 23) && isIntegerBetween(to, 0, 23) && from !== to;
}

export function isBackupRules(value: unknown): value is BackupRules {
  if (typeof value !== 'object' || value === null) return false;
  const { quietHours, maxTotalGb } = value as Record<string, unknown>;
  return (quietHours === null || isQuietHours(quietHours)) && (maxTotalGb === null || isIntegerBetween(maxTotalGb, 1, MAX_GB));
}
