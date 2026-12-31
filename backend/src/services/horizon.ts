import fs from 'fs';
import path from 'path';
import Dockerode from 'dockerode';
import { DATA_DIR } from '../config';
import { ApiError } from '../errors';
import { ServerConfig } from '../types';

export const HORIZON_MC_VERSION = '26.4.1'; // The only version Horizon runs.
export const HORIZON_IMAGE = 'spawnpoint-horizon';
export const HORIZON_SETUP_COMMAND = 'docker exec -it spawnpoint bun src/scripts/setupHorizon.ts';

const BUILD_CONTEXT = path.join(import.meta.dir, '../horizon');
const GAME_FILES = path.join('horizon', HORIZON_MC_VERSION);
const GAME_FILES_IN_CONTAINER = `/opt/horizon/game-files/horizon-client/${HORIZON_MC_VERSION}`;
const PAUSE_AFTER_EMPTY_SECONDS = 300;

export function hasGameFiles(dataDir = DATA_DIR): boolean {
  const dir = path.join(dataDir, GAME_FILES);
  return fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
}

/** Horizon reads game files prepared from the owner's copy of Minecraft and cannot start without them. */
export function assertGameFiles(dataDir = DATA_DIR): void {
  if (hasGameFiles(dataDir)) return;
  throw new ApiError(
    `Horizon needs game files from your own copy of Minecraft ${HORIZON_MC_VERSION}. Run "${HORIZON_SETUP_COMMAND}" on the host, then start the server again.`,
    409,
  );
}

export function buildHorizonEnv({ pauseWhenEmpty }: ServerConfig): string[] {
  return [
    'HORIZON_EULA=true',
    'HORIZON_WHITELIST=false',
    'HORIZON_PORT=25565',
    `PAUSE_WHEN_EMPTY_SECONDS=${pauseWhenEmpty ? PAUSE_AFTER_EMPTY_SECONDS : -1}`,
  ];
}

export function gameFilesBind(hostDataDir: string): string {
  return `${path.join(hostDataDir, GAME_FILES)}:${GAME_FILES_IN_CONTAINER}:ro`;
}

/** Horizon publishes no image, so the first start builds one. */
export async function ensureHorizonImage(docker: Dockerode): Promise<void> {
  const existing = await docker.listImages({ filters: { reference: [HORIZON_IMAGE] } });
  if (existing.length > 0) return;
  await buildHorizonImage(docker, { t: HORIZON_IMAGE, target: 'server' });
}

export async function buildHorizonImage(docker: Dockerode, options: Dockerode.ImageBuildOptions): Promise<void> {
  const stream = await docker.buildImage({ context: BUILD_CONTEXT, src: ['Dockerfile', 'start.sh', 'setup.sh'] }, options);
  await new Promise<void>((resolve, reject) => {
    docker.modem.followProgress(stream, (err: Error | null, output: { error?: string }[]) => {
      const failure = err?.message ?? output.find((step) => step.error)?.error;
      if (failure) reject(new Error(`Couldn't build the Horizon image: ${failure}`));
      else resolve();
    });
  });
}
