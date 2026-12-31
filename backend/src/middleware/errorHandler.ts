import { randomUUID } from 'crypto';
import { Request, Response, NextFunction } from 'express';

const FIRST_SERVER_ERROR = 500;

/** Errors from the system or the database can name folders and tables. They belong in the log only. */
function isInternal(err: unknown): boolean {
  const { code, name } = err as { code?: unknown; name?: string };
  return !(err instanceof Error) || typeof code === 'string' || name === 'SQLiteError' || err instanceof TypeError;
}

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  const status = (err as { status?: number } | undefined)?.status ?? FIRST_SERVER_ERROR;
  let message = err instanceof Error ? err.message : 'Something went wrong';
  if (status >= FIRST_SERVER_ERROR) {
    const id = randomUUID().slice(0, 8);
    console.error(`[error ${id}] ${new Date().toISOString()} ${req.method} ${JSON.stringify(req.path)}`, err);
    if (isInternal(err)) message = `Something went wrong. Look for "error ${id}" in the Spawnpoint log.`;
  }
  if (res.headersSent) return next(err);
  res.status(status).json({ success: false, error: { message } });
}
