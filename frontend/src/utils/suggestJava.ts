export function suggestJava(mcVersion: string): string {
  const [major, minor = 0, patch = 0] = mcVersion.split('.').map(Number);
  if (major > 1) return '25'; // Versions are named after the year from 26.1 on.
  if (minor >= 21 || (minor === 20 && patch >= 5)) return '21';
  if (minor >= 17) return '17';
  if (minor >= 12) return '11';
  return '8';
}
