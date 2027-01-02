import fs from 'fs';
import path from 'path';

/** Java writes this file itself and replaces it when the image changes. Another Java version can't read it. */
export const getSetupCacheFile = (javaVersion: string) => `.setup-cache-java${javaVersion}.jsa`;

export const isSetupCacheFile = (name: string) => /^\.setup-cache-java\d+\.jsa$/.test(name);

export function removeSetupCache(serverDir: string): void {
  fs.readdirSync(serverDir).filter(isSetupCacheFile).forEach((name) => fs.rmSync(path.join(serverDir, name)));
}
