import { Router, Request, Response, NextFunction } from 'express';
import { getSetting, setSetting, deleteSetting } from '../models/Setting';
import {
  getNextFreePort, getServerDefaults, getTimeZone, isServerDefaults, setServerDefaults, setTimeZone,
} from '../models/DashboardSettings';
import { ApiError } from '../errors';
import { isTimeZone } from '../utils/getWallClock';
import { cfEnabled } from '../services/CurseForgeClient';

const router = Router();

// Keys that are allowed to be managed via this route
const ALLOWED_KEYS = new Set(['curseforge_api_key']);

// Keys whose values should be masked in GET responses
const SECRET_KEYS = new Set(['curseforge_api_key']);

router.get('/', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      curseforge_api_key_set: !!getSetting('curseforge_api_key'),
      curseforge_enabled: cfEnabled(),
      time_zone: getTimeZone(),
      server_defaults: getServerDefaults(),
    },
  });
});

router.get('/new-server', (_req: Request, res: Response) => {
  res.json({ success: true, data: { ...getServerDefaults(), port: getNextFreePort() } });
});

router.put('/time_zone', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (!isTimeZone(value)) return next(new ApiError('Unknown time zone', 400));
  setTimeZone(value);
  res.json({ success: true });
});

router.put('/server_defaults', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (!isServerDefaults(value)) return next(new ApiError('Those defaults are not valid', 400));
  setServerDefaults(value);
  res.json({ success: true });
});

router.put('/:key', (req: Request, res: Response, next: NextFunction) => {
  try {
    const { key } = req.params;
    if (!ALLOWED_KEYS.has(key)) {
      res.status(400).json({ success: false, error: { message: `Unknown setting: ${key}` } });
      return;
    }
    const { value } = req.body as { value?: string };
    if (value === undefined || value === null) {
      res.status(400).json({ success: false, error: { message: 'value is required' } });
      return;
    }
    if (value === '') {
      deleteSetting(key);
    } else {
      setSetting(key, value);
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
