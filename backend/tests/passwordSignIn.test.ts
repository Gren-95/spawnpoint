import { afterAll, beforeAll, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { freePort, spawnApp, untilReady } from './spawnApp';

let app: ReturnType<typeof spawnApp>;
let base: string;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-signin-'));

beforeAll(async () => {
  const port = await freePort();
  base = `http://localhost:${port}`;
  app = spawnApp(dataDir, { PORT: String(port), DASHBOARD_USER: 'admin', DASHBOARD_PASSWORD: 'right' });
  await untilReady(base);
});
afterAll(async () => {
  app.kill();
  await app.exited;
  fs.rmSync(dataDir, { recursive: true });
});

const send = (url: string, body: unknown, headers: Record<string, string> = {}, method = 'POST') => fetch(base + url, {
  method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers },
});
const signIn = (password: string, headers = {}) => send('/api/auth/login', { username: 'admin', password }, headers);
const getCookie = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];

test('should limit the cookie to https only where https is used', async () => {
  const https = await signIn('right', { Origin: 'https://mc.example.com', 'X-Forwarded-Host': 'mc.example.com' });
  expect(https.headers.get('set-cookie')).toContain('Secure');
  expect((await signIn('right', { Origin: base })).headers.get('set-cookie')).not.toContain('Secure');
});

test('should close live connections after signing out, and only those', async () => {
  const connect = async () => {
    const cookie = getCookie(await signIn('right'));
    const socket = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { Cookie: cookie } } as never);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    return { cookie, socket };
  };
  const [leaving, staying] = [await connect(), await connect()];
  const closed = new Promise((resolve) => { leaving.socket.onclose = resolve; });
  await send('/api/auth/logout', {}, { Cookie: leaving.cookie });
  await closed;
  await Bun.sleep(100);
  expect(staying.socket.readyState).toBe(WebSocket.OPEN);
  staying.socket.close();
});

test('should never tell the RCON password', async () => {
  const headers = { Cookie: getCookie(await signIn('right')) };
  const created = await (await send('/api/servers', { name: 'a', type: 'paper', mcVersion: '1.21.4', port: 25999 }, headers)).text();
  const { id } = JSON.parse(created).data;
  const changed = await (await send(`/api/servers/${id}`, { name: 'b' }, headers, 'PATCH')).text();
  const read = await (await fetch(`${base}/api/servers`, { headers })).text();
  for (const answer of [created, changed, read]) {
    expect(answer).toContain(id);
    expect(answer).not.toContain('rconPassword');
  }
});

test('should keep the RCON password out of the properties, and still offer hidden files', async () => {
  const headers = { Cookie: getCookie(await signIn('right')) };
  const { id } = JSON.parse(await (await send('/api/servers', { name: 'c', type: 'paper', mcVersion: '1.21.4', port: 25998 }, headers)).text()).data;
  const file = path.join(dataDir, 'servers', id, 'server.properties');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'pvp=true\nrcon.password=secret\n');
  const url = `/api/servers/${id}/files/properties`;
  expect((await (await fetch(base + url, { headers })).json()).data).toEqual({ pvp: 'true' });
  await send(url, { pvp: 'false', 'rcon.password': 'changed' }, headers, 'PUT');
  expect(fs.readFileSync(file, 'utf8')).toContain('pvp=false\nrcon.password=secret\n');

  fs.mkdirSync(path.join(path.dirname(file), '.cache'));
  fs.writeFileSync(path.join(path.dirname(file), '.cache/.hidden'), 'found');
  const download = await fetch(`${base}/api/servers/${id}/files/download?path=.cache/.hidden`, { headers });
  expect(await download.text()).toBe('found');
});

// Last, because it uses up the limit.
test('should stop guessing, also with made-up addresses', async () => {
  const guess = async (address: string) => (await signIn('wrong', { 'X-Forwarded-For': address })).status;
  const same = [];
  for (let i = 0; i < 7; i++) same.push(await guess('10.0.0.1'));
  expect(same).toEqual([401, 401, 401, 401, 401, 429, 429]);
  expect((await signIn('right', { 'X-Forwarded-For': '10.0.0.2' })).status).toBe(200);
  const different = [];
  for (let i = 0; i < 40; i++) different.push(await guess(`10.0.1.${i}`));
  expect(different.filter((status) => status === 401)).toHaveLength(25);
  expect(different.at(-1)).toBe(429);
});
