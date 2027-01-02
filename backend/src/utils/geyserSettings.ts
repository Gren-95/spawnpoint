import { ApiError } from '../errors';

interface GeyserConfig {
  bedrock?: { port?: number; signaling?: { 'advertise-addresses'?: string[] } };
  java?: { 'auth-type'?: string };
}

export interface GeyserSettings {
  port?: number;
  address?: string;
  usesFloodgate: boolean;
}

export function readGeyserSettings(text: string): GeyserSettings {
  const { bedrock, java } = (Bun.YAML.parse(text) ?? {}) as GeyserConfig;
  return { port: bedrock?.port, address: bedrock?.signaling?.['advertise-addresses']?.[0], usesFloodgate: java?.['auth-type'] === 'floodgate' };
}

/** Changes only what Spawnpoint decides. Geyser adds everything that is missing, and its comments, when it starts. */
export function changeGeyserSettings(text: string, { port, address }: { port?: number; address?: string }): string {
  let config: GeyserConfig;
  try {
    config = (Bun.YAML.parse(text) ?? {}) as GeyserConfig;
  } catch {
    throw new ApiError("Geyser's config.yml has a mistake in it. Correct or delete it in the Files tab.", 409);
  }
  config.bedrock = { ...config.bedrock };
  if (port) config.bedrock.port = port;
  if (address) config.bedrock.signaling = { ...config.bedrock.signaling, 'advertise-addresses': [address] };
  config.java = { ...config.java, 'auth-type': 'floodgate' };
  return `${Bun.YAML.stringify(config, null, 2)}\n`;
}
