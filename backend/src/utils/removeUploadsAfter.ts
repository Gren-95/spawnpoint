import fs from 'fs';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Removes what is left of the uploaded files when the handler is done, also when it failed. */
export function removeUploadsAfter(handler: (req: Request, res: Response, next: NextFunction) => unknown): RequestHandler {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (err) {
      next(err);
    } finally {
      const files = [req.file, ...((req.files as Express.Multer.File[]) ?? [])];
      for (const file of files) if (file) fs.rmSync(file.path, { force: true });
    }
  };
}
