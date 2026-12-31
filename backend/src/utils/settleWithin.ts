import { describeError } from './describeError';

/** Tells whether the work finished in time. Work that takes longer goes on, and a late error goes to the log. */
export async function settleWithin(work: Promise<unknown>, ms: number, source: string): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), ms); });
  const isDone = await Promise.race([work.then(() => true as const), timeout]).finally(() => clearTimeout(timer));
  if (!isDone) work.catch((err) => describeError(err, source));
  return isDone;
}
