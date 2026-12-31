import { expect, test } from 'bun:test';
import type { Server, ServerStatus } from '../src/stores/serversStore';
import { countPlayers, pickTargets, runBulkAction } from '../src/utils/bulkActions';

const server = (name: string, status: ServerStatus, playersOnline = 0) => ({ name, runtime: { status, metrics: { playersOnline } } }) as Server;
const all = [server('off', 'stopped'), server('broken', 'crashed'), server('on', 'running', 3), server('booting', 'starting'), server('closing', 'stopping')];
const names = (servers: Server[]) => servers.map(({ name }) => name);

test('should skip servers the action has no use for', () => {
  expect(names(pickTargets('start', all))).toEqual(['off', 'broken']);
  expect(names(pickTargets('stop', all))).toEqual(['on', 'booting']);
  expect(names(pickTargets('restart', all))).toEqual(['on']);
});
test('should add up the players', () => {
  expect(countPlayers([...all, server('more', 'running', 2)])).toBe(5);
});
test('should go on after a failure and name it', async () => {
  const done: string[] = [];
  const failures = await runBulkAction(all.slice(0, 3), async ({ name }) => {
    if (name === 'broken') throw new Error('Port taken');
    done.push(name);
  });
  expect(failures).toEqual([{ name: 'broken', reason: 'Port taken' }]);
  expect(done).toEqual(['off', 'on']);
});
