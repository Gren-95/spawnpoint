import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../errors';
import { hasMcpKey, isMcpKey } from '../models/McpKey';

const BEARER = /^Bearer (\S+)$/i;

/** Asked for even when the dashboard itself has no password. */
export function requireMcpKey(req: Request, res: Response, next: NextFunction): void {
  if (!hasMcpKey()) return next(new ApiError('MCP is off. Make a key in Settings to turn it on.', 404));
  const key = BEARER.exec(req.headers.authorization ?? '')?.[1];
  if (key && isMcpKey(key)) return next();
  res.set('WWW-Authenticate', 'Bearer');
  next(new ApiError('Wrong or missing MCP key', 401));
}
