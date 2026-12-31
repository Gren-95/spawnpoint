import { ChevronLeft } from 'lucide-react';

export const JAVA_VERSIONS = [
  { value: '8',        label: 'Java 8' },
  { value: '11',       label: 'Java 11' },
  { value: '17',       label: 'Java 17' },
  { value: '21',       label: 'Java 21 (recommended)' },
  { value: '21-graal', label: 'Java 21 GraalVM' },
  { value: '25',       label: 'Java 25 (latest)' },
];

export const SERVER_TYPES = ['vanilla', 'paper', 'spigot', 'purpur', 'fabric', 'forge', 'neoforge', 'quilt', 'bungeecord', 'velocity', 'horizon'] as const;

/** Where a modpack starts before its mods have been counted. */
export const MODPACK_MEMORY_MB = 4096;

export const HORIZON_MC_VERSION = '26.4.1';

export const TYPE_LABELS: Record<string, string> = {
  vanilla: 'Vanilla', paper: 'Paper', spigot: 'Spigot', purpur: 'Purpur',
  fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt',
  bungeecord: 'BungeeCord', velocity: 'Velocity', horizon: 'Horizon',
};

export const TYPE_DESCRIPTIONS: Record<typeof SERVER_TYPES[number], string> = {
  vanilla: 'The official Minecraft server from Mojang, with nothing added.',
  paper: 'Runs plugins and is faster than Vanilla. The best pick for most servers that do not need a modpack.',
  spigot: 'Runs plugins. Older and slower than Paper, which runs most of the same plugins.',
  purpur: 'Paper with many extra gameplay settings. Runs Paper plugins.',
  fabric: 'Runs Fabric mods. Lightweight, with many performance mods.',
  forge: 'Runs Forge mods. The usual choice for big modpacks on 1.20.1 and older.',
  neoforge: 'Runs NeoForge mods. The newer successor to Forge, for modpacks on 1.21 and up.',
  quilt: 'Runs Quilt mods and most Fabric mods. Pick it if a modpack asks for it.',
  bungeecord: 'A proxy that links several servers into one network. Has no world of its own.',
  velocity: 'A newer, faster proxy than BungeeCord. Links several servers and has no world of its own.',
  horizon: 'Vanilla gameplay rewritten in Rust. Uses far less memory, but only runs 26.4.1 and cannot be modded.',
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
