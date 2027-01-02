import { ApiError } from '../errors';
import type { ServerType } from '../types';

export const PLAYER_ACTIONS = ['op', 'deop', 'kick', 'ban', 'pardon', 'whitelist'] as const;
export type PlayerAction = typeof PLAYER_ACTIONS[number];
type Details = Record<string, string>;

/** Names on Bedrock can have spaces. They can't have quotes, so leaving those out changes no real name. */
export const formatPlayerName = (type: ServerType, name: string) => (type === 'bedrock' ? `"${name.replaceAll('"', '')}"` : name);

export function buildPlayerCommand(type: ServerType, action: PlayerAction, { username, reason, action: change }: Details): string {
  const name = formatPlayerName(type, username);
  if (type === 'bedrock' && (action === 'ban' || action === 'pardon')) {
    throw new ApiError('Bedrock servers have no ban list. Use the allowlist instead.', 400);
  }
  if (action === 'whitelist') return `${type === 'bedrock' ? 'allowlist' : 'whitelist'} ${change} ${name}`;
  return reason && (action === 'kick' || action === 'ban') ? `${action} ${name} ${reason}` : `${action} ${name}`;
}
