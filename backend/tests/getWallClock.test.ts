import { describe, expect, test } from 'bun:test';
import { getWallClock, isTimeZone } from '../src/utils/getWallClock';

const at = (iso: string, zone: string) => getWallClock(new Date(iso), zone);

describe('reading the clock in a time zone', () => {
  test('should use the zone and not UTC', () => {
    expect(at('2026-12-31T03:00:00Z', 'Europe/Tallinn')).toEqual({ dayOfWeek: 4, hour: 5, minute: 0, stamp: '2026-12-31 05:00' });
  });
  test('should move to the next day after local midnight', () => {
    expect(at('2026-12-31T22:30:00Z', 'Europe/Tallinn')).toMatchObject({ dayOfWeek: 5, hour: 0, minute: 30, stamp: '2027-01-01 00:30' });
    expect(at('2026-12-31T03:00:00Z', 'America/New_York')).toMatchObject({ dayOfWeek: 3, hour: 22 });
  });
  test('should follow summer time', () => {
    expect(at('2026-07-01T02:00:00Z', 'Europe/Tallinn').hour).toBe(5);
  });
  test('should give one stamp to an hour that happens twice, so a schedule runs once', () => {
    expect(at('2026-10-25T00:30:00Z', 'Europe/Tallinn').stamp).toBe(at('2026-10-25T01:30:00Z', 'Europe/Tallinn').stamp);
  });
});

test('should tell real time zones from made-up ones', () => {
  expect(['UTC', 'Europe/Tallinn'].every(isTimeZone)).toBe(true);
  expect(['', 'Mars/Base', undefined, 5].some(isTimeZone)).toBe(false);
});
