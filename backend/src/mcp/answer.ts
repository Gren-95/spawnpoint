import type { CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { ApiError } from '../errors';
import { getServer } from '../models/Server';
import type { ServerConfig } from '../types';
import { describeError } from '../utils/describeError';

export const serverId = z.string().max(64).describe('Server ID from list_servers');

export function findServer(id: string): ServerConfig {
  const server = getServer(id);
  if (!server) throw new ApiError('Server not found. Call list_servers for the IDs.', 404);
  return server;
}

/** Runs a tool and turns its result or its error into an answer the assistant can read. */
export async function answer(tool: string, action: () => unknown): Promise<CallToolResult> {
  try {
    const result = await action();
    return { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result) }] };
  } catch (err) {
    return { content: [{ type: 'text', text: describeError(err, `MCP ${tool}`).message }], isError: true };
  }
}
