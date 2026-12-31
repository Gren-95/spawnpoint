import crypto from 'crypto';

const RELEASES_LIST_URL = 'https://dl.playhorizon.dev/dist/releases.json';
const LAUNCHER_FILE = 'horizon-launcher-linux-x86_64.tar.gz';
const LAUNCHER_TAG = /^launcher@\d+\.\d+\.\d+$/;
// From packaging/server/releases-list-keys.txt in Horizon's repository, the same key its installer trusts.
const RELEASES_KEY = 'm++JJAsVOqwwVfOArWR4yvwctB7mxJbeapvFs2ZcUfw=';
const ED25519_KEY_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const SIGNED_PREFIX = Buffer.from('horizon dist v2 releases\n');

export interface SignedList { payload: string; signatures: string[] }
interface ReleasesList {
  format: number;
  role: string;
  bases: string[];
  tags: { tag: string; files?: { name: string; sha256: string }[] }[];
}
export interface LauncherDownload { url: string; sha256: string }

function isSigned(payload: Buffer, signatures: string[], key: string): boolean {
  const publicKey = crypto.createPublicKey({
    key: Buffer.concat([ED25519_KEY_PREFIX, Buffer.from(key, 'base64')]), format: 'der', type: 'spki',
  });
  const message = Buffer.concat([SIGNED_PREFIX, payload]);
  return signatures.some((signature) => crypto.verify(null, message, publicKey, Buffer.from(signature, 'base64')));
}

/** Picks the newest launcher from Horizon's releases list, and refuses a list Horizon did not sign. */
export function pickLauncher(list: SignedList, key = RELEASES_KEY): LauncherDownload {
  const payload = Buffer.from(list.payload, 'base64');
  if (!isSigned(payload, list.signatures, key)) throw new Error("Horizon's releases list has a bad signature. Nothing was installed.");

  const { format, role, bases, tags } = JSON.parse(payload.toString()) as ReleasesList;
  if (format !== 2 || role !== 'releases') throw new Error("Horizon's releases list has a format Spawnpoint doesn't know.");

  const [newest] = tags
    .filter(({ tag, files }) => LAUNCHER_TAG.test(tag) && files?.some(({ name }) => name === LAUNCHER_FILE))
    .sort((a, b) => b.tag.localeCompare(a.tag, 'en', { numeric: true }));
  if (!newest) throw new Error('Horizon offers no launcher for Linux right now.');

  const { sha256 } = newest.files!.find(({ name }) => name === LAUNCHER_FILE)!;
  return { url: bases[0].replace('{tag}', newest.tag).replace('{file}', LAUNCHER_FILE), sha256 };
}

export async function findLauncher(): Promise<LauncherDownload> {
  const res = await fetch(RELEASES_LIST_URL);
  if (!res.ok) throw new Error(`Couldn't download Horizon's releases list (${res.status}).`);
  return pickLauncher(await res.json() as SignedList);
}
