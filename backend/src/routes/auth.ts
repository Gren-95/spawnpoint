import { Router } from 'express';
import { timingSafeEqual } from 'crypto';
import { DASHBOARD_USER, DASHBOARD_PASSWORD, LOGIN_METHOD, OIDC_SETTINGS } from '../config';
import { createSession, endSession, SESSION_LIFETIME_MS } from '../services/sessionStore';
import { isSignedIn, readSessionToken, SESSION_COOKIE } from '../middleware/auth';
import { getClientIp, isRateLimited, RATE_WINDOW_MS, resetAttempts } from '../middleware/loginRateLimit';
import { createOidcRouter } from './oidc';

const router = Router();

if (OIDC_SETTINGS) router.use('/oidc', createOidcRouter(OIDC_SETTINGS));

router.get('/check', (req, res) => {
  if (!LOGIN_METHOD) {
    res.json({ success: true, data: { required: false } });
    return;
  }
  res.json({ success: true, data: { required: true, authenticated: isSignedIn(req), method: LOGIN_METHOD } });
});

router.post('/login', (req, res) => {
  if (!LOGIN_METHOD) {
    res.json({ success: true, data: {} });
    return;
  }
  if (LOGIN_METHOD !== 'password') {
    res.status(403).json({ success: false, error: { message: 'Password sign-in is turned off' } });
    return;
  }

  const ip = getClientIp(req);

  if (isRateLimited(ip)) {
    res.setHeader('Retry-After', String(Math.ceil(RATE_WINDOW_MS / 1000)));
    res.status(429).json({ success: false, error: { message: 'Too many login attempts. Try again in 15 minutes.' } });
    return;
  }

  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ success: false, error: { message: 'Username and password required' } });
    return;
  }

  const validUser = safeCompare(username, DASHBOARD_USER);
  const validPass = safeCompare(password, DASHBOARD_PASSWORD);
  if (!validUser || !validPass) {
    res.status(401).json({ success: false, error: { message: 'Invalid credentials' } });
    return;
  }

  resetAttempts(ip);
  res.cookie(SESSION_COOKIE, createSession(), { httpOnly: true, sameSite: 'lax', maxAge: SESSION_LIFETIME_MS });
  res.json({ success: true, data: {} });
});

router.post('/logout', (req, res) => {
  endSession(readSessionToken(req));
  res.clearCookie(SESSION_COOKIE);
  res.json({ success: true, data: {} });
});

function safeCompare(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    timingSafeEqual(ba, ba); // consume constant time
    return false;
  }
  return timingSafeEqual(ba, bb);
}

export default router;
