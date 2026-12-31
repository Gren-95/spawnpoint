import { Router, type CookieOptions, type Response } from 'express';
import { randomUUID } from 'crypto';
import { getClientIp, isRateLimited, resetAttempts } from '../middleware/loginRateLimit';
import { parseCookies, SESSION_COOKIE } from '../middleware/auth';
import { createOidcClient, isAllowed, type PendingSignIn } from '../services/oidc';
import { createSession, SESSION_LIFETIME_MS } from '../services/sessionStore';
import type { OidcSettings } from '../utils/parseOidcSettings';

const PENDING_COOKIE = 'sp_oidc';
const PENDING_LIFETIME_MS = 10 * 60 * 1000;

type SignInError = 'denied' | 'failed' | 'limited';

function readPending(cookie: string | undefined): PendingSignIn | undefined {
  const [state, nonce, codeVerifier] = cookie?.split('.') ?? [];
  return state && nonce && codeVerifier ? { state, nonce, codeVerifier } : undefined;
}

export function createOidcRouter(settings: OidcSettings): Router {
  const router = Router();
  const oidc = createOidcClient(settings);
  const cookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: settings.redirectUri.protocol === 'https:' };
  const pendingCookie: CookieOptions = { ...cookie, path: '/api/auth/oidc' };

  const sendBack = (res: Response, error: SignInError) => res.redirect(`/login?error=${error}`);

  function logFailure(step: string, err: unknown): void {
    const { code, message } = err as { code?: string; message?: string };
    console.error(`[oidc] ${randomUUID()} ${new Date().toISOString()} ${step} failed:`, JSON.stringify({ code, message }));
  }

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/login', async (_req, res) => {
    try {
      const { url, pending } = await oidc.startSignIn();
      const value = [pending.state, pending.nonce, pending.codeVerifier].join('.');
      res.cookie(PENDING_COOKIE, value, { ...pendingCookie, maxAge: PENDING_LIFETIME_MS });
      res.redirect(url.href);
    } catch (err) {
      logFailure('Starting sign-in', err);
      sendBack(res, 'failed');
    }
  });

  router.get('/callback', async (req, res) => {
    const pending = readPending(parseCookies(req.headers.cookie ?? '')[PENDING_COOKIE]);
    res.clearCookie(PENDING_COOKIE, pendingCookie);

    const ip = getClientIp(req);
    if (isRateLimited(ip)) return sendBack(res, 'limited');
    if (!pending) return sendBack(res, 'failed');

    try {
      const claims = await oidc.finishSignIn(req.originalUrl.split('?')[1] ?? '', pending);
      if (!isAllowed(claims, settings)) {
        console.warn(`[oidc] ${new Date().toISOString()} Refused subject`, JSON.stringify(claims.sub));
        return sendBack(res, 'denied');
      }
      resetAttempts(ip);
      res.cookie(SESSION_COOKIE, createSession(), { ...cookie, maxAge: SESSION_LIFETIME_MS });
      res.redirect('/');
    } catch (err) {
      logFailure('Sign-in', err);
      sendBack(res, 'failed');
    }
  });

  return router;
}
