import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import { getDiskSpace } from '../services/diskSpace';

const router = Router();

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, data: await getDiskSpace() });
  } catch (err) { next(err); }
});

export default router;
