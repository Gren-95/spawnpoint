import type { NextFunction, Request, Response } from 'express';
import { describeError } from '../utils/describeError';

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  const { status, message } = describeError(err, `${req.method} ${JSON.stringify(req.path)}`);
  if (res.headersSent) return next(err);
  res.status(status).json({ success: false, error: { message } });
}
