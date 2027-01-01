import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { getTimeZone } from '../models/DashboardSettings';
import { getConsoleBuf, getServerRuntime, restartServer, sendCommand, startServer, stopServer } from '../services/DockerManager';
import { startJob } from '../services/JobRunner';
import { makeBackup } from '../services/manualBackups';
import { assertNoRunningConflict } from '../services/portUse';
import type { ServerConfig } from '../types';
import { getWallClock } from '../utils/getWallClock';
import { assertNotBusy } from '../utils/serverLock';
import { settleWithin } from '../utils/settleWithin';
import { answer, findServer, serverId } from './answer';

const ANSWER_WITHIN_MS = 15_000; // Assistants give up after about a minute. The first start downloads for longer.
const LINES_AFTER_COMMAND = 15;
const BEDROCK_ANSWER_MS = 500; // Its answers come through the log, a moment later.
const MAX_COMMAND_LENGTH = 1000;
const MAX_LABEL_LENGTH = 60;

const log = (tool: string, { id }: ServerConfig) => console.log(`[mcp] ${new Date().toISOString()} ${tool} ${id}`);

async function changeState(tool: string, id: string, change: (server: ServerConfig) => Promise<void>): Promise<string> {
  const server = findServer(id);
  log(tool, server);
  const isDone = await settleWithin(change(server), ANSWER_WITHIN_MS, `MCP ${tool}`);
  const { status } = getServerRuntime(id);
  return `Status: ${status}.${isDone && status !== 'starting' ? '' : ' Still working on it. Check again with get_server.'}`;
}

async function startSafely(server: ServerConfig): Promise<void> {
  assertNoRunningConflict(server);
  await startServer(server);
}

function backUp(id: string, type: 'full' | 'world', label: string | undefined): string {
  const server = findServer(id);
  assertNotBusy(id);
  log('make_backup', server);
  const request = { type, label: label ?? getWallClock(new Date(), getTimeZone()).stamp, announceMessage: '' };
  startJob({ type: 'backup', label: `Back up ${server.name}`, serverId: id }, (progress) => makeBackup(server, request, progress));
  return 'The backup has started. Follow it with list_backups.';
}

async function runCommand(id: string, command: string) {
  const server = findServer(id);
  log('run_command', server);
  const hasReached = await sendCommand(server, command);
  if (server.type === 'bedrock') await Bun.sleep(BEDROCK_ANSWER_MS);
  return { sent: hasReached, newestConsoleLines: getConsoleBuf(id).slice(-LINES_AFTER_COMMAND) };
}

export function addActionTools(mcp: McpServer): void {
  mcp.registerTool('start_server', {
    title: 'Start a server', annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'Starts a server. Modpacks can take several minutes.',
    inputSchema: z.object({ serverId }),
  }, (input) => answer('start_server', () => changeState('start_server', input.serverId, startSafely)));

  mcp.registerTool('stop_server', {
    title: 'Stop a server', annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: false },
    description: 'Saves the world and stops the server. Everyone online is disconnected.',
    inputSchema: z.object({ serverId }),
  }, (input) => answer('stop_server', () => changeState('stop_server', input.serverId, ({ id }) => stopServer(id))));

  mcp.registerTool('restart_server', {
    title: 'Restart a server', annotations: { destructiveHint: true, openWorldHint: false },
    description: 'Stops and starts the server. Everyone online is disconnected.',
    inputSchema: z.object({ serverId }),
  }, (input) => answer('restart_server', () => changeState('restart_server', input.serverId, restartServer)));

  mcp.registerTool('make_backup', {
    title: 'Make a backup', annotations: { destructiveHint: false, openWorldHint: false },
    description: 'Backs up the world, or everything with type "full". Players can keep playing.',
    inputSchema: z.object({ serverId, type: z.enum(['world', 'full']).default('world'), label: z.string().trim().min(1).max(MAX_LABEL_LENGTH).optional() }),
  }, (input) => answer('make_backup', () => backUp(input.serverId, input.type, input.label)));

  mcp.registerTool('run_command', {
    title: 'Run a console command', annotations: { destructiveHint: true, openWorldHint: false },
    description: 'Runs one Minecraft command as the console, with full operator rights, such as "say Hello" or "whitelist add Steve". Leave out the slash. The server must be running.',
    inputSchema: z.object({
      serverId,
      command: z.string().trim().min(1).max(MAX_COMMAND_LENGTH).regex(/^[^-/\r\n][^\r\n]*$/, 'One line, without a slash in front'),
    }),
  }, (input) => answer('run_command', () => runCommand(input.serverId, input.command)));
}
