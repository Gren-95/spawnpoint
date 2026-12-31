import { spawn } from 'child_process';
import { once } from 'events';
import fs from 'fs';
import { createInterface } from 'readline';
import { pipeline } from 'stream/promises';

interface TarOptions {
  onLine?: (line: string) => void; // Line by line, because a big modpack has more files than fit in the buffer of execFile.
  onPercent?: (percent: number) => void;
}

/** Feeds the archive to tar itself, which shows how far it is. */
export async function runTar(args: string[], archivePath: string, { onLine, onPercent }: TarOptions): Promise<void> {
  const { size } = await fs.promises.stat(archivePath);
  const tar = spawn('tar', [...args, '-f', '-'], { stdio: ['pipe', 'pipe', 'ignore'] });
  const exited = once(tar, 'close');
  const lines = createInterface({ input: tar.stdout });
  const linesRead = once(lines, 'close');
  lines.on('line', (line) => onLine?.(line));

  let bytesRead = 0;
  const source = fs.createReadStream(archivePath);
  source.on('data', (chunk) => {
    bytesRead += chunk.length;
    onPercent?.((bytesRead / size) * 100);
  });
  // Tar stops reading when an archive is damaged. The exit code tells.
  await pipeline(source, tar.stdin).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== 'EPIPE' && err.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw err;
  });
  const [[exitCode]] = await Promise.all([exited, linesRead]);
  if (exitCode !== 0) throw new Error(`tar failed with code ${exitCode}`);
}
