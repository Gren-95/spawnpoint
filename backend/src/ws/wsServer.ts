import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import { CORS_ORIGINS } from '../config';
import { isForeignRequest } from '../utils/isForeignRequest';
import { WsInbound, WsOutbound } from '../types';
import { getConsoleBuf, sendCommand } from '../services/DockerManager';
import { getServer } from '../models/Server';
import { isSignedIn } from '../middleware/auth';

const HEARTBEAT_MS = 15_000;

const consoleSubs = new Map<string, Set<WebSocket>>();
const metricsSubs = new Map<string, Set<WebSocket>>();
const allClients = new Map<WebSocket, http.IncomingMessage>(); // With the request that opened it, which has the session.

function sub(map: Map<string, Set<WebSocket>>, serverId: string, ws: WebSocket): void {
  if (!map.has(serverId)) map.set(serverId, new Set());
  map.get(serverId)!.add(ws);
}

function unsub(map: Map<string, Set<WebSocket>>, serverId: string, ws: WebSocket): void {
  map.get(serverId)?.delete(ws);
}

function unsubAll(ws: WebSocket): void {
  for (const set of consoleSubs.values()) set.delete(ws);
  for (const set of metricsSubs.values()) set.delete(ws);
}

function send(ws: WebSocket, msg: WsOutbound): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

export function broadcastAll(msg: WsOutbound): void {
  for (const ws of allClients.keys()) send(ws, msg);
}

export function closeSignedOutSockets(): void {
  for (const [ws, req] of allClients) {
    if (!isSignedIn(req)) ws.close();
  }
}

/** Every page shows the status, so it goes to all of them. The rest is only for who asked. */
export function broadcastToServer(serverId: string, msg: WsOutbound): void {
  if (msg.type === 'status_change') return broadcastAll(msg);
  const subscribers = (msg.type === 'console_line' ? consoleSubs : metricsSubs).get(serverId);
  subscribers?.forEach((ws) => send(ws, msg));
}

export function createWsServer(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });
  // Lets the page notice a dead connection, for example after the computer slept.
  setInterval(() => {
    closeSignedOutSockets(); // Sessions also run out.
    broadcastAll({ type: 'heartbeat' });
  }, HEARTBEAT_MS);

  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws') { socket.destroy(); return; }

    if (isForeignRequest(req.headers, CORS_ORIGINS)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    if (!isSignedIn(req)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws, req) => {
    allClients.set(ws, req);

    ws.on('message', async (raw) => {
      let msg: WsInbound;
      try { msg = JSON.parse(raw.toString()); } catch { return; }

      switch (msg?.type) {
        case 'subscribe_console': {
          sub(consoleSubs, msg.serverId, ws);
          send(ws, { type: 'console_history', serverId: msg.serverId, lines: getConsoleBuf(msg.serverId) });
          break;
        }
        case 'unsubscribe_console':
          unsub(consoleSubs, msg.serverId, ws);
          break;
        case 'subscribe_metrics':
          sub(metricsSubs, msg.serverId, ws);
          break;
        case 'unsubscribe_metrics':
          unsub(metricsSubs, msg.serverId, ws);
          break;
        case 'console_command': {
          const config = getServer(msg.serverId);
          if (!config) {
            send(ws, { type: 'error', code: 'NOT_FOUND', message: 'Server not found' });
            break;
          }
          try {
            await sendCommand(config, msg.command);
          } catch (err) {
            send(ws, { type: 'error', code: 'COMMAND_FAILED', message: (err as Error).message });
          }
          break;
        }
      }
    });

    ws.on('close', () => { allClients.delete(ws); unsubAll(ws); });
    ws.on('error', () => { allClients.delete(ws); unsubAll(ws); });
  });

  return wss;
}
