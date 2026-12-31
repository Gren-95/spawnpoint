import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { freePort, spawnApp, untilReady } from './spawnApp';

const NEW_PROTOCOL = '2026-07-28';
const OLD_PROTOCOL = '2025-06-18';
const TOOLS = [
  'get_server', 'list_backups', 'list_players', 'list_servers', 'make_backup',
  'read_console', 'restart_server', 'run_command', 'start_server', 'stop_server',
];

let app: ReturnType<typeof spawnApp>;
let base: string;
let cookie: string;
let serverId: string;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-mcp-'));

const send = (url: string, method: string, body?: unknown, headers: Record<string, string> = {}) => fetch(base + url, {
  method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers },
});
const makeKey = async (): Promise<string> => (await (await send('/api/settings/mcp_key', 'POST')).json()).data.key;

function call(key: string | undefined, method: string, params: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return fetch(`${base}/mcp`, {
    method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    headers: {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': OLD_PROTOCOL,
      ...(key && { Authorization: `Bearer ${key}` }), ...headers,
    },
  });
}

async function readAnswer(res: Response) {
  const text = await res.text();
  const event = text.split('\n').find((line) => line.startsWith('data: {'));
  return JSON.parse(event ? event.slice('data: '.length) : text);
}

async function useTool(key: string, name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> {
  const { result, error } = await readAnswer(await call(key, 'tools/call', { name, arguments: args }));
  return { text: result?.content[0].text ?? error.message, isError: Boolean(error ?? result.isError) };
}

beforeAll(async () => {
  const port = await freePort();
  base = `http://localhost:${port}`;
  app = spawnApp(dataDir, { PORT: String(port), DASHBOARD_USER: 'admin', DASHBOARD_PASSWORD: 'right', DOCKER_HOST: 'tcp://127.0.0.1:1' });
  await untilReady(base);
  cookie = '';
  cookie = (await send('/api/auth/login', 'POST', { username: 'admin', password: 'right' })).headers.get('set-cookie')!.split(';')[0];
  serverId = (await (await send('/api/servers', 'POST', { name: 'Alpha', type: 'paper', mcVersion: '1.21.4', port: 25998 })).json()).data.id;
});
afterAll(async () => {
  app.kill();
  await app.exited;
  fs.rmSync(dataDir, { recursive: true });
});

describe('the MCP key', () => {
  test('should be needed, and MCP should be off without one', async () => {
    await send('/api/settings/mcp_key', 'DELETE');
    expect((await call('anything', 'tools/list')).status).toBe(404);
    const key = await makeKey();
    expect((await call(undefined, 'tools/list')).status).toBe(401);
    expect((await call(`${key}x`, 'tools/list')).status).toBe(401);
    expect((await call(undefined, 'tools/list', {}, { Cookie: cookie })).status).toBe(401);
    expect((await call(key, 'tools/list')).status).toBe(200);
  });

  test('should stop working when it is replaced or removed', async () => {
    const old = await makeKey();
    const key = await makeKey();
    expect((await call(old, 'tools/list')).status).toBe(401);
    await send('/api/settings/mcp_key', 'DELETE');
    expect((await call(key, 'tools/list')).status).toBe(404);
  });

  test('should only be made by someone signed in, and only be stored as a hash', async () => {
    expect((await send('/api/settings/mcp_key', 'POST', undefined, { Cookie: '' })).status).toBe(401);
    const key = await makeKey();
    const db = new Database(path.join(dataDir, 'mc.db'), { readonly: true });
    expect(JSON.stringify(db.query('SELECT * FROM settings').all())).not.toContain(key);
    db.close();
    const settings = await (await send('/api/settings', 'GET')).text();
    expect(settings).toContain('"mcp_key_set":true');
    expect(settings).not.toContain(key);
  });

  test('should not open the rest of the API', async () => {
    const headers = { Cookie: '', Authorization: `Bearer ${await makeKey()}` };
    expect((await send('/api/servers', 'GET', undefined, headers)).status).toBe(401);
  });
});

describe('the MCP endpoint', () => {
  test('should offer exactly these tools in the old and the new protocol', async () => {
    const key = await makeKey();
    const meta = { 'io.modelcontextprotocol/protocolVersion': NEW_PROTOCOL, 'io.modelcontextprotocol/clientCapabilities': {} };
    const answers = [
      await call(key, 'tools/list'),
      await call(key, 'tools/list', { _meta: meta }, { 'MCP-Protocol-Version': NEW_PROTOCOL, 'Mcp-Method': 'tools/list' }),
    ];
    for (const res of answers) {
      const { result } = await readAnswer(res);
      expect(result.tools.map(({ name }: { name: string }) => name).sort()).toEqual(TOOLS);
    }
  });

  test('should refuse other websites and other methods', async () => {
    const key = await makeKey();
    expect((await call(key, 'tools/list', {}, { Origin: 'https://evil.example' })).status).toBe(403);
    expect((await fetch(`${base}/mcp`, { headers: { Authorization: `Bearer ${key}` } })).status).toBe(405);
  });

  test('should not answer a search for a sign-in page with the dashboard', async () => {
    expect((await fetch(`${base}/.well-known/oauth-protected-resource/mcp`)).status).toBe(404);
  });
});

describe('the MCP tools', () => {
  test('should describe servers without their secrets or folders', async () => {
    const key = await makeKey();
    const list = await useTool(key, 'list_servers');
    expect(JSON.parse(list.text)).toEqual([{ id: serverId, name: 'Alpha', type: 'paper', minecraft: '1.21.4', port: 25998, status: 'stopped' }]);
    const { text } = await useTool(key, 'get_server', { serverId });
    expect(JSON.parse(text)).toMatchObject({ name: 'Alpha', status: 'stopped' });
    expect(text).not.toMatch(/rcon|hostDirectory/i);
  });

  test('should explain what went wrong', async () => {
    const key = await makeKey();
    expect(await useTool(key, 'get_server', { serverId: '../x' })).toMatchObject({ isError: true, text: expect.stringContaining('list_servers') });
    expect(await useTool(key, 'run_command', { serverId, command: 'say hi' })).toEqual({ isError: true, text: "Server isn't running" });
  });

  test('should refuse commands that are more than one plain line', async () => {
    const key = await makeKey();
    for (const command of ['say hi\nop Steve', '--host evil', '/say hi', '']) {
      const { isError, text } = await useTool(key, 'run_command', { serverId, command });
      expect(isError).toBe(true);
      expect(text).not.toContain("isn't running");
    }
  });

  test('should make a backup', async () => {
    const key = await makeKey();
    fs.mkdirSync(path.join(dataDir, 'servers', serverId, 'world', 'region'), { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'servers', serverId, 'world', 'level.dat'), 'x');
    expect((await useTool(key, 'make_backup', { serverId, label: 'from-mcp' })).isError).toBe(false);
    for (let i = 0; i < 60; i++) {
      const { backups } = JSON.parse((await useTool(key, 'list_backups', { serverId })).text);
      if (backups.length === 0) { await Bun.sleep(50); continue; }
      expect(backups[0]).toMatchObject({ label: 'from-mcp', type: 'world' });
      expect(backups[0]).not.toHaveProperty('filePath');
      expect(Math.abs(Date.now() - Date.parse(backups[0].createdAt))).toBeLessThan(60_000);
      return;
    }
    throw new Error('The backup was not made');
  });
});
