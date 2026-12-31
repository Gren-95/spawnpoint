import fs from 'fs';
import path from 'path';
import { SERVERS_DIR } from '../config';

interface Player { uuid: string; name: string }
interface Operator extends Player { level: number; bypassesPlayerLimit: boolean }
interface BannedPlayer extends Player { source: string; expires: string; reason: string; created: string }
interface SeenPlayer extends Player { expiresOn: string }

function readJson<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return [];
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T[]; } catch { return []; }
}

/** The player lists Minecraft keeps next to the world. */
export function readPlayerFiles(serverId: string) {
  const read = <T>(file: string) => readJson<T>(path.join(SERVERS_DIR, serverId, file));
  return {
    ops: read<Operator>('ops.json'),
    whitelist: read<Player>('whitelist.json'),
    banned: read<BannedPlayer>('banned-players.json'),
    usercache: read<SeenPlayer>('usercache.json'),
  };
}
