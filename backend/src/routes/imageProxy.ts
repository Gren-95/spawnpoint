import { ApiError } from '../errors';
import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import dns from 'dns';
import net from 'net';

const router = Router();

// Only proxy images from these trusted CDNs
const ALLOWED_HOSTS = new Set([
  'cdn.modrinth.com',
  'media.forgecdn.net',
  'mediafilez.forgecdn.net',
]);

// Block private/loopback IP ranges to prevent SSRF via DNS rebinding
function isPrivateIp(ip: string): boolean {
  // Strip IPv6 mapped IPv4 prefix
  const addr = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (addr === '::1' || addr === 'localhost') return true;
  if (!net.isIPv4(addr)) return false; // block non-IPv4 to be safe
  const parts = addr.split('.').map(Number);
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) || // link-local
    (a === 0)
  );
}

async function resolvedToPrivate(hostname: string): Promise<boolean> {
  try {
    const addrs = await dns.promises.resolve4(hostname);
    return addrs.some(isPrivateIp);
  } catch {
    return true; // block on DNS failure
  }
}

interface CacheEntry {
  data: Buffer;
  contentType: string;
  cachedAt: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHE_ENTRIES = 1000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_CACHE_BYTES = 100 * 1024 * 1024;
let cacheBytes = 0;

function forget(url: string): void {
  cacheBytes -= cache.get(url)?.data.length ?? 0;
  cache.delete(url);
}

/** Oldest first, until the new image fits. */
function remember(url: string, entry: CacheEntry): void {
  forget(url);
  for (const oldest of cache.keys()) {
    if (cache.size < MAX_CACHE_ENTRIES && cacheBytes + entry.data.length <= MAX_CACHE_BYTES) break;
    forget(oldest);
  }
  cache.set(url, entry);
  cacheBytes += entry.data.length;
}

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // An SVG opened on its own could otherwise run a script as if it were Spawnpoint.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const url = (req.query.url as string) ?? '';
    if (!url) return next(new ApiError('url parameter required', 400));

    let parsed: URL;
    try { parsed = new URL(url); } catch {
      return next(new ApiError('Invalid URL', 400));
    }
    if (!ALLOWED_HOSTS.has(parsed.hostname)) {
      return next(new ApiError('Image host not allowed', 403));
    }

    // Resolve hostname and block private IPs (prevents SSRF via DNS rebinding)
    if (await resolvedToPrivate(parsed.hostname)) {
      return next(new ApiError('Image host not allowed', 403));
    }

    // Serve from cache if fresh
    const cached = cache.get(url);
    if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Cache', 'HIT');
      return res.send(cached.data);
    }

    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Spawnpoint/1.0 (self-hosted MC manager)' },
    });
    if (!resp.ok) return next(new ApiError(`Upstream ${resp.status}`, 502));

    const contentType = resp.headers.get('content-type') ?? 'image/png';
    if (!contentType.startsWith('image/')) {
      return next(new ApiError('Not an image', 400));
    }

    if (Number(resp.headers.get('content-length')) > MAX_IMAGE_BYTES) return next(new ApiError('Image is too large', 413));
    const data = Buffer.from(await resp.arrayBuffer());
    if (data.length > MAX_IMAGE_BYTES) return next(new ApiError('Image is too large', 413));

    remember(url, { data, contentType, cachedAt: Date.now() });

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Cache', 'MISS');
    res.send(data);
  } catch (err) { next(err); }
});

export default router;
