const TAB_NAMES: Record<string, string> = {
  console: 'Console', players: 'Players', files: 'Files', properties: 'Properties', mods: 'Mods/Plugins', backups: 'Backups', settings: 'Settings',
};

interface NamedServer {
  id: string;
  name: string;
}

function getPageName(pathname: string, servers: NamedServer[]): string {
  const [section, id, tab] = pathname.split('/').filter(Boolean);
  if (section === 'settings') return 'Settings';
  if (section !== 'servers') return 'Dashboard';
  if (['new', 'import', 'import-backup'].includes(id)) return 'Add Server';
  const name = servers.find((server) => server.id === id)?.name ?? 'Server';
  return `${name}: ${TAB_NAMES[tab] ?? 'Status'}`;
}

export function getPageTitle(pathname: string, servers: NamedServer[], liveCount: number): string {
  const title = `${getPageName(pathname, servers)} | Spawnpoint`;
  return liveCount > 0 ? `(${liveCount} live) ${title}` : title;
}
