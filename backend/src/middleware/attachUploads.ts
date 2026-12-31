import type { RequestHandler } from 'express';
import { readUploads } from '../services/pieceUploads';

/** Goes after multer. Lets a form name files that were sent in pieces instead of carrying them itself. */
export const attachUploads: RequestHandler = (req, _res, next) => {
  try {
    if (req.body.uploads) {
      const files = readUploads(req.body.uploads);
      req.file = files[0];
      req.files = files;
    }
    next();
  } catch (err) { next(err); }
};
