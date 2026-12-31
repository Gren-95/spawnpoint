import { ApiError } from '../errors';
import { RCON_PORT_INSIDE_CONTAINER } from '../config';
import type { ExtraPort, ServerConfig } from '../types';

const GAME_PORT_INSIDE_CONTAINER = 25565;
const HIGHEST_PORT = 65535;
const MAX_EXTRA_PORTS = 20;
// The first is mapped to the server's own port. The second would let anyone on the network try the console password.
const KEPT_PORTS = [GAME_PORT_INSIDE_CONTAINER, RCON_PORT_INSIDE_CONTAINER];

export const isSamePort = (a: ExtraPort, b: ExtraPort) => a.port === b.port && a.protocol === b.protocol;

export function parseExtraPorts(value: unknown): ExtraPort[] {
  if (!Array.isArray(value) || value.length > MAX_EXTRA_PORTS) throw new ApiError(`extraPorts must be a list of at most ${MAX_EXTRA_PORTS} ports`, 400);
  const ports = value.map((entry): ExtraPort => {
    const { port, protocol } = entry ?? {};
    if (!Number.isInteger(port) || port < 1 || port > HIGHEST_PORT) throw new ApiError(`A port must be a number from 1 to ${HIGHEST_PORT}`, 400);
    if (protocol !== 'tcp' && protocol !== 'udp') throw new ApiError('A port must be TCP or UDP', 400);
    if (protocol === 'tcp' && KEPT_PORTS.includes(port)) throw new ApiError(`TCP port ${port} is kept for the server itself. Choose another one.`, 400);
    return { port, protocol };
  });
  const repeated = ports.find((port, index) => ports.findIndex((other) => isSamePort(other, port)) !== index);
  if (repeated) throw new ApiError(`Port ${repeated.port} is in the list twice`, 400);
  return ports;
}

/** Docker's own words for a taken port mean little to most people. Other errors are returned as they are. */
export function explainPortError(error: unknown): unknown {
  const port = error instanceof Error && /(?:host port|Bind for) \S*:(\d+).*(?:address already in use|port is already allocated)/s.exec(error.message)?.[1];
  return port ? new ApiError(`Port ${port} is already in use by another program on this computer`, 409) : error;
}

/** Every port the server opens on this machine. */
export const getOpenPorts = ({ port, extraPorts }: Pick<ServerConfig, 'port' | 'extraPorts'>): ExtraPort[] => [{ port, protocol: 'tcp' }, ...extraPorts];

/** Extra ports keep their number inside the container, because voice chat tells players the number it listens on. */
export function buildPortBindings({ port, extraPorts }: Pick<ServerConfig, 'port' | 'extraPorts'>): Record<string, { HostPort: string }[]> {
  return Object.fromEntries([
    [`${GAME_PORT_INSIDE_CONTAINER}/tcp`, [{ HostPort: `${port}` }]],
    ...extraPorts.map((extra) => [`${extra.port}/${extra.protocol}`, [{ HostPort: `${extra.port}` }]]),
  ]);
}
