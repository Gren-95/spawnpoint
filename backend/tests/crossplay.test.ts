import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { SERVERS_DIR } from '../src/config';
import { ApiError } from '../src/errors';
import { chooseBedrockPort, getSupport, installCrossplay, prepareCrossplay, readCrossplay, removeCrossplay } from '../src/services/crossplay';
import type { ExtraPort, ServerConfig } from '../src/types';
import { readConsoleLine } from '../src/utils/readConsoleLine';

const GEYSER = 'wKkoqHrH';
const CDN = 'https://cdn.modrinth.com/';
const ID = 'crossplay';
const dir = path.join(SERVERS_DIR, ID);
const CONFIG = 'plugins/Geyser-Spigot/config.yml';
const hash = (type: string, text: string) => crypto.createHash(type).update(text).digest('hex');
const both = (port: number): ExtraPort[] => [{ port, protocol: 'tcp' }, { port, protocol: 'udp' }];
const server = (type: string, mcVersion: string, extraPorts: ExtraPort[] = []) => ({ id: ID, type, mcVersion, extraPorts, port: 25565, javaVersion: '21' }) as ServerConfig;
const read = (file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
const plugins = () => fs.readdirSync(path.join(dir, 'plugins')).filter((name) => name.endsWith('.jar')).sort();
function write(file: string, text: string) {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
}

const fetchSpy = spyOn(globalThis, 'fetch');
let geyserBuild = 'geyser-2';
let floodgateHash = hash('sha256', 'floodgate-2');
let downloads: string[] = [];

const modrinthFile = (project_id: string, filename: string, content: string, game_versions: string[]) => ({
  project_id, version_type: 'beta', loaders: [], game_versions, dependencies: [],
  files: [{ url: `${CDN}${content}`, filename, primary: true, hashes: { sha1: hash('sha1', content) } }],
});

beforeEach(() => {
  [geyserBuild, floodgateHash, downloads] = ['geyser-2', hash('sha256', 'floodgate-2'), []];
  fetchSpy.mockImplementation((async (input: string) => {
    const url = decodeURIComponent(input);
    if (url.startsWith(CDN)) { downloads.push(url.slice(CDN.length)); return new Response(url.slice(CDN.length)); }
    if (url.endsWith('/downloads/spigot')) { downloads.push('floodgate-2'); return new Response('floodgate-2'); }
    if (url.includes('geysermc.org')) return Response.json({ build: 143, downloads: { spigot: { name: 'floodgate-spigot.jar', sha256: floodgateHash } } });
    if (url.includes('/version_files')) return Response.json({});
    if (url.includes(`/project/${GEYSER}/`)) {
      const isPlugin = url.includes('"paper"') || url.includes('"spigot"');
      const old = modrinthFile(GEYSER, 'Geyser-Old.jar', 'geyser-0', ['1.20.1']);
      return Response.json([modrinthFile(GEYSER, isPlugin ? 'Geyser-Spigot.jar' : 'Geyser-Fabric-2.jar', geyserBuild, isPlugin ? ['26.4.1', '1.20.5', '1.21.11'] : ['26.4.1']), { ...old, version_type: 'release' }]);
    }
    const id = /project\/(\w+)\/version/.exec(url)![1];
    return Response.json([modrinthFile(id, `${id}.jar`, id, [])]);
  }) as unknown as typeof fetch);
});
afterEach(() => { fetchSpy.mockReset(); fs.rmSync(dir, { recursive: true, force: true }); });

test.each([
  ['paper', '26.4.1', false], ['purpur', '26.4.1', false], ['spigot', '1.21.11', true], ['paper', '1.20.5', true], ['fabric', '26.4.1', false],
])('should support %s %s', async (type, version, needsViaVersion) => {
  expect(await getSupport(server(type, version))).toMatchObject({ needsViaVersion, reason: undefined });
});
test.each([
  ['paper', '1.20.4', 'Paper 1.20.4'], ['paper', '26.5', 'Paper 26.5'], ['fabric', '26.1.2', 'Fabric 26.1.2'], ['vanilla', '26.4.1', 'Only works on'], ['velocity', '26.4.1', 'Only works on'],
])('should explain why %s %s cannot have it', async (type, version, reason) => {
  expect((await getSupport(server(type, version))).reason).toContain(reason);
});

test('should install the newest builds and keep add-ons', async () => {
  write('plugins/Geyser-Spigot-2.1.jar', 'old');
  write('plugins/GeyserExtras.jar', 'add-on');
  write('server.properties', 'rcon.password=secret\nenforce-secure-profile=true\n');
  await installCrossplay(server('paper', '1.21.11'), 19140);
  expect(plugins()).toEqual(['Geyser-Spigot.jar', 'GeyserExtras.jar', 'P1OZGk5p.jar', 'floodgate-spigot.jar'].sort());
  expect(read('plugins/Geyser-Spigot.jar')).toBe('geyser-2');
  expect(Bun.YAML.parse(read(CONFIG))).toMatchObject({ bedrock: { port: 19140 }, java: { 'auth-type': 'floodgate' } });
  expect(read('server.properties')).toContain('rcon.password=secret');
  expect(read('server.properties')).toContain('enforce-secure-profile=false');
});
test('should add Fabric API to a Fabric server, and use its folders', async () => {
  await installCrossplay(server('fabric', '26.4.1'), 19132);
  expect(fs.readdirSync(path.join(dir, 'mods')).sort()).toEqual(['Geyser-Fabric-2.jar', 'P7dR8mSH.jar', 'bWrNNfkb.jar']);
  expect(read('config/Geyser-Fabric/config.yml')).toContain('19132');
});
test('should change nothing when a download is damaged or the version is not supported', async () => {
  floodgateHash = hash('sha256', 'something else');
  await expect(installCrossplay(server('paper', '26.4.1'), 19132)).rejects.toThrow('damaged');
  await expect(installCrossplay(server('vanilla', '26.4.1'), 19132)).rejects.toMatchObject({ status: 409 });
  expect(fs.existsSync(dir)).toBe(false);
});

test('should only be on with both plugins and both ports', async () => {
  expect(readCrossplay(server('paper', '26.4.1', both(19140)))).toEqual({ isOn: false });
  await installCrossplay(server('paper', '26.4.1'), 19140);
  expect(readCrossplay(server('paper', '26.4.1', both(19140)))).toEqual({ isOn: true, port: 19140, address: undefined });
  expect(readCrossplay(server('paper', '26.4.1', both(19140).slice(1))).isOn).toBe(false);
  write(CONFIG, 'bedrock: [broken');
  expect(readCrossplay(server('paper', '26.4.1', both(19140))).isOn).toBe(false);
});

test('should take the first port that is free for both, and keep the one it had', async () => {
  const assertFree = async ([{ port }]: ExtraPort[]) => { if (port < 19134) throw new ApiError('taken', 409); };
  expect(await chooseBedrockPort(server('paper', '26.4.1', [{ port: 19134, protocol: 'udp' }]), assertFree)).toBe(19135);
  await installCrossplay(server('paper', '26.4.1'), 19132);
  expect(await chooseBedrockPort(server('paper', '26.4.1', both(19132)), assertFree)).toBe(19132);
  await expect(chooseBedrockPort(server('paper', '26.4.1'), async () => { throw new Error('Docker is down'); })).rejects.toThrow('Docker is down');
});

test('should update, and write the address, at each start', async () => {
  const on = server('paper', '26.4.1', both(19132));
  await installCrossplay(on, 19132);
  write(CONFIG, `${read(CONFIG)}\nmotd:\n  primary-motd: Mine\n`);
  downloads = [];
  await prepareCrossplay(on, async () => '192.168.0.5');
  expect(downloads).toEqual([]);
  geyserBuild = 'geyser-3';
  await prepareCrossplay(on, async () => '192.168.0.5');
  expect([downloads, read('plugins/Geyser-Spigot.jar')]).toEqual([['geyser-3'], 'geyser-3']);
  expect(readCrossplay(on)).toEqual({ isOn: true, port: 19132, address: '192.168.0.5' });
  expect(read(CONFIG)).toContain('Mine');
});
test('should start with what it has when updating fails, and leave other servers alone', async () => {
  const on = server('paper', '26.4.1', both(19132));
  await prepareCrossplay(on, async () => { throw new Error('should not be asked'); });
  expect(fs.existsSync(dir)).toBe(false);
  await installCrossplay(on, 19132);
  fetchSpy.mockImplementation((async () => { throw new Error('offline'); }) as unknown as typeof fetch);
  await prepareCrossplay(on, async () => '192.168.0.5');
  expect(readCrossplay(on)).toMatchObject({ isOn: true, address: '192.168.0.5' });
  expect(read('plugins/Geyser-Spigot.jar')).toBe('geyser-2');
});

test('should remove both plugins without the internet, and keep the rest', async () => {
  await installCrossplay(server('paper', '1.21.11'), 19132);
  write('plugins/GeyserExtras.jar', 'add-on');
  fetchSpy.mockImplementation((async () => { throw new Error('offline'); }) as unknown as typeof fetch);
  removeCrossplay(server('paper', '1.21.11', both(19132)));
  expect(plugins()).toEqual(['GeyserExtras.jar', 'P1OZGk5p.jar']);
  expect(read('server.properties')).toContain('enforce-secure-profile=true');
});

test('should notice that Bedrock players cannot join, but not from chat', () => {
  const text = 'Built-in signaling will not start! Advertised address 192.0.2.10 is special purpose, no player can reach it';
  const failed = { type: 'crossplayFailed', reason: 'Advertised address 192.0.2.10 is special purpose, no player can reach it' };
  expect(readConsoleLine(`[12:10:28 WARN]: [Geyser-Spigot] ${text}`) as unknown).toEqual(failed);
  expect(readConsoleLine(`[12:10:28] [Server thread/WARN]: ${text}`) as unknown).toEqual(failed);
  expect(readConsoleLine(`[12:10:28 INFO]: <Steve> ${text}`)).toBeUndefined();
  expect(readConsoleLine('[12:09:26 INFO]: [Geyser-Spigot] Done (3.723s)! Run /geyser help for help!')).toBeUndefined();
});
