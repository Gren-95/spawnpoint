import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { SERVERS_DIR } from '../config';
import type { ServerConfig } from '../types';
import { getModsDir } from '../utils/getModsDir';
import { MODRINTH_HEADERS } from './ModrinthClient';

/** Recognises installed files by their hash. Returns each Modrinth project ID with its file name. */
export async function getInstalledProjects({ id, type }: ServerConfig): Promise<Record<string, string>> {
  const modsDir = getModsDir(path.join(SERVERS_DIR, id), type);
  if (!fs.existsSync(modsDir)) return {};

  const hashes: Record<string, string> = {}; // Hash to file name.
  for (const file of fs.readdirSync(modsDir).filter((name) => name.endsWith('.jar'))) {
    hashes[crypto.createHash('sha1').update(fs.readFileSync(path.join(modsDir, file))).digest('hex')] = file;
  }
  if (Object.keys(hashes).length === 0) return {};

  const res = await fetch('https://api.modrinth.com/v2/version_files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...MODRINTH_HEADERS },
    body: JSON.stringify({ hashes: Object.keys(hashes), algorithm: 'sha1' }),
  });
  if (!res.ok) return {};
  const versions = await res.json() as Record<string, { project_id: string }>;
  return Object.fromEntries(Object.entries(versions).map(([hash, { project_id }]) => [project_id, hashes[hash]]));
}
