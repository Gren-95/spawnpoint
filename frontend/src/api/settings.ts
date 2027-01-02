import { api } from './client';

export interface ServerDefaults {
  memoryMb: number;
  javaVersion: string;
  jvmFlags: string;
  pauseWhenEmpty: boolean;
  restartOnCrash: boolean;
  backupEnabled: boolean;
  backupIntervalHours: number;
  backupRetainCount: number;
}

export interface NewServerDefaults extends ServerDefaults {
  port: number; // The next one no other server uses.
  bedrockPort: number;
}

export interface BackupRules {
  quietHours: { from: number; to: number } | null;
  maxTotalGb: number | null;
}

export interface DiscordEvents {
  crash: boolean;
  backupFailed: boolean;
  install: boolean;
  diskSpace: boolean;
}

export interface DashboardSettings {
  curseforge_api_key_set: boolean;
  curseforge_enabled: boolean;
  time_zone: string;
  bedrock_address: string | null; // Null finds it by itself.
  faster_start: boolean;
  server_defaults: ServerDefaults;
  backup_rules: BackupRules;
  backup_total_bytes: number;
  discord_webhook_set: boolean;
  discord_events: DiscordEvents;
  mcp_key_set: boolean;
}

export const fetchSettings = () => api.get<DashboardSettings>('/settings');
export const fetchNewServerDefaults = () => api.get<NewServerDefaults>('/settings/new-server');
export const saveTimeZone = (value: string) => api.put('/settings/time_zone', { value });
export const saveBedrockAddress = (value: string) => api.put('/settings/bedrock_address', { value });
export const saveFasterStart = (value: boolean) => api.put('/settings/faster_start', { value });
export const saveServerDefaults = (value: ServerDefaults) => api.put('/settings/server_defaults', { value });
export const saveBackupRules = (value: BackupRules) => api.put('/settings/backup_rules', { value });
export const saveDiscordWebhook = (value: string) => api.put('/settings/discord_webhook', { value });
export const removeDiscordWebhook = () => api.delete('/settings/discord_webhook');
export const testDiscordWebhook = () => api.post('/settings/discord_webhook/test');
export const saveDiscordEvents = (value: DiscordEvents) => api.put('/settings/discord_events', { value });
export const createMcpKey = () => api.post<{ key: string }>('/settings/mcp_key');
export const removeMcpKey = () => api.delete('/settings/mcp_key');
