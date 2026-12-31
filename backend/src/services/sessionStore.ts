import { randomBytes } from 'crypto';

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

// In-memory session store. Sessions are lost on restart, which is acceptable
// for a self-hosted dashboard: users just log in again.
const expiryByToken = new Map<string, number>();

export function createSession(now = Date.now()): string {
  for (const [token, expiresAt] of expiryByToken) {
    if (expiresAt <= now) expiryByToken.delete(token);
  }
  const token = randomBytes(32).toString('hex');
  expiryByToken.set(token, now + SESSION_LIFETIME_MS);
  return token;
}

export function hasSession(token: string | undefined, now = Date.now()): boolean {
  return token !== undefined && (expiryByToken.get(token) ?? 0) > now;
}

export function endSession(token: string | undefined): void {
  if (token !== undefined) expiryByToken.delete(token);
}
