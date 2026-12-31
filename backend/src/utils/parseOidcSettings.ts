export interface OidcSettings {
  issuer: URL;
  clientId: string;
  clientSecret: string;
  redirectUri: URL;
  allowedEmails: ReadonlySet<string>;
  allowedGroups: ReadonlySet<string>;
}

export const OIDC_CALLBACK_PATH = '/api/auth/oidc/callback';

const REQUIRED = ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'PUBLIC_URL'] as const;
const ALLOW_LISTS = ['OIDC_ALLOWED_EMAILS', 'OIDC_ALLOWED_GROUPS'] as const;
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

export const isLoopback = ({ hostname }: URL): boolean => LOOPBACK_HOSTS.has(hostname);

function parseUrl(name: string, value: string): URL {
  if (!URL.canParse(value)) throw new Error(`${name} must be a full address, such as https://example.com`);
  const url = new URL(value);
  const isSafe = url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback(url));
  if (!isSafe) throw new Error(`${name} must start with https://`);
  return url;
}

const parseList = (value = '') => value.split(',').map((item) => item.trim()).filter(Boolean);

/** Undefined when OIDC is not in use. Throws on a half-finished setup, so it never leaves the dashboard open. */
export function parseOidcSettings(env: Record<string, string | undefined>): OidcSettings | undefined {
  const isInUse = Object.entries(env).some(([name, value]) => name.startsWith('OIDC_') && value?.trim());
  if (!isInUse) return undefined;

  const missing = REQUIRED.filter((name) => !env[name]?.trim());
  if (missing.length > 0) throw new Error(`OIDC sign-in also needs ${missing.join(', ')}`);

  const allowedEmails = new Set(parseList(env.OIDC_ALLOWED_EMAILS).map((email) => email.toLowerCase()));
  const allowedGroups = new Set(parseList(env.OIDC_ALLOWED_GROUPS));
  if (allowedEmails.size + allowedGroups.size === 0) {
    throw new Error(`OIDC sign-in needs ${ALLOW_LISTS.join(' or ')}, so that not everyone can get in`);
  }

  return {
    issuer: parseUrl('OIDC_ISSUER', env.OIDC_ISSUER!.trim()),
    clientId: env.OIDC_CLIENT_ID!.trim(),
    clientSecret: env.OIDC_CLIENT_SECRET!.trim(),
    redirectUri: new URL(OIDC_CALLBACK_PATH, parseUrl('PUBLIC_URL', env.PUBLIC_URL!.trim())),
    allowedEmails,
    allowedGroups,
  };
}
