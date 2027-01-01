import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { CONSOLE_BUFFER_SIZE } from '../config';
import { listBackups } from '../models/Backup';
import { listJobs } from '../models/Job';
import { listServers } from '../models/Server';
import { getConsoleBuf, getServerRuntime } from '../services/DockerManager';
import { readPlayerFiles } from '../services/playerFiles';
import type { ServerConfig } from '../types';
import { answer, findServer, serverId } from './answer';

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };
const DEFAULT_LINES = 100;

const toTime = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());

function summarize({ id, name, type, mcVersion, port }: ServerConfig) {
  const { status, metrics } = getServerRuntime(id);
  return { id, name, type, minecraft: mcVersion, port, status, ...(status === 'running' && { playersOnline: metrics.playersOnline, playersMax: metrics.playersMax }) };
}

/** Only what is listed here gets out, so a new secret field can't slip through. */
function describe(server: ServerConfig) {
  const { status, metrics, startedAt, stoppedAt, crashDiagnosis } = getServerRuntime(server.id);
  const { memoryMb, javaVersion, pauseWhenEmpty, restartOnCrash, tags, extraPorts, modpackSlug, backupEnabled } = server;
  return {
    ...summarize(server), memoryMb, javaVersion, pauseWhenEmpty, restartOnCrash, tags, extraPorts,
    modpack: modpackSlug ?? null, automaticBackups: backupEnabled,
    ...(status === 'running' && { cpuPercent: metrics.cpuPercent, ramMb: metrics.ramMb, tps: metrics.tps }),
    startedAt: toTime(startedAt), stoppedAt: toTime(stoppedAt), crashCauses: crashDiagnosis,
  };
}

function describeBackups(id: string) {
  const running = listJobs().find(({ type, serverId: owner, status }) => type === 'backup' && owner === id && status === 'running');
  return {
    inProgress: running ? { percent: running.progress, step: running.step } : null,
    backups: listBackups(id).map(({ label, type, sizeBytes, createdAt }) => ({ label, type, sizeBytes, createdAt: `${createdAt.replace(' ', 'T')}Z` })), // Saved as UTC, without saying so.
  };
}

function describePlayers({ id, type }: ServerConfig) {
  const { ops, whitelist, banned } = readPlayerFiles({ id, type });
  return {
    online: getServerRuntime(id).playersOnline,
    operators: type === 'bedrock' ? 'Unknown, Bedrock only saves their IDs' : ops.map(({ name }) => name),
    whitelist: whitelist.map(({ name }) => name),
    banned: banned.map(({ name, reason }) => ({ name, reason })),
  };
}

export function addReadTools(mcp: McpServer): void {
  mcp.registerTool('list_servers', {
    title: 'List servers', annotations: READ_ONLY,
    description: 'All Minecraft servers with their ID, version, port, status and player count.',
    inputSchema: z.object({}),
  }, () => answer('list_servers', () => listServers().map(summarize)));

  mcp.registerTool('get_server', {
    title: 'Look at a server', annotations: READ_ONLY,
    description: 'Settings, CPU, memory, TPS and the likely causes of the last crash.',
    inputSchema: z.object({ serverId }),
  }, (input) => answer('get_server', () => describe(findServer(input.serverId))));

  mcp.registerTool('read_console', {
    title: 'Read the console', annotations: READ_ONLY,
    description: 'The newest console lines, oldest first. Includes chat, which players write. Empty after Spawnpoint restarts.',
    inputSchema: z.object({ serverId, lines: z.number().int().min(1).max(CONSOLE_BUFFER_SIZE).default(DEFAULT_LINES) }),
  }, (input) => answer('read_console', () => getConsoleBuf(findServer(input.serverId).id).slice(-input.lines).join('\n') || 'The console is empty.'));

  mcp.registerTool('list_players', {
    title: 'List players', annotations: READ_ONLY,
    description: 'Who is online, and the operators, whitelist and bans.',
    inputSchema: z.object({ serverId }),
  }, (input) => answer('list_players', () => describePlayers(findServer(input.serverId))));

  mcp.registerTool('list_backups', {
    title: 'List backups', annotations: READ_ONLY,
    description: 'The backups of a server, and the progress of one being made.',
    inputSchema: z.object({ serverId }),
  }, (input) => answer('list_backups', () => describeBackups(findServer(input.serverId).id)));
}
