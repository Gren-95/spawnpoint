import fs from 'fs';
import path from 'path';

const COPY_SUFFIX = '.bedrock-copy';
const copyFile = (from: string, to: string) => fs.promises.copyFile(from, to, fs.constants.COPYFILE_FICLONE);

export const getBedrockCopyDir = (serverDir: string) => serverDir + COPY_SUFFIX;

/** The list of files goes first and the data it points to last, because the server keeps writing while it's copied. */
function rankDatabaseFile(name: string): number {
  if (name === 'CURRENT' || name.startsWith('MANIFEST')) return 0;
  return name.endsWith('.log') ? 1 : 2;
}

async function copyDatabase(from: string, to: string): Promise<void> {
  await fs.promises.mkdir(to, { recursive: true });
  for (const rank of [0, 1, 2]) {
    const names = (await fs.promises.readdir(from)).filter((name) => name !== 'LOCK' && rankDatabaseFile(name) === rank);
    for (const name of names) await copyFile(path.join(from, name), path.join(to, name));
  }
}

/** Copies a server that is still running. Its worlds must be on hold, so that no file is deleted meanwhile. */
export async function copyBedrockServer(serverDir: string): Promise<string> {
  const copyDir = getBedrockCopyDir(serverDir);
  await fs.promises.rm(copyDir, { recursive: true, force: true });
  const worldsDir = path.join(serverDir, 'worlds');
  const databases = fs.existsSync(worldsDir)
    ? fs.readdirSync(worldsDir).map((world) => path.join('worlds', world, 'db')).filter((dir) => fs.existsSync(path.join(serverDir, dir)))
    : [];
  const skipped = new Set(databases.map((dir) => path.join(serverDir, dir)));
  await fs.promises.cp(serverDir, copyDir, { recursive: true, mode: fs.constants.COPYFILE_FICLONE, filter: (from) => !skipped.has(from) });
  for (const dir of databases) await copyDatabase(path.join(serverDir, dir), path.join(copyDir, dir));
  return copyDir;
}
