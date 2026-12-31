import { expect, test } from 'bun:test';
import { assertCanStart, assertNotBusy, withServerLock } from '../src/utils/serverLock';

test('should allow only one thing at a time per server', async () => {
  let finish = () => {};
  const first = withServerLock('a', 'backup', () => new Promise<void>((resolve) => { finish = resolve; }));
  expect(() => assertNotBusy('a')).toThrow('A backup of this server is being made');
  await expect(withServerLock('a', 'restore', async () => undefined)).rejects.toThrow('Wait until it is done');
  await withServerLock('b', 'restore', async () => undefined);
  expect(() => assertCanStart('a')).not.toThrow();
  finish();
  await first;
  expect(() => assertNotBusy('a')).not.toThrow();
});

test('should refuse a start during a restore, and allow it again after a failed one', async () => {
  const restore = withServerLock('a', 'restore', async () => { assertCanStart('a'); });
  await expect(restore).rejects.toThrow('is being restored');
  expect(() => assertCanStart('a')).not.toThrow();
});
