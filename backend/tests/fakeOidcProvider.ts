import { createHash, generateKeyPairSync, sign } from 'crypto';

const KEY_ID = 'test-key';
const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A small provider that hands out one code per person and checks PKCE like a real one. */
export function startFakeProvider(clientId: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const { privateKey: strangerKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const grants = new Map<string, { nonce: string; challenge: string; userInfo: Record<string, unknown>; isForged: boolean }>();

  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === '/.well-known/openid-configuration') {
        return Response.json({
          issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/userinfo`, jwks_uri: `${issuer}/jwks`,
          response_types_supported: ['code'], subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'], scopes_supported: ['openid', 'email', 'profile', 'groups'],
        });
      }
      if (pathname === '/jwks') return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: KEY_ID, alg: 'RS256', use: 'sig' }] });
      if (pathname === '/userinfo') {
        const code = req.headers.get('authorization')!.replace('Bearer ', '');
        return Response.json({ sub: code, ...grants.get(code)!.userInfo });
      }
      if (pathname !== '/token') return new Response(null, { status: 404 });

      const form = new URLSearchParams(await req.text());
      const code = form.get('code')!;
      const grant = grants.get(code);
      const challenge = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
      if (!grant || grant.challenge !== challenge) return Response.json({ error: 'invalid_grant' }, { status: 400 });

      const now = Math.floor(Date.now() / 1000);
      const body = `${base64url({ alg: 'RS256', kid: KEY_ID })}.${base64url({ iss: issuer, aud: clientId, sub: code, nonce: grant.nonce, iat: now, exp: now + 60 })}`;
      const signature = sign('sha256', Buffer.from(body), grant.isForged ? strangerKey : privateKey).toString('base64url');
      return Response.json({ access_token: code, token_type: 'bearer', expires_in: 60, id_token: `${body}.${signature}` });
    },
  });
  const issuer = `http://localhost:${server.port}`;

  /** What happens at the provider once the person has typed their password there. */
  function approve(authorizeUrl: URL, userInfo: Record<string, unknown>, { isForged = false } = {}): string {
    const code = crypto.randomUUID();
    const { nonce, code_challenge: challenge, state } = Object.fromEntries(authorizeUrl.searchParams);
    grants.set(code, { nonce, challenge, userInfo, isForged });
    return `?${new URLSearchParams({ code, state })}`;
  }

  return { issuer, approve, stop: () => server.stop(true) };
}
