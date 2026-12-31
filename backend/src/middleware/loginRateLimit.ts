import type { Request } from 'express';

export const RATE_WINDOW_MS = 15 * 60 * 1000;
const CLIENT_LIMIT = 5;
// The address a proxy passes on can be made up, so whoever really connects has a limit too. Everyone behind a proxy shares it.
const CONNECTION_LIMIT = 30;

const attempts = new Map<string, { count: number; resetAt: number }>();

function getKeys({ headers, socket }: Request): { client: string; connection: string } {
  const connection = socket.remoteAddress ?? 'unknown';
  const forwarded = headers['x-forwarded-for']?.toString().split(',')[0].trim();
  return { client: `client ${forwarded || connection}`, connection: `connection ${connection}` };
}

const isOver = (key: string, limit: number) => (attempts.get(key)?.count ?? 0) >= limit;

function count(key: string, now: number): void {
  const entry = attempts.get(key);
  if (entry) entry.count++;
  else attempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
}

/** Counts this attempt. Refused ones don't count, so one visitor can't use up the limit of a whole proxy. */
export function isRateLimited(req: Request, now = Date.now()): boolean {
  for (const [key, { resetAt }] of attempts) {
    if (now > resetAt) attempts.delete(key);
  }
  const { client, connection } = getKeys(req);
  if (isOver(client, CLIENT_LIMIT) || isOver(connection, CONNECTION_LIMIT)) return true;
  count(client, now);
  count(connection, now);
  return false;
}

/** After signing in. Only takes back this one attempt for the connection, which others may be guessing on. */
export function resetAttempts(req: Request): void {
  const { client, connection } = getKeys(req);
  attempts.delete(client);
  const shared = attempts.get(connection);
  if (shared) shared.count--;
}
