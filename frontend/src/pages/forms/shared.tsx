import { ChevronLeft } from 'lucide-react';

export const JAVA_VERSIONS = [
  { value: '8',        label: 'Java 8' },
  { value: '11',       label: 'Java 11' },
  { value: '17',       label: 'Java 17' },
  { value: '21',       label: 'Java 21 (recommended)' },
  { value: '21-graal', label: 'Java 21 GraalVM' },
  { value: '25',       label: 'Java 25 (latest)' },
];

export const SERVER_TYPES = ['vanilla', 'paper', 'spigot', 'purpur', 'fabric', 'forge', 'neoforge', 'quilt', 'bungeecord', 'velocity', 'horizon', 'bedrock'] as const;

/** The others have no Java version, no JVM flags and no mods Spawnpoint can install. */
export const usesJava = (type: string) => type !== 'horizon' && type !== 'bedrock';

/** Where a modpack starts before its mods have been counted. */
export const MODPACK_MEMORY_MB = 4096;

export const HORIZON_MC_VERSION = '26.4.1';
export const BEDROCK_LATEST = 'latest';

export const TYPE_LABELS: Record<string, string> = {
  vanilla: 'Vanilla', paper: 'Paper', spigot: 'Spigot', purpur: 'Purpur',
  fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt',
  bungeecord: 'BungeeCord', velocity: 'Velocity', horizon: 'Horizon', bedrock: 'Bedrock',
};

export const TYPE_DESCRIPTIONS: Record<typeof SERVER_TYPES[number], string> = {
  vanilla: 'The official server, with nothing added.',
  paper: 'Runs plugins and is fast. Best for most servers without a modpack.',
  spigot: 'Runs plugins. Slower than Paper.',
  purpur: 'Paper with extra gameplay settings.',
  fabric: 'Runs Fabric mods.',
  forge: 'Runs Forge mods. For modpacks on 1.20.1 and older.',
  neoforge: 'Runs NeoForge mods. For modpacks on 1.21 and up.',
  quilt: 'Runs Quilt and most Fabric mods.',
  bungeecord: 'A proxy that links several servers. Has no world.',
  velocity: 'A faster proxy than BungeeCord. Has no world.',
  horizon: 'Vanilla in Rust. Uses far less memory. Only 26.4.1, no mods.',
  bedrock: "For phones, consoles and Minecraft for Windows. Java players can't join.",
};

export const POPULAR_VERSIONS = ['1.21.4', '1.21.3', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.16.5', '1.12.2', '1.8.9'];

export function fmtDownloads(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 text-sm text-mc-muted hover:text-gray-200 mb-2 md:mb-6 max-md:min-h-[44px] transition-colors">
      <ChevronLeft size={16} /> Back
    </button>
  );
}
