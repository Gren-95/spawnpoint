import fs from 'fs';
import os from 'os';
import path from 'path';
import { nanoid } from 'nanoid';
import { ApiError } from '../errors';

/** Files that arrive in pieces, because proxies often limit how large one request may be. */
const PIECES_DIR = path.join(os.tmpdir(), 'mc-piece-uploads');
const ID_LENGTH = 24;
const VALID_ID = new RegExp(`^[\\w-]{${ID_LENGTH}}$`);
const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

function findUpload(id: unknown): string {
  const filePath = typeof id === 'string' && VALID_ID.test(id) ? path.join(PIECES_DIR, id) : undefined;
  if (!filePath || !fs.existsSync(filePath)) throw new ApiError('Upload not found. Try again.', 404);
  return filePath;
}

export function removeAbandonedUploads(now = Date.now()): void {
  for (const name of fs.readdirSync(PIECES_DIR)) {
    const filePath = path.join(PIECES_DIR, name);
    const stat = fs.statSync(filePath, { throwIfNoEntry: false });
    if (stat && now - stat.mtimeMs > ABANDONED_AFTER_MS) fs.rmSync(filePath, { force: true });
  }
}

export async function createUpload(firstPiece: Buffer): Promise<string> {
  fs.mkdirSync(PIECES_DIR, { recursive: true });
  removeAbandonedUploads();
  const id = nanoid(ID_LENGTH);
  await fs.promises.writeFile(path.join(PIECES_DIR, id), firstPiece, { flag: 'wx' });
  return id;
}

export async function writePiece(id: string, offset: number, piece: Buffer): Promise<void> {
  if (!Number.isSafeInteger(offset) || offset < 0) throw new ApiError('Invalid offset', 400);
  const file = await fs.promises.open(findUpload(id), 'r+');
  try {
    await file.write(piece, 0, piece.length, offset);
  } finally {
    await file.close();
  }
}

/** Turns the form's list of finished uploads into the same file objects multer makes. */
export function readUploads(list: string): Express.Multer.File[] {
  const uploads = JSON.parse(list) as { id: string; name: string; size: number }[];
  return uploads.map(({ id, name, size }) => {
    const filePath = findUpload(id);
    if (fs.statSync(filePath).size !== size) throw new ApiError(`"${name}" didn't arrive in full. Try again.`, 400);
    return { path: filePath, originalname: path.basename(name), size } as Express.Multer.File;
  });
}
