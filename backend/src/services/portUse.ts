import fs from 'fs';
import os from 'os';
import Dockerode from 'dockerode';
import { PORT } from '../config';
import { ApiError } from '../errors';
import { listServers } from '../models/Server';
import type { ExtraPort, ServerConfig } from '../types';
import { getOpenPorts, isSamePort } from '../utils/serverPorts';
import { getServerRuntime } from './DockerManager';

const docker = new Dockerode({ socketPath: '/var/run/docker.sock' });

type Container = Pick<Dockerode.ContainerInfo, 'Id' | 'Names' | 'Ports'>;

/** Names the container that has this port open. Game servers are left out, because the server list knows those better. */
export function findContainerUsing({ port, protocol }: ExtraPort, containers: Container[], ownHostname: string): string | undefined {
  const user = containers.find(({ Names, Ports }) => !Names[0].startsWith('/mc-server-')
    && Ports.some(({ PublicPort, Type }) => PublicPort === port && Type === protocol));
  if (!user) return undefined;
  return user.Id.startsWith(ownHostname) ? 'the dashboard' : `the container "${user.Names[0].slice(1)}"`;
}

export async function assertPortsFree(ports: ExtraPort[], serverId: string): Promise<void> {
  if (ports.length === 0) return;
  const others = listServers().filter(({ id }) => id !== serverId);
  const containers = await docker.listContainers();
  // Without a container of its own, or on the host's network, the dashboard has no published ports to find.
  const own = containers.find(({ Id }) => Id.startsWith(os.hostname()));
  const isOnHostNetwork = !fs.existsSync('/.dockerenv') || own?.HostConfig.NetworkMode === 'host';
  for (const port of ports) {
    const server = others.find((other) => getOpenPorts(other).some((open) => isSamePort(open, port)));
    const isDashboard = isOnHostNetwork && port.protocol === 'tcp' && port.port === PORT;
    const user = server ? `"${server.name}"` : isDashboard ? 'the dashboard' : findContainerUsing(port, containers, os.hostname());
    if (user) throw new ApiError(`Port ${port.port} is already used by ${user}`, 409);
  }
}

/** Servers may share a port as long as they do not run at the same time. */
export function assertNoRunningConflict(server: ServerConfig): void {
  const ports = getOpenPorts(server);
  for (const other of listServers()) {
    if (other.id === server.id || !['running', 'starting'].includes(getServerRuntime(other.id).status)) continue;
    const shared = getOpenPorts(other).find((open) => ports.some((port) => isSamePort(open, port)));
    if (shared) throw new ApiError(`Port ${shared.port} is already in use by "${other.name}"`, 409);
  }
}
