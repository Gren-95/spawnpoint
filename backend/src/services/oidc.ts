import * as client from 'openid-client';
import { isLoopback, type OidcSettings } from '../utils/parseOidcSettings';

/** Kept in the browser that started the sign-in, so nobody can finish it from another one. */
export interface PendingSignIn {
  state: string;
  nonce: string;
  codeVerifier: string;
}

export type Claims = Record<string, unknown>;

const BASE_SCOPES = 'openid email profile';
const GROUPS_SCOPE = 'groups';

/** One match in either list is enough. Emails count only when the provider has verified them. */
export function isAllowed(claims: Claims, { allowedEmails, allowedGroups }: OidcSettings): boolean {
  const { email, email_verified: isEmailVerified, groups } = claims;
  if (isEmailVerified === true && typeof email === 'string' && allowedEmails.has(email.toLowerCase())) return true;
  return Array.isArray(groups) && groups.some((group) => allowedGroups.has(group));
}

export function createOidcClient(settings: OidcSettings) {
  let configuration: client.Configuration | undefined;

  // Looked up on first use, so Spawnpoint starts and runs its servers even while the provider is down.
  async function getConfiguration(): Promise<client.Configuration> {
    configuration ??= await client.discovery(
      settings.issuer, settings.clientId, settings.clientSecret, undefined,
      // The library trusts HTTPS alone by default. This also checks the signature on every ID token.
      { execute: [client.enableNonRepudiationChecks, ...(isLoopback(settings.issuer) ? [client.allowInsecureRequests] : [])] },
    );
    return configuration;
  }

  async function startSignIn(): Promise<{ url: URL; pending: PendingSignIn }> {
    const config = await getConfiguration();
    const pending = {
      state: client.randomState(),
      nonce: client.randomNonce(),
      codeVerifier: client.randomPKCECodeVerifier(),
    };
    // Some providers reject scopes they do not know, so only ask for groups where it is listed.
    const hasGroupsScope = config.serverMetadata().scopes_supported?.includes(GROUPS_SCOPE);
    const url = client.buildAuthorizationUrl(config, {
      redirect_uri: settings.redirectUri.href,
      scope: hasGroupsScope ? `${BASE_SCOPES} ${GROUPS_SCOPE}` : BASE_SCOPES,
      state: pending.state,
      nonce: pending.nonce,
      code_challenge: await client.calculatePKCECodeChallenge(pending.codeVerifier),
      code_challenge_method: 'S256',
    });
    return { url, pending };
  }

  /** Checks the provider's answer and returns what it says about the person. Throws if anything is off. */
  async function finishSignIn(query: string, pending: PendingSignIn): Promise<Claims> {
    const config = await getConfiguration();
    const callbackUrl = new URL(settings.redirectUri);
    callbackUrl.search = query;
    const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
      expectedState: pending.state,
      expectedNonce: pending.nonce,
      pkceCodeVerifier: pending.codeVerifier,
      idTokenExpected: true,
    });
    const claims = tokens.claims()!;
    if (!config.serverMetadata().userinfo_endpoint) return claims;
    // Several providers send email and groups only here, not in the ID token.
    return { ...claims, ...await client.fetchUserInfo(config, tokens.access_token, claims.sub) };
  }

  return { startSignIn, finishSignIn };
}
