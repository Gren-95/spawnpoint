import yauzl from 'yauzl';

const JAVA_OFFSET = 44; // A class file made for Java 21 says 65.

/** Reads the wanted entries of a zip file. */
function readEntries(zip: Buffer, isWanted: (name: string) => boolean): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(zip, { lazyEntries: true }, (openError, file) => {
      if (openError) return reject(openError);
      const found = new Map<string, Buffer>();
      file.on('error', reject);
      file.on('end', () => resolve(found));
      file.on('entry', (entry: yauzl.Entry) => {
        if (!isWanted(entry.fileName)) return file.readEntry();
        file.openReadStream(entry, (readError, stream) => {
          if (readError) return reject(readError);
          const chunks: Buffer[] = [];
          stream.on('error', reject);
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('end', () => { found.set(entry.fileName, Buffer.concat(chunks)); file.readEntry(); });
        });
      });
      file.readEntry();
    });
  });
}

/** The Java version a plugin was built for, taken from the class it starts with. Null when it does not say which that is. */
export async function readPluginJava(jar: Buffer): Promise<number | null> {
  const descriptions = await readEntries(jar, (name) => name === 'plugin.yml' || name === 'paper-plugin.yml');
  const description = descriptions.get('paper-plugin.yml') ?? descriptions.get('plugin.yml');
  const mainClass = /^main:\s*['"]?([\w.$]+)/m.exec(description?.toString('utf8') ?? '')?.[1];
  if (!mainClass) return null;
  const path = `${mainClass.replaceAll('.', '/')}.class`;
  const content = (await readEntries(jar, (name) => name === path)).get(path);
  return content ? content.readUInt16BE(6) - JAVA_OFFSET : null;
}
