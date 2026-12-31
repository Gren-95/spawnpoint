export const INTERVAL_OPTIONS = [
  { label: 'Every 6 hours', value: 6 },
  { label: 'Every 12 hours', value: 12 },
  { label: 'Every 24 hours', value: 24 },
  { label: 'Every 2 days', value: 48 },
  { label: 'Every week', value: 168 },
];

export const RETAIN_OPTIONS = [3, 5, 7, 10, 14, 30].map((count) => ({ value: count, label: `${count} backups` }));

export const formatHour = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
