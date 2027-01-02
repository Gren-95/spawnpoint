import fs from 'fs';
import path from 'path';
import { SERVERS_DIR } from '../config';
import type { ServerConfig } from '../types';

interface Player { uuid: string; name: string }
interface Operator extends Player { level: number; bypassesPlayerLimit: boolean }
interface BannedPlayer extends Player { source: string; expires: string; reason: string; created: string }
interface SeenPlayer extends Player { expiresOn: string }
interface BedrockPlayer { name: string; xuid?: string } // The ID is added when the player first joins.

function readJson<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return [];
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T[]; } catch { return []; }
}

/** The player lists Minecraft keeps next to the world. */
export function readPlayerFiles({ id, type }: Pick<ServerConfig, 'id' | 'type'>) {
  const read = <T>(file: string) => readJson<T>(path.join(SERVERS_DIR, id, file));
  if (type === 'bedrock') {
    const whitelist = read<BedrockPlayer>('allowlist.json').map(({ name, xuid }): Player => ({ uuid: xuid ?? name, name }));
    return { ops: [], whitelist, banned: [], usercache: [] }; // Bedrock only saves the IDs of operators, not their names.
  }
  return {
    ops: read<Operator>('ops.json'),
    whitelist: read<Player>('whitelist.json'),
    banned: read<BannedPlayer>('banned-players.json'),
    usercache: read<SeenPlayer>('usercache.json'),
  };
}
