import { afterAll, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { SERVERS_DIR } from '../src/config';
import { detectModpackInfo } from '../src/services/BackupService';
import { buildBedrockEnv, isBedrockVersion, parseLocalAddress } from '../src/services/bedrock';
import { copyBedrockServer } from '../src/services/bedrockCopy';
import { readPlayerFiles } from '../src/services/playerFiles';
import type { ServerConfig } from '../src/types';
import { buildPlayerCommand } from '../src/utils/playerCommands';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-bedrock-'));
afterAll(() => fs.rmSync(root, { recursive: true }));

function write(dir: string, files: Record<string, string>): void {
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
}

test('should tell players the address and port they can reach', () => {
  const env = buildBedrockEnv({ mcVersion: 'latest', port: 19140 } as ServerConfig, '192.168.0.187', false);
  expect(env).toEqual(expect.arrayContaining(['VERSION=LATEST', 'SERVER_PORT=19132', 'SERVER_UDP_PORTS=19140:19132', 'SERVER_PUBLIC_IP=192.168.0.187']));
});

test('should only turn the allowlist off on the first start', () => {
  const build = (isFirstStart: boolean) => buildBedrockEnv({ mcVersion: 'latest', port: 1 } as ServerConfig, '', isFirstStart);
  expect(build(true)).toContain('ALLOW_LIST=false');
  expect(build(false).join()).not.toContain('ALLOW_LIST');
});

test('should read the address of this computer', () => {
  const other = '  12: 0100007F:0035 0100007F:0009 01 00000000:00000000 00:00000000 00000000     0        0 1 2 0 0';
  const ours = ' 6867: BB00A8C0:C139 01010101:0009 01 00000000:00000000 00:00000000 00000000     0        0 5030695 2 0 0';
  expect(parseLocalAddress(`${other}\r\n${ours}\r\n`)).toBe('192.168.0.187');
  expect(parseLocalAddress('bash: connect: Network is unreachable')).toBeUndefined();
});

test.each([['latest', true], ['1.26.71.1', true], ['1.26.71', false], ['1.21.4', false], ['1.26.71.1; ls', false]])('should check the version %s', (version, isValid) => {
  expect(isBedrockVersion(version)).toBe(isValid);
});

test('should quote Bedrock names, which can have spaces', () => {
  expect(buildPlayerCommand('bedrock', 'kick', { username: 'Two Words', reason: 'bye now' })).toBe('kick "Two Words" bye now');
  expect(buildPlayerCommand('bedrock', 'op', { username: 'a" b' })).toBe('op "a b"');
  expect(buildPlayerCommand('bedrock', 'whitelist', { username: 'Two Words', action: 'add' })).toBe('allowlist add "Two Words"');
  expect(() => buildPlayerCommand('bedrock', 'ban', { username: 'Steve' })).toThrow('no ban list');
});

test('should keep the commands for Java', () => {
  expect(buildPlayerCommand('paper', 'ban', { username: 'Steve', reason: 'bye now' })).toBe('ban Steve bye now');
  expect(buildPlayerCommand('paper', 'pardon', { username: 'Steve', reason: 'x' })).toBe('pardon Steve');
  expect(buildPlayerCommand('paper', 'whitelist', { username: 'Steve', action: 'remove' })).toBe('whitelist remove Steve');
});

test('should read the allowlist', () => {
  write(path.join(SERVERS_DIR, 'allowed'), { 'allowlist.json': '[{"ignoresPlayerLimit":false,"name":"Two Words"},{"name":"Steve","xuid":"25"}]' });
  expect(readPlayerFiles({ id: 'allowed', type: 'bedrock' }).whitelist).toEqual([{ uuid: 'Two Words', name: 'Two Words' }, { uuid: '25', name: 'Steve' }]);
});

test('should copy everything except the lock, and replace an older copy', async () => {
  const dir = path.join(root, 'server');
  const db = 'worlds/Bedrock level/db';
  write(dir, {
    'server.properties': 'a=b', 'worlds/Bedrock level/level.dat': 'level', [`${db}/CURRENT`]: 'MANIFEST-000004\n', [`${db}/MANIFEST-000004`]: 'm',
    [`${db}/000003.log`]: 'log', [`${db}/000005.ldb`]: 'data', [`${db}/LOCK`]: '',
  });
  write(`${dir}.bedrock-copy`, { 'old.txt': 'x' });
  const copy = await copyBedrockServer(dir);
  const files = fs.readdirSync(copy, { recursive: true, encoding: 'utf8' }).filter((file) => fs.statSync(path.join(copy, file)).isFile()).sort();
  expect(files).toEqual([
    'server.properties', `${db}/000003.log`, `${db}/000005.ldb`, `${db}/CURRENT`, `${db}/MANIFEST-000004`, 'worlds/Bedrock level/level.dat',
  ]);
  expect(fs.readFileSync(path.join(copy, db, '000005.ldb'), 'utf8')).toBe('data');
});

test('should recognise a Bedrock backup', () => {
  write(path.join(root, 'backup'), { 'bedrock_server_how_to.html': '' });
  expect(detectModpackInfo(path.join(root, 'backup'))).toEqual({ loader: 'bedrock', mcVersion: 'latest' });
});
