/** Small enough for nginx, which by default refuses requests over 1 MB. */
export const PIECE_BYTES = 900 * 1024;
const FORM_BYTES_PER_FILE = 1024;
const PARALLEL_REQUESTS = 4;
const MAX_TRIES = 3;

type SendRequest = <T>(method: string, path: string, body: Blob) => Promise<T>;

const getFiles = (form: FormData) => [...form.values()].filter((value): value is File => value instanceof File);

export function isTooLargeForOneRequest(form: FormData): boolean {
  const files = getFiles(form);
  return files.reduce((total, { size }) => total + size + FORM_BYTES_PER_FILE, 0) > PIECE_BYTES;
}

async function runInParallel<T>(items: T[], run: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      await run(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));
}

/** Sends the form's files ahead in pieces and returns the form with a list of them instead. */
export async function sendFilesInPieces(form: FormData, send: SendRequest): Promise<FormData> {
  const sendPiece = async <T>(method: string, path: string, piece: Blob, triesLeft = MAX_TRIES): Promise<T> => {
    try {
      return await send<T>(method, path, piece);
    } catch (err) {
      const isConnectionLost = (err as { status?: number }).status === 0;
      if (!isConnectionLost || triesLeft <= 1) throw err;
      return sendPiece<T>(method, path, piece, triesLeft - 1);
    }
  };

  const files = getFiles(form);
  const ids: string[] = [];
  await runInParallel(files, async (file, index) => {
    ids[index] = (await sendPiece<{ id: string }>('POST', '/uploads', file.slice(0, PIECE_BYTES))).id;
  });

  const rest = files.flatMap((file, index) => {
    const pieceCount = Math.ceil(file.size / PIECE_BYTES);
    return Array.from({ length: Math.max(0, pieceCount - 1) }, (_, i) => ({ file, index, offset: (i + 1) * PIECE_BYTES }));
  });
  await runInParallel(rest, async ({ file, index, offset }) => {
    await sendPiece('PUT', `/uploads/${ids[index]}?offset=${offset}`, file.slice(offset, offset + PIECE_BYTES));
  });

  const fields = new FormData();
  for (const [name, value] of form) if (!(value instanceof File)) fields.append(name, value);
  fields.append('uploads', JSON.stringify(files.map(({ name, size }, index) => ({ id: ids[index], name, size }))));
  return fields;
}
