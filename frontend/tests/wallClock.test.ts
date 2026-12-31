import { describe, expect, test } from 'bun:test';
import { describeNextRun, getWallClock, isSameTime } from '../src/utils/wallClock';

const THURSDAY_NOON = { dayOfWeek: 4, minuteOfDay: 12 * 60 };
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const next = (days: number[], hour: number, minute = 0) => describeNextRun({ days, hour, minute }, THURSDAY_NOON);

describe('describing the next run', () => {
  test('should count down on the same day', () => {
    expect(next([4], 12, 45)).toBe('in 45m');
    expect(next([4], 17, 30)).toBe('in 5h 30m');
  });
  test('should move on once today has passed', () => {
    expect(next(EVERY_DAY, 5)).toBe('in 17h 0m');
    expect(next([5], 13)).toBe('tomorrow');
    expect(next([6], 13)).toBe('Sat');
    expect(next([4], 12)).toBe('Thu');
  });
  test('should say nothing without days', () => expect(next([], 5)).toBe(''));
});

test('should read the clock in the chosen zone', () => {
  const date = new Date('2026-12-31T22:30:00Z');
  expect(getWallClock(date, 'Europe/Tallinn')).toEqual({ dayOfWeek: 5, minuteOfDay: 30 });
  expect(isSameTime('Europe/Tallinn', 'Europe/Helsinki', date)).toBe(true);
  expect(isSameTime('Europe/Tallinn', 'UTC', date)).toBe(false);
});
