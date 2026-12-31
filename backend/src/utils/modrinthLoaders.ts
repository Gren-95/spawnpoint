interface ModrinthSource {
  loaders: string[]; // Best match first.
  projectType: 'mod' | 'plugin';
}

export const SERVER_LOADER_MAP: Record<string, ModrinthSource> = {
  fabric:      { loaders: ['fabric'],      projectType: 'mod' },
  quilt:       { loaders: ['quilt', 'fabric'], projectType: 'mod' }, // Runs most Fabric mods.
  forge:       { loaders: ['forge'],       projectType: 'mod' },
  neoforge:    { loaders: ['neoforge'],    projectType: 'mod' },
  paper:       { loaders: ['paper'],       projectType: 'plugin' },
  spigot:      { loaders: ['spigot'],      projectType: 'plugin' },
  purpur:      { loaders: ['purpur', 'paper', 'spigot', 'bukkit'], projectType: 'plugin' }, // Built on Paper.
  bungeecord:  { loaders: ['bungeecord'],  projectType: 'plugin' },
  velocity:    { loaders: ['velocity'],    projectType: 'plugin' },
};

/**
 * Some plugins have a separate file per platform, so the best matching one goes first, and finished releases go before betas.
 * Versions that match equally well keep their order, newest first.
 */
export function sortByLoader<T extends { loaders: string[]; version_type?: string }>(versions: T[], loaders: string[]): T[] {
  const rank = (version: T) => loaders.findIndex((loader) => version.loaders.includes(loader));
  const isUnfinished = ({ version_type }: T) => Number(version_type === 'beta' || version_type === 'alpha');
  return [...versions].sort((a, b) => rank(a) - rank(b) || isUnfinished(a) - isUnfinished(b));
}
