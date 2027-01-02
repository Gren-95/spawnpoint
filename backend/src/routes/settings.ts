import { isIP } from 'net';
import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import { getSetting, setSetting, deleteSetting } from '../models/Setting';
import {
  getBedrockAddress, getNextFreePort, getServerDefaults, getTimeZone, isFasterStart, isServerDefaults, setBedrockAddress, setFasterStart,
  setServerDefaults, setTimeZone,
} from '../models/DashboardSettings';
import {
  getDiscordEvents, getDiscordWebhook, isDiscordEvents, removeDiscordWebhook, setDiscordEvents, setDiscordWebhook,
} from '../models/DiscordSettings';
import { DISCORD_COLORS, isDiscordWebhook, sendDiscordMessage } from '../services/discord';
import { getTotalBackupBytes } from '../models/Backup';
import { getBackupRules, isBackupRules, setBackupRules } from '../models/BackupRules';
import { createMcpKey, hasMcpKey, removeMcpKey } from '../models/McpKey';
import { ApiError } from '../errors';
import { isTimeZone } from '../utils/getWallClock';
import { cfEnabled, checkCfKey } from '../services/CurseForgeClient';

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
      bedrock_address: getBedrockAddress(),
      faster_start: isFasterStart(),
      server_defaults: getServerDefaults(),
      backup_rules: getBackupRules(),
      backup_total_bytes: getTotalBackupBytes(),
      discord_webhook_set: getDiscordWebhook() !== null,
      discord_events: getDiscordEvents(),
      mcp_key_set: hasMcpKey(),
    },
  });
});

router.get('/new-server', (_req: Request, res: Response) => {
  res.json({ success: true, data: { ...getServerDefaults(), port: getNextFreePort(), bedrockPort: getNextFreePort('bedrock') } });
});

router.put('/time_zone', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (!isTimeZone(value)) return next(new ApiError('Unknown time zone', 400));
  setTimeZone(value);
  res.json({ success: true });
});

router.put('/bedrock_address', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (value !== '' && (typeof value !== 'string' || !isIP(value))) return next(new ApiError("That isn't an IP address, such as 192.168.1.10", 400));
  setBedrockAddress(value);
  res.json({ success: true });
});

router.put('/faster_start', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (typeof value !== 'boolean') return next(new ApiError('Faster starts can only be on or off', 400));
  setFasterStart(value);
  res.json({ success: true });
});

router.put('/server_defaults', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (!isServerDefaults(value)) return next(new ApiError("Those defaults aren't valid", 400));
  setServerDefaults(value);
  res.json({ success: true });
});

router.put('/backup_rules', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (!isBackupRules(value)) return next(new ApiError("Those backup rules aren't valid", 400));
  setBackupRules(value);
  res.json({ success: true });
});

router.put('/discord_webhook', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (!isDiscordWebhook(value)) return next(new ApiError("That isn't a Discord webhook address", 400));
  setDiscordWebhook(value);
  res.json({ success: true });
});

router.delete('/discord_webhook', (_req: Request, res: Response) => {
  removeDiscordWebhook();
  res.json({ success: true });
});

router.post('/discord_webhook/test', async (_req: Request, res: Response, next: NextFunction) => {
  const webhook = getDiscordWebhook();
  if (!webhook) return next(new ApiError('Save a webhook address first', 400));
  try {
    await sendDiscordMessage(webhook, {
      title: 'Spawnpoint is connected', description: 'Messages about your servers will show up here.', color: DISCORD_COLORS.good,
    });
    res.json({ success: true });
  } catch (err) {
    next(new ApiError(`${(err as Error).message}. Check the address and try again.`, 502));
  }
});

router.put('/discord_events', (req: Request, res: Response, next: NextFunction) => {
  const { value } = req.body;
  if (!isDiscordEvents(value)) return next(new ApiError("Those events aren't valid", 400));
  setDiscordEvents(value);
  res.json({ success: true });
});

router.post('/mcp_key', (_req: Request, res: Response) => {
  const key = createMcpKey();
  console.log(`[mcp] ${new Date().toISOString()} New key made`);
  res.set('Cache-Control', 'no-store').status(201).json({ success: true, data: { key } });
});

router.delete('/mcp_key', (_req: Request, res: Response) => {
  removeMcpKey();
  console.log(`[mcp] ${new Date().toISOString()} Key removed`);
  res.json({ success: true });
});

router.put('/:key', async (req: Request, res: Response, next: NextFunction) => {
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
      if (key === 'curseforge_api_key') await checkCfKey(value);
      setSetting(key, value);
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
