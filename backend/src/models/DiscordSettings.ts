import { deleteSetting, getSetting, setSetting } from './Setting';

export interface DiscordEvents {
  crash: boolean;
  backupFailed: boolean;
  install: boolean;
}

const WEBHOOK_KEY = 'discord_webhook';
const EVENTS_KEY = 'discord_events';
const ALL_EVENTS: DiscordEvents = { crash: true, backupFailed: true, install: true };

export const getDiscordWebhook = (): string | null => getSetting(WEBHOOK_KEY);
export const setDiscordWebhook = (webhook: string): void => setSetting(WEBHOOK_KEY, webhook);
export const removeDiscordWebhook = (): void => deleteSetting(WEBHOOK_KEY);

export function getDiscordEvents(): DiscordEvents {
  const saved = getSetting(EVENTS_KEY);
  return saved ? JSON.parse(saved) : ALL_EVENTS;
}

export function setDiscordEvents({ crash, backupFailed, install }: DiscordEvents): void {
  setSetting(EVENTS_KEY, JSON.stringify({ crash, backupFailed, install }));
}

export function isDiscordEvents(value: unknown): value is DiscordEvents {
  if (typeof value !== 'object' || value === null) return false;
  return Object.keys(ALL_EVENTS).every((event) => typeof (value as Record<string, unknown>)[event] === 'boolean');
}
