export type ModPurpose = 'moderation' | 'permissions' | 'protection' | 'commands' | 'performance' | 'chat' | 'worlds';

export interface ServerModPick {
  projectId: string; // Modrinth's own ID. A name in an address could be taken over by someone else.
  purpose: ModPurpose;
  summary: string;
  onlyOn?: string[]; // Server types it was seen to work on, when it does not work on all that Modrinth lists.
  alsoNeeds?: Record<string, string>; // Per server type, a project it needs without telling Modrinth so.
}

/**
 * Mods and plugins that work without players installing anything.
 * Try a mod on a real server before adding it. Some that look fine on Modrinth do not load.
 * Left out: mods that need a second open port, such as web maps and voice chat, because servers only open their game port.
 */
export const SERVER_MOD_PICKS: ServerModPick[] = [
  // EssentialsX, Better Ban, BanHammer, Grim Anticheat, AntiXray, Vanish, NeoEssentials
  { projectId: 'hXiIvTyT', purpose: 'moderation', summary: 'Ban, mute, kick and jail players. Also adds homes, warps and kits.' },
  { projectId: '6uy2R9cW', purpose: 'moderation', summary: 'Ban and mute players, for good or for a set time.' },
  { projectId: 'Wpqg0ciI', purpose: 'moderation', summary: 'Ban, mute and kick players, for good or for a set time.' },
  { projectId: 'LJNGWSvH', purpose: 'moderation', summary: 'Catches players who cheat in how they move or reach.', onlyOn: ['paper', 'purpur', 'spigot'] },
  { projectId: 'sml2FMaA', purpose: 'moderation', summary: 'Stops X-ray cheaters from seeing ores through the ground.' },
  { projectId: 'UL4bJFDY', purpose: 'moderation', summary: 'Lets staff watch players without being seen.' },
  { projectId: 'yiaK4SZh', purpose: 'moderation', summary: 'Ban, mute, kick and jail players. Also adds homes, warps and kits.' },
  // LuckPerms
  { projectId: 'Vebnzrzj', purpose: 'permissions', summary: 'Give players ranks and decide which commands each rank may use.' },
  // WorldGuard, GriefPrevention, CoreProtect, Ledger, YAWP, Flan, Open Parties and Claims, Get Off My Lawn
  { projectId: 'DKY9btbd', purpose: 'protection', summary: 'Protect areas such as spawn from building, fighting and griefing.' },
  { projectId: 'O4o4mKaq', purpose: 'protection', summary: 'Players claim land that others cannot build on or break.' },
  { projectId: 'Lu3KuzdV', purpose: 'protection', summary: 'Records who changed which block, and undoes griefing.' },
  { projectId: 'LVN9ygNV', purpose: 'protection', summary: 'Records who changed which block, and undoes griefing.' },
  { projectId: 'py6EMmAJ', purpose: 'protection', summary: 'Protect areas such as spawn from players, monsters and explosions.', alsoNeeds: { neoforge: 'ohNO6lps' } },
  { projectId: 'Si383TIH', purpose: 'protection', summary: 'Players claim land and choose who may use it.' },
  { projectId: 'gF3BGWvG', purpose: 'protection', summary: 'Players claim chunks and form parties that share them.' },
  { projectId: 'j5niDupl', purpose: 'protection', summary: 'Players place an anchor block to claim the land around it.' },
  // EssentialsX, Essential Commands, NeoEssentials, Paradigm Essentials
  { projectId: 'hXiIvTyT', purpose: 'commands', summary: 'Homes, warps, teleport requests, kits, muting and much more.' },
  { projectId: '6VdDUivB', purpose: 'commands', summary: 'Homes, warps, a spawn command and teleport requests.' },
  { projectId: 'yiaK4SZh', purpose: 'commands', summary: 'Homes, warps, kits and more than 100 other commands.' },
  { projectId: 's4i32SJd', purpose: 'commands', summary: 'Admin tools in one mod. Turn on only the parts you want.', onlyOn: ['forge'] },
  // Chunky, ServerCore, Lithium, FerriteCore, Krypton, Clumps, spark
  { projectId: 'fALzjamp', purpose: 'performance', summary: 'Creates the world in advance, so exploring causes less lag.' },
  { projectId: '4WWQxlQP', purpose: 'performance', summary: 'Makes the server faster, with extra settings for busy servers.' },
  { projectId: 'gvQqBUqZ', purpose: 'performance', summary: 'Makes game logic faster without changing how the game plays.' },
  { projectId: 'uXXizFIs', purpose: 'performance', summary: 'Lowers memory use.' },
  { projectId: 'fQEb0iXm', purpose: 'performance', summary: 'Makes the connection to players more efficient.' },
  { projectId: 'Wnxd13zP', purpose: 'performance', summary: 'Joins experience orbs together to reduce lag.' },
  { projectId: 'l6YH9Als', purpose: 'performance', summary: 'Shows what is causing lag.' },
  // DiscordSRV, Discord Integration, Styled Chat
  { projectId: 'UmLGoGij', purpose: 'chat', summary: 'Links the game chat with a Discord channel. Needs your own Discord bot.' },
  { projectId: 'rbJ7eS5V', purpose: 'chat', summary: 'Links the game chat with a Discord channel. Needs your own Discord bot.' },
  { projectId: 'doqSKB0e', purpose: 'chat', summary: 'Change how chat, join and death messages look.' },
  // WorldEdit, Multiverse
  { projectId: '1u6JkXh5', purpose: 'worlds', summary: 'Change large areas at once, and copy and paste builds.' },
  { projectId: '3wmN97b8', purpose: 'worlds', summary: 'Run several worlds on one server.' },
];
