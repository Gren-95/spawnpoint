const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MINUTES_PER_DAY = 24 * 60;

export interface WallClock {
  dayOfWeek: number; // 0 is Sunday.
  minuteOfDay: number;
}

export const getBrowserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const formatTimeZone = (timeZone: string) => timeZone.replace(/_/g, ' ');

export function getWallClock(date: Date, timeZone: string): WallClock {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', weekday: 'short', hour: '2-digit', minute: '2-digit',
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return { dayOfWeek: DAY_LABELS.indexOf(parts.weekday), minuteOfDay: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Compares what the clocks show right now, so two names for the same time count as equal. */
export function isSameTime(zoneA: string, zoneB: string, date = new Date()): boolean {
  const [a, b] = [getWallClock(date, zoneA), getWallClock(date, zoneB)];
  return a.dayOfWeek === b.dayOfWeek && a.minuteOfDay === b.minuteOfDay;
}

export function describeNextRun({ days, hour, minute }: { days: number[]; hour: number; minute: number }, now: WallClock): string {
  for (let daysAhead = 0; daysAhead <= 7; daysAhead++) {
    const dayOfWeek = (now.dayOfWeek + daysAhead) % 7;
    const minutesLeft = daysAhead * MINUTES_PER_DAY + hour * 60 + minute - now.minuteOfDay;
    if (!days.includes(dayOfWeek) || minutesLeft <= 0) continue;
    if (minutesLeft < 60) return `in ${minutesLeft}m`;
    if (minutesLeft < MINUTES_PER_DAY) return `in ${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m`;
    return daysAhead === 1 ? 'tomorrow' : DAY_LABELS[dayOfWeek];
  }
  return '';
}
