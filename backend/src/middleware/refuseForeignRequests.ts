import type { NextFunction, Request, Response } from 'express';
import { CORS_ORIGINS } from '../config';
import { ApiError } from '../errors';
import { isForeignRequest } from '../utils/isForeignRequest';

const READ_ONLY_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Other websites could otherwise control servers through the browser of someone who can reach Spawnpoint. */
export function refuseForeignRequests(req: Request, _res: Response, next: NextFunction): void {
  if (READ_ONLY_METHODS.has(req.method) || !isForeignRequest(req.headers, CORS_ORIGINS)) return next();
  next(new ApiError('This request came from another site. If this is your address, add it to CORS_ORIGIN.', 403));
}
