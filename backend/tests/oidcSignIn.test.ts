import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { startFakeProvider } from './fakeOidcProvider';

const CLIENT_ID = 'spawnpoint';
const provider = startFakeProvider(CLIENT_ID);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-oidc-'));
let app: ReturnType<typeof startApp>;
let base: string;
let visitors = 0;

const freePort = () => new Promise<number>((resolve) => {
  const probe = net.createServer().listen(0, () => {
    const { port } = probe.address() as net.AddressInfo;
    probe.close(() => resolve(port));
  });
});

const startApp = (env: Record<string, string>) => Bun.spawn(['bun', 'src/index.ts'], {
  cwd: path.resolve(import.meta.dir, '..'), stdout: 'ignore', stderr: 'pipe',
  env: { PATH: process.env.PATH!, HOME: dataDir, DATA_DIR: dataDir, HOST_DATA_DIR: dataDir, DASHBOARD_USER: 'admin', DASHBOARD_PASSWORD: 'old', ...env },
});

const readCookie = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(';')[0];

/** One browser with its own address, so the attempts of one test do not limit another. */
function visitor() {
  const address = `10.0.0.${++visitors}`;
  return (url: string, cookie = '', init: RequestInit = {}) =>
    fetch(`${base}${url}`, { redirect: 'manual', ...init, headers: { cookie, 'x-forwarded-for': address, ...init.headers } });
}

async function beginSignIn(visit = visitor()) {
  const res = await visit('/api/auth/oidc/login');
  return { visit, pending: readCookie(res, 'sp_oidc')!, authorizeUrl: new URL(res.headers.get('location')!) };
}

async function signIn(userInfo: Record<string, unknown>, options?: { isForged: boolean }) {
  const { visit, pending, authorizeUrl } = await beginSignIn();
  const res = await visit(`/api/auth/oidc/callback${provider.approve(authorizeUrl, userInfo, options)}`, pending);
  return { visit, location: res.headers.get('location'), session: readCookie(res, 'sp_session') };
}

const isWsOpen = (cookie = '') => new Promise<boolean>((resolve) => {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie } } as unknown as string[]);
  ws.onopen = () => { ws.close(); resolve(true); };
  ws.onerror = () => resolve(false);
});

beforeAll(async () => {
  const port = await freePort();
  base = `http://localhost:${port}`;
  app = startApp({
    PORT: String(port), PUBLIC_URL: base, OIDC_ISSUER: provider.issuer, OIDC_CLIENT_ID: CLIENT_ID, OIDC_CLIENT_SECRET: 'secret',
    OIDC_ALLOWED_EMAILS: 'ann@example.com', OIDC_ALLOWED_GROUPS: 'mc-admins',
  });
  for (let i = 0; i < 100 && !await fetch(`${base}/api/health`).catch(() => null); i++) await Bun.sleep(50);
});

afterAll(() => {
  app.kill();
  provider.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe('with OIDC on', () => {
  test('should close the API and the console to visitors', async () => {
    const visit = visitor();
    expect((await visit('/api/servers')).status).toBe(401);
    expect((await visit('/api/servers', 'sp_session=made-up; broken=%')).status).toBe(401);
    expect(await isWsOpen()).toBe(false);
    expect((await (await visit('/api/auth/check')).json()).data).toEqual({ required: true, authenticated: false, method: 'oidc' });
  });

  test('should refuse the old password', async () => {
    const body = JSON.stringify({ username: 'admin', password: 'old' });
    const res = await visitor()('/api/auth/login', '', { method: 'POST', body, headers: { 'Content-Type': 'application/json' } });
    expect(res.status).toBe(403);
    expect(readCookie(res, 'sp_session')).toBeUndefined();
  });

  test('should send the browser to the provider with PKCE', async () => {
    const { authorizeUrl } = await beginSignIn();
    expect(authorizeUrl.origin).toBe(provider.issuer);
    expect(Object.fromEntries(authorizeUrl.searchParams)).toMatchObject({
      redirect_uri: `${base}/api/auth/oidc/callback`, scope: 'openid email profile groups', code_challenge_method: 'S256',
    });
  });

  test('should let in a listed email until they sign out', async () => {
    const { visit, location, session } = await signIn({ email: 'Ann@example.com', email_verified: true });
    expect(location).toBe('/');
    expect((await visit('/api/servers', session)).status).toBe(200);
    expect(await isWsOpen(session)).toBe(true);
    await visit('/api/auth/logout', session, { method: 'POST' });
    expect((await visit('/api/servers', session)).status).toBe(401);
  });

  test('should let in a member of a listed group', async () => {
    expect((await signIn({ groups: ['players', 'mc-admins'] })).session).toBeDefined();
  });

  test.each([
    ['another email', { email: 'eve@example.com', email_verified: true }],
    ['an unverified email', { email: 'ann@example.com', email_verified: false }],
    ['an email with no word on whether it is verified', { email: 'ann@example.com' }],
    ['other groups', { groups: ['players'] }],
    ['a group name as plain text', { groups: 'mc-admins' }],
  ])('should refuse %s', async (_name, userInfo) => {
    const { location, session } = await signIn(userInfo);
    expect(location).toBe('/login?error=denied');
    expect(session).toBeUndefined();
  });

  test('should refuse a token signed by someone else', async () => {
    const { location, session } = await signIn({ groups: ['mc-admins'] }, { isForged: true });
    expect(location).toBe('/login?error=failed');
    expect(session).toBeUndefined();
  });

  test('should refuse a sign-in started in another browser', async () => {
    const attacker = await beginSignIn();
    const victim = await beginSignIn();
    const query = provider.approve(attacker.authorizeUrl, { groups: ['mc-admins'] });
    for (const cookie of [victim.pending, '', 'sp_oidc=%', 'sp_oidc=a.b']) {
      const res = await victim.visit(`/api/auth/oidc/callback${query}`, cookie);
      expect(res.headers.get('location')).toBe('/login?error=failed');
      expect(readCookie(res, 'sp_session')).toBeUndefined();
    }
  });

  test('should slow down repeated failures', async () => {
    const visit = visitor();
    for (let i = 0; i < 5; i++) await visit('/api/auth/oidc/callback');
    expect((await visit('/api/auth/oidc/callback')).headers.get('location')).toBe('/login?error=limited');
  });
});

test('should not start when nobody is listed', async () => {
  const unsafe = startApp({ PORT: '0', PUBLIC_URL: base, OIDC_ISSUER: provider.issuer, OIDC_CLIENT_ID: CLIENT_ID, OIDC_CLIENT_SECRET: 'top-secret' });
  expect(await unsafe.exited).not.toBe(0);
  const log = await new Response(unsafe.stderr).text();
  expect(log).toContain('so that not everyone can get in');
  expect(log).not.toContain('top-secret');
});
