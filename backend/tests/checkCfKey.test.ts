import { afterEach, expect, spyOn, test } from 'bun:test';
import { checkCfKey } from '../src/services/CurseForgeClient';

const fetchSpy = spyOn(globalThis, 'fetch');
afterEach(() => { fetchSpy.mockReset(); });
const answer = (status: number) => fetchSpy.mockResolvedValue(new Response('{}', { status }));

test('should accept a key that works', async () => {
  answer(200);
  await checkCfKey('good');
  expect(new Headers(fetchSpy.mock.calls[0][1]?.headers).get('x-api-key')).toBe('good');
});
test('should refuse a wrong key without repeating it', async () => {
  answer(403);
  await expect(checkCfKey('my-secret')).rejects.toMatchObject({ status: 400, message: expect.not.stringContaining('my-secret') });
});
test('should not call a key wrong when CurseForge cannot be reached', async () => {
  fetchSpy.mockRejectedValue(new Error('offline'));
  await expect(checkCfKey('good')).rejects.toMatchObject({ status: 502 });
  answer(503);
  await expect(checkCfKey('good')).rejects.toMatchObject({ status: 502 });
});
