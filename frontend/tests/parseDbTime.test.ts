import { expect, test } from 'bun:test';
import { parseDbTime } from '../src/utils/parseDbTime';

test('should read database times as UTC', () => {
  expect(parseDbTime('2026-12-31 20:06:58').toISOString()).toBe('2026-12-31T20:06:58.000Z');
});
