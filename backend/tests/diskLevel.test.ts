import { expect, test } from 'bun:test';
import { createDiskAlarm, getDiskLevel } from '../src/utils/diskLevel';

test('should warn from 85% and be critical from 95%', () => {
  expect([0, 84.9, 85, 94.9, 95, 100].map(getDiskLevel)).toEqual(['ok', 'ok', 'low', 'low', 'critical', 'critical']);
});

test('should tell about each level once while the disk fills up', () => {
  const check = createDiskAlarm();
  expect([50, 86, 90, 96, 99].map(check)).toEqual([null, 'low', null, 'critical', null]);
});

test('should tell only the worst level when it jumps', () => {
  const check = createDiskAlarm();
  expect([97, 98].map(check)).toEqual(['critical', null]);
});

test('should stay quiet while usage hovers around a limit', () => {
  const check = createDiskAlarm();
  expect([85.1, 84.9, 85.1, 84, 85.2].map(check)).toEqual(['low', null, null, null, null]);
});

test('should tell again after space was freed', () => {
  const check = createDiskAlarm();
  expect([96, 90, 96, 60, 86].map(check)).toEqual(['critical', null, 'critical', null, 'low']);
});
