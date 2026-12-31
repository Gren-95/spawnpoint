import express, { Router } from 'express';
import { createUpload, writePiece } from '../services/pieceUploads';

const router = Router();
router.use(express.raw({ type: 'application/octet-stream', limit: '1mb' }));

const readPiece = (body: unknown): Buffer => (Buffer.isBuffer(body) ? body : Buffer.alloc(0));

// Start an upload with its first piece
router.post('/', async (req, res, next) => {
  try {
    res.status(201).json({ success: true, data: { id: await createUpload(readPiece(req.body)) } });
  } catch (err) { next(err); }
});

// Add another piece
router.put('/:id', async (req, res, next) => {
  try {
    await writePiece(req.params.id, Number(req.query.offset), readPiece(req.body));
    res.json({ success: true });
  } catch (err) { next(err); }
});

export default router;
