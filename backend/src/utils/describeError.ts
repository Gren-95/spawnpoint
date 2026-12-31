import { randomUUID } from 'crypto';

const FIRST_SERVER_ERROR = 500;

/** Errors from the system or the database can name folders and tables. They belong in the log only. */
function isInternal(err: unknown): boolean {
  const { code, name } = err as { code?: unknown; name?: string };
  return !(err instanceof Error) || typeof code === 'string' || name === 'SQLiteError' || err instanceof TypeError;
}

/** What to tell the user. Logs the error itself when it is Spawnpoint's fault. */
export function describeError(err: unknown, source: string): { status: number; message: string } {
  const status = (err as { status?: number } | undefined)?.status ?? FIRST_SERVER_ERROR;
  const message = err instanceof Error ? err.message : 'Something went wrong';
  if (status < FIRST_SERVER_ERROR) return { status, message };
  const id = randomUUID().slice(0, 8);
  console.error(`[error ${id}] ${new Date().toISOString()} ${source}`, err);
  return { status, message: isInternal(err) ? `Something went wrong. Look for "error ${id}" in the Spawnpoint log.` : message };
}
