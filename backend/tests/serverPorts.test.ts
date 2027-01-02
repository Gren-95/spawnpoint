import { expect, test } from 'bun:test';
import { findContainerUsing } from '../src/services/portUse';
import type { ExtraPort } from '../src/types';
import { buildPortBindings, explainPortError, parseExtraPorts } from '../src/utils/serverPorts';

const MAP: ExtraPort = { port: 8100, protocol: 'tcp' };
const VOICE: ExtraPort = { port: 24454, protocol: 'udp' };

test('should open the game port and every extra port with its own type', () => {
  expect(buildPortBindings({ type: 'paper', port: 25570, extraPorts: [] })).toEqual({ '25565/tcp': [{ HostPort: '25570' }] });
  expect(buildPortBindings({ type: 'paper', port: 25570, extraPorts: [MAP, VOICE] })).toEqual({
    '25565/tcp': [{ HostPort: '25570' }], '8100/tcp': [{ HostPort: '8100' }], '24454/udp': [{ HostPort: '24454' }],
  });
});
test('should accept the same number as TCP and UDP and drop unknown fields', () => {
  expect(parseExtraPorts([{ ...MAP, host: '0.0.0.0' }, { port: 8100, protocol: 'udp' }], 'paper')).toEqual([MAP, { port: 8100, protocol: 'udp' }]);
});
test.each([
  ['no list', 'x'], ['an empty entry', [null]], ['text', [{ port: '8100', protocol: 'tcp' }]], ['zero', [{ port: 0, protocol: 'tcp' }]],
  ['too high', [{ port: 65536, protocol: 'tcp' }]], ['a fraction', [{ port: 1.5, protocol: 'tcp' }]], ['an unknown type', [{ port: 1, protocol: 'sctp' }]],
  ['a repeated port', [MAP, MAP]], ['the console port', [{ port: 25575, protocol: 'tcp' }]], ['too many', Array.from({ length: 21 }, (_, i) => ({ port: i + 1, protocol: 'tcp' }))],
])('should refuse %s', (_, value) => {
  expect(() => parseExtraPorts(value, 'paper')).toThrow(expect.objectContaining({ status: 400 }));
});
test('should name what uses a port', () => {
  const container = (Id: string, name: string, PublicPort: number, Type: string) => ({ Id, Names: [`/${name}`], Ports: [{ IP: '0.0.0.0', PrivatePort: 80, PublicPort, Type }] });
  const containers = [container('abc123', 'spawnpoint', 3000, 'tcp'), container('def', 'jellyfin', 8100, 'tcp'), container('ghi', 'mc-server-x', 24454, 'udp')];
  const find = (port: number, protocol: ExtraPort['protocol']) => findContainerUsing({ port, protocol }, containers, 'abc');
  expect([find(3000, 'tcp'), find(8100, 'tcp'), find(8100, 'udp'), find(24454, 'udp')]).toEqual(['the dashboard', 'the container "jellyfin"', undefined, undefined]);
});
test('should explain a taken port and leave other errors alone', () => {
  const taken = ['failed to bind host port 0.0.0.0:8155/tcp: address already in use ', 'Bind for 0.0.0.0:8155 failed: port is already allocated'];
  for (const message of taken) expect(explainPortError(new Error(message))).toMatchObject({ status: 409, message: expect.stringContaining('Port 8155 is already in use') });
  const other = new Error('no such image');
  expect(explainPortError(other)).toBe(other);
});
test('should open the port of a Bedrock server for joining and for playing', () => {
  const server = { type: 'bedrock', port: 19140, extraPorts: [VOICE] } as const;
  const own = [{ HostPort: '19140' }];
  expect(buildPortBindings({ ...server, extraPorts: [VOICE] })).toEqual({ '19132/tcp': own, '19132/udp': own, '24454/udp': [{ HostPort: '24454' }] });
  for (const protocol of ['tcp', 'udp']) expect(() => parseExtraPorts([{ port: 19132, protocol }], 'bedrock')).toThrow('is kept for the server itself');
  expect(parseExtraPorts([{ port: 25565, protocol: 'tcp' }], 'bedrock')).toHaveLength(1);
});
