export function formatDuration(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000)); // The clock here only ticks twice a minute.
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m}m`;
}
