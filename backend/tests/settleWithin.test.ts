import { expect, test } from 'bun:test';
import { settleWithin } from '../src/utils/settleWithin';

test('should tell whether the work finished in time', async () => {
  expect(await settleWithin(Promise.resolve(), 50, 'test')).toBe(true);
  expect(await settleWithin(Bun.sleep(100), 5, 'test')).toBe(false);
});

test('should pass on an error in time and survive a late one', async () => {
  expect(settleWithin(Promise.reject(new Error('no')), 50, 'test')).rejects.toThrow('no');
  const late = Bun.sleep(20).then(() => { throw Object.assign(new Error('late'), { status: 409 }); });
  expect(await settleWithin(late, 5, 'test')).toBe(false);
  await Bun.sleep(30);
});
