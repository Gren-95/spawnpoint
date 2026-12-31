import { spawn } from 'child_process';
import { createInterface } from 'readline';

/** Reads the list line by line, because a big modpack has more files than fit in the buffer of execFile. */
export async function listArchive(archivePath: string): Promise<string[]> {
  const tar = spawn('tar', ['-tzf', archivePath], { stdio: ['ignore', 'pipe', 'ignore'] });
  const exitCode = new Promise<number | null>((resolve, reject) => {
    tar.on('error', reject);
    tar.on('close', resolve);
  });
  const paths: string[] = [];
  createInterface({ input: tar.stdout }).on('line', (line) => paths.push(line));
  if (await exitCode !== 0) throw new Error('tar could not read the archive');
  return paths;
}
