import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { deleteSetting, getSetting, setSetting } from './Setting';

const HASH_SETTING = 'mcp_key_hash';
const KEY_BYTES = 32;

// The key is long and random, so unlike a password it needs no slow hash.
const hash = (key: string): Buffer => createHash('sha256').update(key).digest();

export const hasMcpKey = (): boolean => getSetting(HASH_SETTING) !== null;
export const removeMcpKey = (): void => deleteSetting(HASH_SETTING);

/** Replaces the old key. Only a hash is kept, so this is the one time the key can be read. */
export function createMcpKey(): string {
  const key = `sp_${randomBytes(KEY_BYTES).toString('base64url')}`;
  setSetting(HASH_SETTING, hash(key).toString('hex'));
  return key;
}

export function isMcpKey(key: string): boolean {
  const saved = getSetting(HASH_SETTING);
  return saved !== null && timingSafeEqual(hash(key), Buffer.from(saved, 'hex'));
}
