import { afterAll, beforeAll, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { freePort, spawnApp, untilReady } from './spawnApp';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-settings-'));
const STANDARD_FLAGS = '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200';
const ZGC_FLAGS = '-XX:+UseZGC -XX:+ZGenerational';
const DEFAULTS = { memoryMb: 6144, javaVersion: '21', jvmFlags: ZGC_FLAGS, pauseWhenEmpty: false };
let app: ReturnType<typeof spawnApp>;
let base: string;

async function call(method: string, url: string, body?: unknown) {
  const res = await fetch(`${base}/api${url}`, { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  return { status: res.status, data: (await res.json()).data };
}
const addServer = async (extra = {}) => (await call('POST', '/servers', { name: 'Test', type: 'paper', mcVersion: '1.21.4', ...extra })).data;

beforeAll(async () => {
  const port = await freePort();
  base = `http://localhost:${port}`;
  app = spawnApp(dataDir, { PORT: String(port), TZ: 'UTC' });
  await untilReady(base);
});
afterAll(() => {
  app.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('should start with the standard defaults and the container time zone', async () => {
  expect((await call('GET', '/settings')).data).toMatchObject({
    time_zone: 'UTC', server_defaults: { memoryMb: 2048, javaVersion: '21', jvmFlags: STANDARD_FLAGS, pauseWhenEmpty: true },
  });
});

test('should save a time zone and refuse a made-up one', async () => {
  expect((await call('PUT', '/settings/time_zone', { value: 'Europe/Tallinn' })).status).toBe(200);
  expect((await call('PUT', '/settings/time_zone', { value: 'Mars/Base' })).status).toBe(400);
  expect((await call('GET', '/settings')).data.time_zone).toBe('Europe/Tallinn');
});

test('should use saved defaults for new servers, each on the next free port', async () => {
  expect((await call('PUT', '/settings/server_defaults', { value: DEFAULTS })).status).toBe(200);
  expect(await addServer()).toMatchObject({ ...DEFAULTS, port: 25565 });
  expect((await call('GET', '/settings/new-server')).data).toEqual({ ...DEFAULTS, port: 25566 });
  expect(await addServer({ memoryMb: 1024 })).toMatchObject({ memoryMb: 1024, port: 25566 });
});

test('should give another Java version the standard flags', async () => {
  expect((await addServer({ javaVersion: '17' })).jvmFlags).toBe(STANDARD_FLAGS);
});

test.each([
  ['too little memory', { memoryMb: 100 }], ['memory as text', { memoryMb: '4096' }], ['a Java version without an image', { javaVersion: '22' }],
  ['endless flags', { jvmFlags: 'x'.repeat(2001) }], ['a pause setting as text', { pauseWhenEmpty: 'no' }],
])('should refuse %s', async (_name, change) => {
  expect((await call('PUT', '/settings/server_defaults', { value: { ...DEFAULTS, ...change } })).status).toBe(400);
  expect((await call('GET', '/settings')).data.server_defaults).toEqual(DEFAULTS);
});
