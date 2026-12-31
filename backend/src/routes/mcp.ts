import { Readable } from 'stream';
import type { ReadableStream } from 'stream/web';
import express, { Router } from 'express';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { createSpawnpointMcp } from '../mcp/createSpawnpointMcp';

const router = Router();
const handler = createMcpHandler(createSpawnpointMcp);
const ADDRESS = 'http://spawnpoint/mcp'; // The handler needs a full one. The visitor's isn't used, as it can be made up.

router.all('/', express.json({ limit: '1mb' }), async (req, res, next) => {
  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
    const body = req.method === 'POST' ? JSON.stringify(req.body) : undefined;
    const answer = await handler.fetch(new Request(ADDRESS, { method: req.method, headers, body }), { parsedBody: req.body });
    res.status(answer.status);
    answer.headers.forEach((value, name) => res.setHeader(name, value));
    if (!answer.body) return void res.end();
    Readable.fromWeb(answer.body as ReadableStream).on('error', next).pipe(res);
  } catch (err) { next(err); }
});

export default router;
