import type { ServerConfig } from '../types';

/** What the API may tell about a server. */
export function hideSecrets({ rconPassword: _, ...safe }: ServerConfig): Omit<ServerConfig, 'rconPassword'> {
  return safe;
}
