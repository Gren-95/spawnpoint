import type { ExtraPort } from '../types';

export type ModPurpose = 'moderation' | 'permissions' | 'protection' | 'commands' | 'performance' | 'chat' | 'worlds';

export interface ServerModPick {
  projectId: string; // Modrinth's own ID. A name in an address could be taken over by someone else.
  purpose: ModPurpose;
  summary: string;
  onlyOn?: string[]; // Server types it was seen to work on, when it does not work on all that Modrinth lists.
  port?: ExtraPort; // The port it listens on until its owner changes that.
  note?: string; // What the owner has to know once it is installed.
  alsoNeeds?: Record<string, string>; // Per server type, a project it needs without telling Modrinth so.
}

/**
 * Mods and plugins that let players join without installing anything.
 * Try a mod on a real server before adding it. Some that look fine on Modrinth do not load.
 */
export const SERVER_MOD_PICKS: ServerModPick[] = [
  // EssentialsX, Better Ban, BanHammer, Grim Anticheat, AntiXray, Vanish, NeoEssentials
  { projectId: 'hXiIvTyT', purpose: 'moderation', summary: 'Ban, mute, kick and jail players. Also homes and warps.' },
  { projectId: '6uy2R9cW', purpose: 'moderation', summary: 'Ban and mute players.' },
  { projectId: 'Wpqg0ciI', purpose: 'moderation', summary: 'Ban, mute and kick players.' },
  { projectId: 'LJNGWSvH', purpose: 'moderation', summary: 'Catches movement and reach cheats.', onlyOn: ['paper', 'purpur', 'spigot'] },
  { projectId: 'sml2FMaA', purpose: 'moderation', summary: 'Hides ores from X-ray cheats.' },
  { projectId: 'UL4bJFDY', purpose: 'moderation', summary: 'Makes staff invisible.' },
  { projectId: 'yiaK4SZh', purpose: 'moderation', summary: 'Ban, mute, kick and jail players. Also homes and warps.' },
  // LuckPerms
  { projectId: 'Vebnzrzj', purpose: 'permissions', summary: 'Ranks, and what each may do.' },
  // WorldGuard, GriefPrevention, CoreProtect, Ledger, YAWP, Flan, Open Parties and Claims, Get Off My Lawn
  { projectId: 'DKY9btbd', purpose: 'protection', summary: 'Protect areas such as spawn.' },
  { projectId: 'O4o4mKaq', purpose: 'protection', summary: 'Players protect their own land.' },
  { projectId: 'Lu3KuzdV', purpose: 'protection', summary: 'See who changed blocks, and undo it.' },
  { projectId: 'LVN9ygNV', purpose: 'protection', summary: 'See who changed blocks, and undo it.' },
  { projectId: 'py6EMmAJ', purpose: 'protection', summary: 'Protect areas such as spawn.', alsoNeeds: { neoforge: 'ohNO6lps' } },
  { projectId: 'Si383TIH', purpose: 'protection', summary: 'Players protect their own land.' },
  { projectId: 'gF3BGWvG', purpose: 'protection', summary: 'Players claim chunks, alone or as a party.' },
  { projectId: 'j5niDupl', purpose: 'protection', summary: 'Players claim land with a special block.' },
  // EssentialsX, Essential Commands, NeoEssentials, Paradigm Essentials
  { projectId: 'hXiIvTyT', purpose: 'commands', summary: 'Homes, warps, teleport requests and kits.' },
  { projectId: '6VdDUivB', purpose: 'commands', summary: 'Homes, warps and teleport requests.' },
  { projectId: 'yiaK4SZh', purpose: 'commands', summary: 'Homes, warps, kits and much more.' },
  { projectId: 's4i32SJd', purpose: 'commands', summary: 'Many admin tools in one mod.', onlyOn: ['forge'] },
  // Chunky, ServerCore, Lithium, FerriteCore, Krypton, Clumps, spark
  { projectId: 'fALzjamp', purpose: 'performance', summary: 'Creates the world in advance, for less lag.' },
  { projectId: '4WWQxlQP', purpose: 'performance', summary: 'Less lag on busy servers.' },
  { projectId: 'gvQqBUqZ', purpose: 'performance', summary: 'Faster game logic, same gameplay.' },
  { projectId: 'uXXizFIs', purpose: 'performance', summary: 'Uses less memory.' },
  { projectId: 'fQEb0iXm', purpose: 'performance', summary: 'Faster networking.' },
  { projectId: 'Wnxd13zP', purpose: 'performance', summary: 'Merges XP orbs, for less lag.' },
  { projectId: 'l6YH9Als', purpose: 'performance', summary: 'Shows what is causing lag.' },
  // DiscordSRV, Discord Integration, Styled Chat
  { projectId: 'UmLGoGij', purpose: 'chat', summary: 'Links chat with Discord. Needs your own bot.' },
  { projectId: 'rbJ7eS5V', purpose: 'chat', summary: 'Links chat with Discord. Needs your own bot.' },
  { projectId: 'doqSKB0e', purpose: 'chat', summary: 'Restyle chat messages.' },
  // Simple Voice Chat
  {
    projectId: '9eGKb6K1', purpose: 'chat', summary: 'Talk to players nearby. They need the mod too.',
    port: { port: 24454, protocol: 'udp' },
  },
  // BlueMap, WorldEdit, Multiverse
  {
    projectId: 'swbUV1cr', purpose: 'worlds', summary: 'A 3D map in the browser.',
    port: { port: 8100, protocol: 'tcp' },
    note: 'Then set accept-download to true in BlueMap\'s core.conf and restart again. The map is offline while the server is paused.',
  },
  { projectId: '1u6JkXh5', purpose: 'worlds', summary: 'Edit large areas, copy and paste builds.' },
  { projectId: '3wmN97b8', purpose: 'worlds', summary: 'Run several worlds on one server.' },
];
