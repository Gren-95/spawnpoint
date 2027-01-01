import { useEffect, useRef, useSyncExternalStore } from 'react';
import { api } from '../api/client';
import { useServersStore } from '../stores/serversStore';
import { useJobStore } from '../stores/jobStore';

type MsgHandler = (msg: Record<string, unknown>) => void;

const RECONNECT_MS = 3000;
const CHECK_MS = 5000;
const SILENCE_LIMIT_MS = 40_000; // The backend sends a heartbeat every 15 seconds.

let ws: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let lastHeardAt = 0;
let isLost = false;
const handlers = new Set<MsgHandler>();
const connectCallbacks = new Set<() => void>();
const lostListeners = new Set<() => void>();

function getWsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

function setIsLost(value: boolean): void {
  isLost = value;
  lostListeners.forEach((listener) => listener());
}

function connect(): void {
  if (ws) return;
  clearTimeout(reconnectTimer);
  const socket = new WebSocket(getWsUrl());
  ws = socket;
  lastHeardAt = Date.now();
  let hasOpened = false;

  socket.onopen = () => {
    hasOpened = true;
    setIsLost(false);
    connectCallbacks.forEach((cb) => cb());
  };

  socket.onmessage = (e) => {
    lastHeardAt = Date.now();
    try {
      const msg = JSON.parse(e.data);
      handlers.forEach((h) => h(msg));
    } catch { /* ignore */ }
  };

  socket.onclose = () => {
    // A refused socket does not say why. This request goes to the login page if the session has ended.
    if (!hasOpened) api.get('/servers').catch(() => undefined);
    drop();
  };
}

/** Does not wait for the close to be confirmed, because over a dead connection that can take minutes. */
function drop(): void {
  if (!ws) return;
  ws.onopen = ws.onmessage = ws.onclose = null;
  ws.close();
  ws = null;
  setIsLost(true);
  reconnectTimer = setTimeout(connect, RECONNECT_MS);
}

function dropIfSilent(): void {
  if (ws && Date.now() - lastHeardAt > SILENCE_LIMIT_MS) drop();
}

function reconnectNow(): void {
  dropIfSilent();
  connect();
}

export function useIsConnectionLost(): boolean {
  return useSyncExternalStore((listener) => {
    lostListeners.add(listener);
    return () => { lostListeners.delete(listener); };
  }, () => isLost);
}

export function onWsConnect(cb: () => void): () => void {
  connectCallbacks.add(cb);
  return () => { connectCallbacks.delete(cb); };
}

export function sendWs(msg: unknown): void {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

// Global store subscription handler
let storeHandlerRegistered = false;
function registerStoreHandler(): void {
  if (storeHandlerRegistered) return;
  storeHandlerRegistered = true;

  handlers.add((msg) => {
    const { updateStatus, updateMetrics, updateCrashDiagnosis, updateRuntime } = useServersStore.getState();
    if (msg.type === 'status_change') {
      updateStatus(msg.serverId as string, msg.status as never);
      updateRuntime(msg.serverId as string, {
        startedAt: msg.startedAt as number | undefined,
        stoppedAt: msg.stoppedAt as number | undefined,
      });
    } else if (msg.type === 'metrics_tick') {
      updateMetrics(msg.serverId as string, msg.metrics as never);
    } else if (msg.type === 'crash_diagnosis') {
      updateCrashDiagnosis(msg.serverId as string, msg.issues as never);
    } else if (msg.type === 'backup_status') {
      updateRuntime(msg.serverId as string, { backingUp: msg.backingUp as boolean });
    } else if (msg.type === 'job_update') {
      useJobStore.getState().upsertJob(msg.job as never);
    }
  });
}

let isStarted = false;
export function initWs(): void {
  registerStoreHandler();
  connect();
  if (isStarted) return;
  isStarted = true;
  setInterval(dropIfSilent, CHECK_MS);
  window.addEventListener('online', reconnectNow);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reconnectNow(); });
}

/** Keeps the stats of a server up to date while a page shows them. */
export function useMetrics(serverId: string): void {
  useEffect(() => {
    const subscribe = () => sendWs({ type: 'subscribe_metrics', serverId });
    const stopResubscribing = onWsConnect(subscribe);
    subscribe();
    return () => {
      stopResubscribing();
      sendWs({ type: 'unsubscribe_metrics', serverId });
    };
  }, [serverId]);
}

interface ConsoleHandlers {
  onLine: (line: string, ts: number) => void;
  onHistory: (lines: string[]) => void; // After every connect, also the first one.
  onStart: () => void; // The server started again, with an empty console.
}

export function useConsole(serverId: string, consoleHandlers: ConsoleHandlers): void {
  const latest = useRef(consoleHandlers);
  latest.current = consoleHandlers;

  useEffect(() => {
    const handler: MsgHandler = (msg) => {
      if (msg.serverId !== serverId) return;
      if (msg.type === 'console_line') latest.current.onLine(msg.line as string, msg.timestamp as number);
      if (msg.type === 'console_history') latest.current.onHistory(msg.lines as string[]);
      if (msg.type === 'status_change' && msg.status === 'starting') latest.current.onStart();
    };
    const subscribe = () => {
      sendWs({ type: 'subscribe_console', serverId });
      sendWs({ type: 'subscribe_metrics', serverId });
    };

    handlers.add(handler);
    const stopResubscribing = onWsConnect(subscribe); // The backend forgets subscriptions when a connection drops.
    subscribe();

    return () => {
      handlers.delete(handler);
      stopResubscribing();
      sendWs({ type: 'unsubscribe_console', serverId });
      sendWs({ type: 'unsubscribe_metrics', serverId });
    };
  }, [serverId]);
}
