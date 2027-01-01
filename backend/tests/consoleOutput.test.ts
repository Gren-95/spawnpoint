import { expect, test } from 'bun:test';
import { createLogReader } from '../src/utils/createLogReader';
import { readConsoleLine } from '../src/utils/readConsoleLine';

function frame(text: string): Buffer {
  const payload = Buffer.from(text);
  const header = Buffer.alloc(8);
  header[0] = 1;
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

test('should read the same lines however the log is split', () => {
  const log = Buffer.concat([frame('first\nsec'), frame('ond ☃\n'), frame('third\n')]);
  for (const size of [1, 3, 11, log.length]) {
    const lines: string[] = [];
    const read = createLogReader((line) => lines.push(line));
    for (let i = 0; i < log.length; i += size) read(log.subarray(i, i + size));
    expect(lines).toEqual(['first', 'second ☃', 'third']);
  }
});

test.each([
  ['vanilla', '[21:37:14] [Server thread/INFO]: '],
  ['Paper', '[21:37:14 INFO]: '],
  ['NeoForge', '[21:37:14] [Server thread/INFO] [minecraft/DedicatedServer]: '],
  ['colours', '\x1b[32m[21:37:14] [Server thread/INFO]: \x1b[m'],
])('should understand the log of %s', (_name, prefix) => {
  expect(readConsoleLine(`${prefix}Done (3.577s)! For help, type "help"`)).toEqual({ type: 'ready' });
  expect(readConsoleLine(`${prefix}Stopping the server`)).toEqual({ type: 'stopping' });
  expect(readConsoleLine(`${prefix}[Steve: Stopping the server]`)).toEqual({ type: 'stopping' });
  expect(readConsoleLine(`${prefix}Steve joined the game`)).toEqual({ type: 'joined', player: 'Steve' });
  expect(readConsoleLine(`${prefix}Alex (formerly known as Steve) joined the game`)).toEqual({ type: 'joined', player: 'Alex' });
  expect(readConsoleLine(`${prefix}.Bedrock_1 left the game`)).toEqual({ type: 'left', player: '.Bedrock_1' });
});

test('should not be fooled by chat', () => {
  const prefix = '[21:37:14] [Server thread/INFO]: <Steve> ';
  for (const text of ['Stopping the server', '[x]: Stopping the server', '[Server: Stopping the server]', 'Alex joined the game', 'Done (1.0s)! For help', 'There are 9 of a max of 9 players']) {
    expect(readConsoleLine(prefix + text)).toBeUndefined();
  }
  expect(readConsoleLine('There are 1 of a max of 20 players online: Steve')).toEqual({ type: 'players', online: 1, max: 20 });
});

test('should understand the log of Bedrock', () => {
  const read = (message: string, level = 'INFO') => readConsoleLine(`[2027-01-01 09:29:47:660 ${level}] ${message}`);
  expect(read('Server started.')).toEqual({ type: 'ready' });
  expect(read('Server stop requested.')).toEqual({ type: 'stopping' });
  expect(read('Player connected: Two Words, xuid: 2535400000000001')).toBeUndefined(); // Can't get messages yet.
  expect(read('Player Spawned: Two Words xuid: 2535400000000001, pfid: ab12')).toEqual({ type: 'joined', player: 'Two Words' });
  expect(read('Player Spawned: Two Words xuid: , pfid: ')).toEqual({ type: 'joined', player: 'Two Words' });
  expect(read('Player disconnected: Two Words, xuid: , pfid:')).toEqual({ type: 'left', player: 'Two Words' });
  expect(read('There are 1/10 players online:')).toEqual({ type: 'players', online: 1, max: 10 });
  expect(read('You whisper to Steve: Server stop requested.')).toBeUndefined();
  expect(readConsoleLine('[21:37:14] [Server thread/INFO]: <Steve> [2027-01-01 09:29:47:660 INFO] Server stop requested.')).toBeUndefined();
});
