import { ApiError } from '../errors';
import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import { getServer } from '../models/Server';
import { getServerRuntime, sendCommand } from '../services/DockerManager';
import { readPlayerFiles } from '../services/playerFiles';

const router = Router({ mergeParams: true });

router.get('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    res.json({ success: true, data: { online: getServerRuntime(server.id).playersOnline, ...readPlayerFiles(server.id) } });
  } catch (err) { next(err); }
});

// Generic RCON action, requires server to be running
async function rconAction(
  req: Request, res: Response, next: NextFunction,
  buildCommand: (body: Record<string, string>) => string
) {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    const rt = getServerRuntime(server.id);
    if (rt.status !== 'running') {
      return next(new ApiError("Server isn't running", 409));
    }
    const cmd = buildCommand(req.body as Record<string, string>);
    await sendCommand(server, cmd);
    res.json({ success: true });
  } catch (err) { next(err); }
}

router.post('/op', (req, res, next) =>
  rconAction(req, res, next, ({ username }) => `op ${username}`)
);

router.post('/deop', (req, res, next) =>
  rconAction(req, res, next, ({ username }) => `deop ${username}`)
);

router.post('/kick', (req, res, next) =>
  rconAction(req, res, next, ({ username, reason }) =>
    reason ? `kick ${username} ${reason}` : `kick ${username}`)
);

router.post('/ban', (req, res, next) =>
  rconAction(req, res, next, ({ username, reason }) =>
    reason ? `ban ${username} ${reason}` : `ban ${username}`)
);

router.post('/pardon', (req, res, next) =>
  rconAction(req, res, next, ({ username }) => `pardon ${username}`)
);

router.post('/whitelist', (req, res, next) =>
  rconAction(req, res, next, ({ username, action }) => `whitelist ${action} ${username}`)
);

export default router;
