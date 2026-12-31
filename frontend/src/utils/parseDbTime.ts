/** The database stores UTC as "2026-12-31 20:06:58". Without the Z, a browser reads that as local time. */
export const parseDbTime = (time: string): Date => new Date(`${time.replace(' ', 'T')}Z`);
