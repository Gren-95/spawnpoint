import { expect, spyOn, test } from 'bun:test';
import type { Request, Response } from 'express';
import { ApiError } from '../src/errors';
import { errorHandler } from '../src/middleware/errorHandler';
import { javaForMcVersion } from '../src/routes/prism';
import { checkMessageInput, checkScheduleInput } from '../src/utils/checkTimerInput';
import { checkServerInput } from '../src/utils/checkServerInput';

test('should accept what the pages send', () => {
  checkServerInput({ name: 'Survival', port: 25565, memoryMb: 2048, javaVersion: '21-graal', tags: ['a'], backupRetainCount: 5, extraPorts: [] });
  checkScheduleInput({ action: 'restart', hour: 23, minute: 59, days: [0, 6], enabled: true });
  checkMessageInput({ type: 'timed', content: 'hi', intervalMinutes: 30 });
  checkMessageInput({ type: 'join', content: 'hi', intervalMinutes: null });
});

test.each([{ name: ' ' }, { port: 0 }, { port: '25565' }, { port: 70000 }, { memoryMb: 1 }, { type: 'x' }, { javaVersion: '99' }, { backupRetainCount: 0 }, { tags: 'a' }, { pauseWhenEmpty: 1 }])(
  'should refuse the server setting %p', (input) => { expect(() => checkServerInput(input)).toThrow(ApiError); },
);

test('should refuse timers that would misfire', () => {
  for (const input of [{ hour: 24 }, { minute: 60 }, { minute: 1.5 }, { days: [7] }, { days: 'all' }, { action: 'wipe' }]) expect(() => checkScheduleInput(input)).toThrow(ApiError);
  for (const input of [{ intervalMinutes: 0 }, { intervalMinutes: 40_000 }, { content: ' ' }, { type: 'x' }]) expect(() => checkMessageInput(input)).toThrow(ApiError);
});

test('should pick Java 25 for versions named after the year', () => {
  expect(['26.1', '26.4.1', '1.21.4', '1.20.4', '1.12.2'].map(javaForMcVersion)).toEqual(['25', '25', '21', '17', '8']);
});

test('should keep system errors in the log and show the ones meant for people', () => {
  const log = spyOn(console, 'error').mockImplementation(() => undefined);
  const answer = (err: unknown) => {
    let sent = { status: 0, message: '' };
    const res = { headersSent: false, status(status: number) { sent.status = status; return this; }, json(body: { error: { message: string } }) { sent.message = body.error.message; } };
    errorHandler(err, { method: 'GET', path: '/x' } as Request, res as unknown as Response, () => undefined);
    return sent;
  };
  expect(answer(new ApiError('Server not found', 404))).toEqual({ status: 404, message: 'Server not found' });
  expect(log).not.toHaveBeenCalled();
  expect(answer(new Error('Download failed: 500'))).toEqual({ status: 500, message: 'Download failed: 500' });
  const internal = answer(Object.assign(new Error('ENOENT: /app/data/mc.db'), { code: 'ENOENT' }));
  expect(internal.message).not.toContain('/app');
  expect(internal.message).toContain('Spawnpoint log');
  expect(log).toHaveBeenCalledTimes(2);
  log.mockRestore();
});
