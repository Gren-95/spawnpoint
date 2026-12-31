interface WantedMod { slug: string; fileName?: string; }

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/** "create-stuff-additions1.20.1_v2.jar" becomes "createstuffadditions". */
function getBaseName(fileName: string): string {
  const name = fileName.replace(/\.(jar|zip)$/i, '').replace(/[-_ +]*(?:mc|v)?\d.*$/i, '');
  return normalize(name.replace(/([-_ +](neoforge|forge|fabric|quilt))+$/i, ''));
}

/** For packs added before file names were kept. The slug can have extra words, or the file can be named after its initials. */
function looksLikeSlug(fileName: string, slug: string): boolean {
  const wanted = normalize(slug);
  if (normalize(fileName).includes(wanted)) return true;
  const start = normalize(fileName.replace(/\.(jar|zip)$/i, '').split(/[-_ ]/)[0]);
  if (start.length < 3) return false;
  if (wanted.startsWith(start) || (start.length >= 6 && wanted.includes(start))) return true;
  const words = slug.split(/[-_\s]+/).filter(Boolean);
  return words.length >= 3 && words.map((word) => word[0]).join('').toLowerCase().startsWith(start);
}

export function isModInstalled({ slug, fileName }: WantedMod, installed: string[]): boolean {
  if (!fileName) return installed.some((name) => looksLikeSlug(name, slug));
  const wanted = [getBaseName(fileName), normalize(slug)].filter(Boolean);
  return installed.some((name) => name === fileName || wanted.includes(getBaseName(name)));
}
