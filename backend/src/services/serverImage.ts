import type Dockerode from 'dockerode';

async function pullImage(docker: Dockerode, image: string): Promise<void> {
  const stream = await docker.pull(image);
  await new Promise<void>((resolve, reject) => {
    docker.modem.followProgress(stream, (err: Error | null) => (err ? reject(err) : resolve()));
  });
}

/** Gets the newest image. Unless it should wait for that, a server starts with the one already here and uses the newer one next time. */
export async function prepareImage(docker: Dockerode, image: string, { shouldWait }: { shouldWait: boolean }): Promise<void> {
  const local = await docker.listImages({ filters: { reference: [image] } });
  if (local.length === 0) return pullImage(docker, image);
  const update = pullImage(docker, image).catch((err: Error) => {
    console.warn(`[startServer] Couldn't update ${image}, using the one on this computer:`, err.message);
  });
  if (shouldWait) await update;
}
