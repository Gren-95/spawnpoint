import { ApiError } from '../errors';
import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import { getServer } from '../models/Server';
import { getServerRuntime, sendCommand } from '../services/DockerManager';
import { readPlayerFiles } from '../services/playerFiles';
import { buildPlayerCommand, PLAYER_ACTIONS, type PlayerAction } from '../utils/playerCommands';

const router = Router({ mergeParams: true });

router.get('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));

    res.json({ success: true, data: { online: getServerRuntime(server.id).playersOnline, ...readPlayerFiles(server) } });
  } catch (err) { next(err); }
});

// The server has to be running
const runAction = (action: PlayerAction) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = getServer(req.params.id);
    if (!server) return next(new ApiError('Server not found', 404));
    if (getServerRuntime(server.id).status !== 'running') return next(new ApiError("Server isn't running", 409));
    await sendCommand(server, buildPlayerCommand(server.type, action, req.body));
    res.json({ success: true });
  } catch (err) { next(err); }
};

for (const action of PLAYER_ACTIONS) router.post(`/${action}`, runAction(action));

export default router;
