import { ApiError } from '../errors';

type Work = 'backup' | 'restore' | 'update';

const DESCRIPTIONS: Record<Work, string> = {
  backup: 'A backup of this server is being made',
  restore: 'A backup of this server is being restored',
  update: 'The modpack of this server is being updated',
};
const working = new Map<string, Work>();

const refuse = (work: Work): never => { throw new ApiError(`${DESCRIPTIONS[work]}. Wait until it is done.`, 409); };

export const isBusy = (serverId: string): boolean => working.has(serverId);

export function assertNotBusy(serverId: string): void {
  const work = working.get(serverId);
  if (work) refuse(work);
}

/** A server that starts on half-restored files can damage its world. */
export function assertCanStart(serverId: string): void {
  if (working.get(serverId) === 'restore') refuse('restore');
}

/** Only one thing at a time may read or replace all files of a server. */
export async function withServerLock<T>(serverId: string, work: Work, action: () => Promise<T>): Promise<T> {
  assertNotBusy(serverId);
  working.set(serverId, work);
  try {
    return await action();
  } finally {
    working.delete(serverId);
  }
}
