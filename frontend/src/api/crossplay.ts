import { api } from './client';

export interface Crossplay {
  isOn: boolean;
  port?: number;
  address?: string; // Known from the first start on.
  problem?: string; // Why Bedrock players can't join.
}

export interface CrossplaySupport {
  reason?: string; // Why it can't be turned on.
  needsViaVersion: boolean;
}

const getPath = (serverId: string) => `/servers/${serverId}/crossplay`;

export const getCrossplay = (serverId: string) => api.get<Crossplay>(getPath(serverId));
export const getCrossplaySupport = (serverId: string) => api.get<CrossplaySupport>(`${getPath(serverId)}/support`);
export const switchCrossplay = (serverId: string, isOn: boolean) => (isOn ? api.post<Crossplay>(getPath(serverId)) : api.delete<Crossplay>(getPath(serverId)));
