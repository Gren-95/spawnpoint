import type { IncomingMessage } from 'http';
import { Request, Response, NextFunction } from 'express';
import { LOGIN_METHOD } from '../config';
import { hasSession } from '../services/sessionStore';

export const SESSION_COOKIE = 'sp_session';

export function parseCookies(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch { /* Not a cookie Spawnpoint set, and one bad value must not fail the request. */ }
  }
  return out;
}

export function readSessionToken({ headers }: IncomingMessage): string | undefined {
  return parseCookies(headers.cookie ?? '')[SESSION_COOKIE];
}

export function isSignedIn(req: IncomingMessage): boolean {
  return !LOGIN_METHOD || hasSession(readSessionToken(req));
}

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!isSignedIn(req)) {
    res.status(401).json({ success: false, error: { message: 'Authentication required' } });
    return;
  }

  next();
}
