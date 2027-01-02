import { Router, Response, NextFunction } from 'express';
import type { Request } from '../types/Request';
import { ApiError } from '../errors';
import { getServer, updateServer } from '../models/Server';
import { chooseBedrockPort, getCrossplayPorts, getSupport, installCrossplay, readCrossplay, removeCrossplay } from '../services/crossplay';
import { getServerRuntime } from '../services/DockerManager';
import { assertPortsFree } from '../services/portUse';
import type { ServerConfig } from '../types';
import { withServerLock } from '../utils/serverLock';
import { isSamePort, parseExtraPorts } from '../utils/serverPorts';

const router = Router({ mergeParams: true });

function findServer(id: string): ServerConfig {
  const server = getServer(id);
  if (!server) throw new ApiError('Server not found', 404);
  return server;
}

const describe = (server: ServerConfig) => ({ ...readCrossplay(server), problem: getServerRuntime(server.id).crossplayProblem });

router.get('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, data: describe(findServer(req.params.id)) });
  } catch (err) { next(err); }
});

// Asks Modrinth, so it is kept apart from the rest
router.get('/support', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { reason, needsViaVersion } = await getSupport(findServer(req.params.id));
    res.json({ success: true, data: { reason, needsViaVersion } });
  } catch (err) { next(err); }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = findServer(req.params.id);
    await withServerLock(server.id, 'crossplay', async () => {
      const port = await chooseBedrockPort(server, (ports) => assertPortsFree(ports, server.id));
      const added = getCrossplayPorts(port).filter((needed) => !server.extraPorts.some((open) => isSamePort(open, needed)));
      const extraPorts = parseExtraPorts([...server.extraPorts, ...added], server.type);
      await installCrossplay(server, port);
      updateServer(server.id, { extraPorts });
    });
    res.json({ success: true, data: describe(findServer(server.id)) });
  } catch (err) { next(err); }
});

router.delete('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = findServer(req.params.id);
    await withServerLock(server.id, 'crossplay', async () => {
      const { port } = readCrossplay(server);
      const closed = port ? getCrossplayPorts(port) : [];
      removeCrossplay(server);
      updateServer(server.id, { extraPorts: server.extraPorts.filter((open) => !closed.some((old) => isSamePort(open, old))) });
    });
    getServerRuntime(server.id).crossplayProblem = undefined;
    res.json({ success: true, data: describe(findServer(server.id)) });
  } catch (err) { next(err); }
});

export default router;
