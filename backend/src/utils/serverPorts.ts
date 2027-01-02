import { ApiError } from '../errors';
import { RCON_PORT_INSIDE_CONTAINER } from '../config';
import type { ExtraPort, ServerConfig, ServerType } from '../types';

const GAME_PORT_INSIDE_JAVA = 25565;
export const GAME_PORT_INSIDE_BEDROCK = 19132;
const HIGHEST_PORT = 65535;
const MAX_EXTRA_PORTS = 20;

type GamePort = Pick<ServerConfig, 'type' | 'port'>;

/** Bedrock players connect over TCP and then play over UDP. */
export const getGamePorts = ({ type, port }: GamePort): ExtraPort[] => (
  type === 'bedrock' ? [{ port, protocol: 'tcp' }, { port, protocol: 'udp' }] : [{ port, protocol: 'tcp' }]
);
const getPortInside = (type: ServerType) => (type === 'bedrock' ? GAME_PORT_INSIDE_BEDROCK : GAME_PORT_INSIDE_JAVA);
// The first are mapped to the server's own port. The last would let anyone on the network try the console password.
const getKeptPorts = (type: ServerType): ExtraPort[] => [...getGamePorts({ type, port: getPortInside(type) }), { port: RCON_PORT_INSIDE_CONTAINER, protocol: 'tcp' }];

export const isSamePort = (a: ExtraPort, b: ExtraPort) => a.port === b.port && a.protocol === b.protocol;

export function parseExtraPorts(value: unknown, type: ServerType): ExtraPort[] {
  if (!Array.isArray(value) || value.length > MAX_EXTRA_PORTS) throw new ApiError(`extraPorts must be a list of at most ${MAX_EXTRA_PORTS} ports`, 400);
  const ports = value.map((entry): ExtraPort => {
    const { port, protocol } = entry ?? {};
    if (!Number.isInteger(port) || port < 1 || port > HIGHEST_PORT) throw new ApiError(`A port must be a number from 1 to ${HIGHEST_PORT}`, 400);
    if (protocol !== 'tcp' && protocol !== 'udp') throw new ApiError('A port must be TCP or UDP', 400);
    if (getKeptPorts(type).some((kept) => isSamePort(kept, { port, protocol }))) throw new ApiError(`${protocol.toUpperCase()} port ${port} is kept for the server itself. Choose another one.`, 400);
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
export const getOpenPorts = ({ extraPorts, ...game }: GamePort & Pick<ServerConfig, 'extraPorts'>): ExtraPort[] => [...getGamePorts(game), ...extraPorts];

/** Extra ports keep their number inside the container, because voice chat tells players the number it listens on. */
export function buildPortBindings({ type, port, extraPorts }: GamePort & Pick<ServerConfig, 'extraPorts'>): Record<string, { HostPort: string }[]> {
  return Object.fromEntries([
    ...getGamePorts({ type, port }).map(({ protocol }) => [`${getPortInside(type)}/${protocol}`, [{ HostPort: `${port}` }]]),
    ...extraPorts.map((extra) => [`${extra.port}/${extra.protocol}`, [{ HostPort: `${extra.port}` }]]),
  ]);
}
