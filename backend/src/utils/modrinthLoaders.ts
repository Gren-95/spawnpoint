interface ModrinthSource {
  loaders: string[]; // Best match first.
  projectType: 'mod' | 'plugin';
}

export const SERVER_LOADER_MAP: Record<string, ModrinthSource> = {
  fabric:      { loaders: ['fabric'],      projectType: 'mod' },
  quilt:       { loaders: ['quilt'],       projectType: 'mod' },
  forge:       { loaders: ['forge'],       projectType: 'mod' },
  neoforge:    { loaders: ['neoforge'],    projectType: 'mod' },
  paper:       { loaders: ['paper'],       projectType: 'plugin' },
  spigot:      { loaders: ['spigot'],      projectType: 'plugin' },
  purpur:      { loaders: ['purpur', 'paper', 'spigot', 'bukkit'], projectType: 'plugin' }, // Built on Paper.
  bungeecord:  { loaders: ['bungeecord'],  projectType: 'plugin' },
  velocity:    { loaders: ['velocity'],    projectType: 'plugin' },
};

/** Some plugins have a separate file per platform. Versions that match equally well keep their order, newest first. */
export function sortByLoader<T extends { loaders: string[] }>(versions: T[], loaders: string[]): T[] {
  const rank = (version: T) => loaders.findIndex((loader) => version.loaders.includes(loader));
  return [...versions].sort((a, b) => rank(a) - rank(b));
}
