import { expect, test } from 'bun:test';
import { resolveJavaVersion } from '../src/services/PrismImporter';

test.each([
  ['1.8.0_292', '8'], ['17.0.2', '17'], ['21.0.7', '21'], ['22.0.1', '21'], ['24.0.2', '21'], ['25.0.1', '25'], [undefined, '21'],
])('should run an instance made with Java %s on Java %s', (detected, expected) => {
  expect(resolveJavaVersion(detected)).toBe(expected);
});
