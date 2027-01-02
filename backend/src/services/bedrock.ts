import Dockerode from 'dockerode';
import { getBedrockAddress } from '../models/DashboardSettings';
import { ApiError } from '../errors';
import type { ServerConfig } from '../types';
import { GAME_PORT_INSIDE_BEDROCK } from '../utils/serverPorts';

export const BEDROCK_IMAGE = 'itzg/minecraft-bedrock-server:latest';
export const BEDROCK_USER = '1000:1000'; // Commands only reach the server from the user it runs as.

// Connecting a UDP socket sends nothing, but makes Linux pick the address it would use.
const PROBE_COMMAND = 'exec 3<>/dev/udp/1.1.1.1/9 && cat /proc/net/udp';
const PROBE_TARGET = '01010101:0009';

/** Only a full version can be downloaded. */
export const isBedrockVersion = (version: string) => /^(latest|\d+(\.\d+){3})$/.test(version);

/** Players get this address from the server, so it has to be one they can reach. Docker's own address is not. */
export function buildBedrockEnv({ mcVersion, port }: ServerConfig, address: string, isFirstStart: boolean): string[] {
  return [
    'EULA=TRUE',
    `VERSION=${mcVersion.toUpperCase()}`,
    'UID=1000',
    'GID=1000',
    `SERVER_PORT=${GAME_PORT_INSIDE_BEDROCK}`,
    `SERVER_UDP_PORTS=${port}:${GAME_PORT_INSIDE_BEDROCK}`,
    `SERVER_PUBLIC_IP=${address}`,
    ...(isFirstStart ? ['ALLOW_LIST=false'] : []), // On by default, and empty, so nobody could join. Later it's the owner's choice.
  ];
}

/** Reads the address from /proc/net/udp, which has its bytes in reverse: BB00A8C0 is 192.168.0.187. */
export function parseLocalAddress(udpTable: string): string | undefined {
  const local = new RegExp(`\\b([0-9A-F]{8}):[0-9A-F]{4} ${PROBE_TARGET} `).exec(udpTable)?.[1];
  return local?.match(/../g)!.reverse().map((byte) => parseInt(byte, 16)).join('.');
}

/** This computer's address on the network. Only a container on the host's own network can see it. */
async function findLanAddress(docker: Dockerode, image: string): Promise<string> {
  const probe = await docker.createContainer({
    Image: image, Entrypoint: ['bash', '-c', PROBE_COMMAND], Tty: true, HostConfig: { NetworkMode: 'host' },
  });
  try {
    await probe.start();
    await probe.wait();
    const address = parseLocalAddress((await probe.logs({ stdout: true, stderr: true })).toString());
    if (!address) throw new ApiError("Couldn't find this computer's network address. Fill it in under Bedrock in Settings.", 409);
    return address;
  } finally {
    await probe.remove({ force: true });
  }
}

/** The image only has to be there already and have bash. */
export const getPlayerAddress = async (docker: Dockerode, image: string) => getBedrockAddress() ?? findLanAddress(docker, image);
