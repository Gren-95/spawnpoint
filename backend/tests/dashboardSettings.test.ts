import { afterAll, beforeAll, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { freePort, spawnApp, untilReady } from './spawnApp';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-settings-'));
const STANDARD_FLAGS = '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200';
const ZGC_FLAGS = '-XX:+UseZGC -XX:+ZGenerational';
const DEFAULTS = { memoryMb: 6144, javaVersion: '21', jvmFlags: ZGC_FLAGS, pauseWhenEmpty: false, restartOnCrash: false, backupEnabled: true, backupIntervalHours: 12, backupRetainCount: 7 };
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
    time_zone: 'UTC', server_defaults: { memoryMb: 2048, javaVersion: '21', jvmFlags: STANDARD_FLAGS, pauseWhenEmpty: true, restartOnCrash: true, backupEnabled: false },
    backup_rules: { quietHours: null, maxTotalGb: null },
  });
});

test('should start servers faster until that is turned off', async () => {
  expect((await call('GET', '/settings')).data.faster_start).toBe(true);
  expect((await call('PUT', '/settings/faster_start', { value: 'no' })).status).toBe(400);
  expect((await call('PUT', '/settings/faster_start', { value: false })).status).toBe(200);
  expect((await call('GET', '/settings')).data.faster_start).toBe(false);
  await call('PUT', '/settings/faster_start', { value: true });
  expect((await call('GET', '/settings')).data.faster_start).toBe(true);
});

test('should save a time zone and refuse a made-up one', async () => {
  expect((await call('PUT', '/settings/time_zone', { value: 'Europe/Tallinn' })).status).toBe(200);
  expect((await call('PUT', '/settings/time_zone', { value: 'Mars/Base' })).status).toBe(400);
  expect((await call('GET', '/settings')).data.time_zone).toBe('Europe/Tallinn');
});

test('should use saved defaults for new servers, each on the next free port', async () => {
  expect((await call('PUT', '/settings/server_defaults', { value: DEFAULTS })).status).toBe(200);
  expect(await addServer()).toMatchObject({ ...DEFAULTS, port: 25565 });
  expect((await call('GET', '/settings/new-server')).data).toEqual({ ...DEFAULTS, port: 25566, bedrockPort: 19132 });
  expect(await addServer({ memoryMb: 1024 })).toMatchObject({ memoryMb: 1024, port: 25566 });
});

test('should give another Java version the standard flags', async () => {
  expect((await addServer({ javaVersion: '17' })).jvmFlags).toBe(STANDARD_FLAGS);
});

test.each([
  ['too little memory', { memoryMb: 100 }], ['memory as text', { memoryMb: '4096' }], ['a Java version without an image', { javaVersion: '22' }],
  ['endless flags', { jvmFlags: 'x'.repeat(2001) }], ['a pause setting as text', { pauseWhenEmpty: 'no' }],
  ['backups every 0 hours', { backupIntervalHours: 0 }], ['keeping no backups', { backupRetainCount: 0 }],
])('should refuse %s', async (_name, change) => {
  expect((await call('PUT', '/settings/server_defaults', { value: { ...DEFAULTS, ...change } })).status).toBe(400);
  expect((await call('GET', '/settings')).data.server_defaults).toEqual(DEFAULTS);
});

test('should save a webhook without ever showing it again', async () => {
  const webhook = 'https://discord.com/api/webhooks/123/secret-token';
  expect((await call('GET', '/settings')).data).toMatchObject({ discord_webhook_set: false, discord_events: { crash: true, backupFailed: true, install: true, diskSpace: true } });
  expect((await call('PUT', '/settings/discord_webhook', { value: 'https://192.168.0.1/api/webhooks/1/a' })).status).toBe(400);
  expect((await call('PUT', '/settings/discord_webhook', { value: webhook })).status).toBe(200);
  const { data } = await call('GET', '/settings');
  expect(data.discord_webhook_set).toBe(true);
  expect(JSON.stringify(data)).not.toContain('secret-token');
  await call('DELETE', '/settings/discord_webhook');
  expect((await call('POST', '/settings/discord_webhook/test')).status).toBe(400);
});

test('should save which events to send', async () => {
  const events = { crash: true, backupFailed: false, install: false, diskSpace: true };
  expect((await call('PUT', '/settings/discord_events', { value: events })).status).toBe(200);
  expect((await call('PUT', '/settings/discord_events', { value: { crash: 'yes' } })).status).toBe(400);
  expect((await call('GET', '/settings')).data.discord_events).toEqual(events);
});

test('should switch restarting after a crash per server', async () => {
  const { id } = await addServer({ name: 'Crashy' });
  expect((await call('PATCH', `/servers/${id}`, { restartOnCrash: true })).data.restartOnCrash).toBe(true);
  expect((await call('PATCH', `/servers/${id}`, { restartOnCrash: 'yes' })).status).toBe(400);
});

test('should fill in what defaults saved by version 0.8.0 are missing', async () => {
  const { memoryMb, javaVersion, jvmFlags, pauseWhenEmpty } = DEFAULTS;
  const older = { memoryMb, javaVersion, jvmFlags, pauseWhenEmpty };
  const db = new Database(path.join(dataDir, 'mc.db'));
  db.run("UPDATE settings SET value = ? WHERE key = 'server_defaults'", [JSON.stringify(older)]);
  db.close();
  expect((await call('GET', '/settings')).data.server_defaults).toEqual({
    ...older, restartOnCrash: true, backupEnabled: false, backupIntervalHours: 24, backupRetainCount: 5,
  });
});

test('should save backup rules and refuse impossible ones', async () => {
  const rules = { quietHours: { from: 23, to: 5 }, maxTotalGb: 50 };
  expect((await call('PUT', '/settings/backup_rules', { value: rules })).status).toBe(200);
  for (const wrong of [{ quietHours: { from: 3, to: 3 } }, { quietHours: { from: 3, to: 24 } }, { maxTotalGb: 0 }, { maxTotalGb: '5' }]) {
    expect((await call('PUT', '/settings/backup_rules', { value: { ...rules, ...wrong } })).status).toBe(400);
  }
  expect((await call('GET', '/settings')).data).toMatchObject({ backup_rules: rules, backup_total_bytes: 0 });
});

test('should send disk space messages when the saved events are from before they existed', async () => {
  const db = new Database(path.join(dataDir, 'mc.db'));
  db.run("UPDATE settings SET value = ? WHERE key = 'discord_events'", [JSON.stringify({ crash: false, backupFailed: false, install: false })]);
  db.close();
  expect((await call('GET', '/settings')).data.discord_events).toEqual({ crash: false, backupFailed: false, install: false, diskSpace: true });
});

test('should report the free disk space', async () => {
  const { status, data } = await call('GET', '/disk-space');
  expect(status).toBe(200);
  expect(data.freeBytes).toBeGreaterThan(0);
  expect(data.usedPercent).toBeWithin(0, 100.01);
});

test('should send the console history in one message on subscribing', async () => {
  const { id } = await addServer({ name: 'Console' });
  const socket = new WebSocket(`${base.replace('http', 'ws')}/ws`);
  const message = new Promise((resolve) => { socket.onmessage = (event) => resolve(JSON.parse(event.data)); });
  await new Promise((resolve) => { socket.onopen = resolve; });
  socket.send(JSON.stringify({ type: 'subscribe_console', serverId: id }));
  expect(await message).toEqual({ type: 'console_history', serverId: id, lines: [] });
  socket.close();
});

test('should leave nothing behind when an imported backup is broken', async () => {
  const form = new FormData();
  form.append('backup', new File(['not a backup'], 'broken.tar.gz'));
  const before = fs.readdirSync(path.join(dataDir, 'servers'));
  const res = await fetch(`${base}/api/backups/import-as-server`, { method: 'POST', body: form });
  expect([res.status, (await res.json()).error.message]).toEqual([400, 'This backup is damaged or not a .tar.gz file']);
  expect(fs.readdirSync(path.join(dataDir, 'servers'))).toEqual(before);
});

test('should add an uploaded backup to a server', async () => {
  const { id } = await addServer({ name: 'Upload' });
  const form = new FormData();
  form.append('file', new File(['content'], 'mine.tar.gz'));
  const res = await fetch(`${base}/api/servers/${id}/backups/upload`, { method: 'POST', body: form });
  const { data } = await res.json();
  expect([res.status, data.label, fs.readFileSync(data.filePath, 'utf8')]).toEqual([201, 'mine', 'content']);
});

test('should back up and restore in the background, and say why it failed', async () => {
  const { id } = await addServer({ name: 'Jobs' });
  const world = path.join(dataDir, 'servers', id, 'world');
  const finished = async (jobId: string) => {
    for (let i = 0; i < 100; i++) {
      const { data } = await call('GET', `/jobs/${jobId}`);
      if (['done', 'failed'].includes(data.status)) return data;
      await Bun.sleep(20);
    }
  };
  const failed = await finished((await call('POST', `/servers/${id}/backups`, { type: 'world', background: true })).data.id);
  expect(failed).toMatchObject({ status: 'failed', error: 'No world found. Has the server started at least once?', serverId: id });

  fs.mkdirSync(world, { recursive: true });
  fs.writeFileSync(path.join(world, 'level.dat'), 'before');
  const started = await call('POST', `/servers/${id}/backups`, { type: 'world', label: 'mine', background: true });
  expect(started).toMatchObject({ status: 202, data: { type: 'backup', label: 'Back up Jobs' } });
  expect((await finished(started.data.id)).status).toBe('done');

  const [backup] = (await call('GET', `/servers/${id}/backups`)).data.backups;
  fs.writeFileSync(path.join(world, 'level.dat'), 'after');
  const restore = await call('POST', `/servers/${id}/backups/${backup.id}/restore`, { background: true });
  expect(await finished(restore.data.id)).toMatchObject({ status: 'done', progress: 100 });
  expect(fs.readFileSync(path.join(world, 'level.dat'), 'utf8')).toBe('before');
});

test('should create Bedrock servers on their own ports', async () => {
  const bedrock = { type: 'bedrock', mcVersion: 'latest' };
  expect((await call('GET', '/settings/new-server')).data.bedrockPort).toBe(19132);
  expect((await addServer(bedrock)).port).toBe(19132);
  expect((await addServer(bedrock)).port).toBe(19133);
  expect((await call('POST', '/servers', { name: 'Old', type: 'bedrock', mcVersion: '1.21.4' })).status).toBe(400);
});

test('should save the address for Bedrock players, and find it again when emptied', async () => {
  expect((await call('PUT', '/settings/bedrock_address', { value: '203.0.113.5' })).status).toBe(200);
  for (const value of ['example.com', '1.2.3', 5, null]) expect((await call('PUT', '/settings/bedrock_address', { value })).status).toBe(400);
  expect((await call('GET', '/settings')).data.bedrock_address).toBe('203.0.113.5');
  await call('PUT', '/settings/bedrock_address', { value: '' });
  expect((await call('GET', '/settings')).data.bedrock_address).toBeNull();
});
