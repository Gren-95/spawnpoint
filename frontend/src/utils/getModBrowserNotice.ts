const MOD_LOADERS = ['forge', 'neoforge', 'fabric', 'quilt'];
const PLUGIN_SERVERS = ['paper', 'spigot', 'purpur', 'bungeecord', 'velocity'];

/** Says why a mod browser has nothing for this type of server. Null when it does. */
export function getModBrowserNotice(source: 'modrinth' | 'curseforge', serverType: string): string | null {
  if (MOD_LOADERS.includes(serverType)) return null;
  if (!PLUGIN_SERVERS.includes(serverType)) return 'This server type has no mod loader, so it cannot run mods. To use them, create a Fabric, Quilt, Forge or NeoForge server.';
  return source === 'modrinth' ? null : 'This server uses plugins, and this tab only has mods. You can find plugins in the Modrinth tab.';
}
