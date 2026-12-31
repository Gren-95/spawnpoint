/**
 * Prepares the game files Horizon servers need, once, from the Minecraft you own:
 *   docker exec -it spawnpoint bun src/scripts/setupHorizon.ts
 */
import path from 'path';
import Dockerode from 'dockerode';
import { buildHorizonImage, hasGameFiles, HORIZON_MC_VERSION } from '../services/horizon';
import { getHostDataDir } from '../services/hostDataDir';
import { findLauncher } from '../services/horizonLauncher';

const SETUP_IMAGE = 'spawnpoint-horizon-setup';
const docker = new Dockerode({ socketPath: '/var/run/docker.sock' });

/** Runs the sign-in and download in a container that is deleted afterwards, along with the sign-in. */
async function prepareGameFiles(): Promise<void> {
  const container = await docker.createContainer({
    Image: SETUP_IMAGE,
    Tty: true,
    Env: [`MC_VERSION=${HORIZON_MC_VERSION}`],
    HostConfig: { Binds: [`${path.join(await getHostDataDir(), 'horizon')}:/output`] },
  });
  const remove = () => container.remove({ force: true });
  let isCancelled = false;
  const cancel = () => {
    isCancelled = true;
    void container.kill();
  };
  process.once('SIGINT', cancel).once('SIGTERM', cancel).once('SIGHUP', cancel);
  try {
    const output = await container.attach({ stream: true, stdout: true, stderr: true });
    output.pipe(process.stdout);
    await container.start();
    const { StatusCode } = await container.wait();
    if (isCancelled) throw new Error('Cancelled.');
    if (StatusCode !== 0) throw new Error("Couldn't prepare the game files. The reason is above.");
  } finally {
    await remove();
  }
}

async function setupHorizon(): Promise<void> {
  if (hasGameFiles()) {
    console.log('The game files are already there. You can start Horizon servers.');
    return;
  }
  console.log('Getting Horizon. This takes a minute or two.');
  const { url, sha256 } = await findLauncher();
  await buildHorizonImage(docker, {
    t: SETUP_IMAGE, target: 'setup', buildargs: { LAUNCHER_URL: url, LAUNCHER_SHA256: sha256 },
  });
  await prepareGameFiles();
  if (!hasGameFiles()) throw new Error(`The game files didn't reach Spawnpoint's data folder. Set HOST_DATA_DIR to its full path on the host, then try again.`);
  await docker.getImage(SETUP_IMAGE).remove();
  console.log('Done. You can start Horizon servers now.');
}

setupHorizon().then(() => process.exit(0), (err: Error) => {
  console.error(err.message);
  process.exit(1);
});
