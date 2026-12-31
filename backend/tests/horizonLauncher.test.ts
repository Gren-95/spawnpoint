import { expect, test } from 'bun:test';
import crypto from 'crypto';
import { pickLauncher } from '../src/services/horizonLauncher';

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const KEY = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
const FILE = 'horizon-launcher-linux-x86_64.tar.gz';
const launcher = (version: string) => ({ tag: `launcher@${version}`, files: [{ name: FILE, sha256: `sha-${version}` }] });

function sign(tags: unknown[], format = 2) {
  const payload = Buffer.from(JSON.stringify({ format, role: 'releases', bases: ['https://example.com/{tag}/{file}'], tags }));
  const signature = crypto.sign(null, Buffer.concat([Buffer.from('horizon dist v2 releases\n'), payload]), privateKey);
  return { payload: payload.toString('base64'), signatures: [signature.toString('base64')] };
}

test('should pick the newest launcher by number', () => {
  const list = sign([launcher('0.2.9'), launcher('0.2.175'), { tag: 'nightly-2026-12-31-b7fad5b', files: [] }, { tag: 'launcher@0.3.0', files: [] }]);
  expect(pickLauncher(list, KEY)).toEqual({ url: `https://example.com/launcher@0.2.175/${FILE}`, sha256: 'sha-0.2.175' });
});

test('should refuse a list that was changed or signed by someone else', () => {
  const list = sign([launcher('0.2.175')]);
  expect(() => pickLauncher({ ...list, payload: sign([launcher('9.9.9')]).payload }, KEY)).toThrow('bad signature');
  expect(() => pickLauncher(list)).toThrow('bad signature');
  expect(() => pickLauncher({ ...list, signatures: [] }, KEY)).toThrow('bad signature');
});

test('should say when the list is unknown or has no launcher', () => {
  expect(() => pickLauncher(sign([launcher('0.2.175')], 3), KEY)).toThrow('format');
  expect(() => pickLauncher(sign([]), KEY)).toThrow('no launcher');
});
