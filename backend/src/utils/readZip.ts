import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import yauzl from 'yauzl';

export interface ZipFileEntry {
  name: string; // Folders end with a slash.
  read: () => Promise<Buffer>;
  writeTo: (dest: string) => Promise<void>;
}

/** Goes through a zip one entry at a time. Stops and throws on the first problem, so nothing is left half-unpacked in silence. */
export function forEachZipEntry(zipPath: string, handle: (entry: ZipFileEntry) => Promise<void> | void): Promise<void> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (openError, zip) => {
      if (openError || !zip) return reject(openError ?? new Error("Couldn't open the zip file"));
      const openStream = (entry: yauzl.Entry) => new Promise<NodeJS.ReadableStream>((done, fail) => {
        zip.openReadStream(entry, (err, stream) => (err || !stream ? fail(err ?? new Error("Couldn't read the zip file")) : done(stream)));
      });

      zip.on('entry', async (entry: yauzl.Entry) => {
        try {
          await handle({
            name: entry.fileName,
            read: async () => {
              const chunks: Buffer[] = [];
              for await (const chunk of await openStream(entry)) chunks.push(chunk as Buffer);
              return Buffer.concat(chunks);
            },
            writeTo: async (dest) => {
              fs.mkdirSync(path.dirname(dest), { recursive: true });
              await pipeline(await openStream(entry), fs.createWriteStream(dest));
            },
          });
          zip.readEntry();
        } catch (err) {
          zip.close();
          reject(err);
        }
      });
      zip.on('end', () => resolve());
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

export async function readZipEntry(zipPath: string, name: string): Promise<Buffer> {
  let content: Buffer | undefined;
  await forEachZipEntry(zipPath, async (entry) => {
    if (entry.name === name) content = await entry.read();
  });
  if (!content) throw new Error(`"${name}" isn't in the zip file`);
  return content;
}
