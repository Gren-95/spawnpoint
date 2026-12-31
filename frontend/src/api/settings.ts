import { api } from './client';

export interface ServerDefaults {
  memoryMb: number;
  javaVersion: string;
  jvmFlags: string;
  pauseWhenEmpty: boolean;
}

export interface NewServerDefaults extends ServerDefaults {
  port: number; // The next one no other server uses.
}

export interface DashboardSettings {
  curseforge_api_key_set: boolean;
  curseforge_enabled: boolean;
  time_zone: string;
  server_defaults: ServerDefaults;
}

export const fetchSettings = () => api.get<DashboardSettings>('/settings');
export const fetchNewServerDefaults = () => api.get<NewServerDefaults>('/settings/new-server');
export const saveTimeZone = (value: string) => api.put('/settings/time_zone', { value });
export const saveServerDefaults = (value: ServerDefaults) => api.put('/settings/server_defaults', { value });
