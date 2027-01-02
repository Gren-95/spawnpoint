import { describe, expect, test } from 'bun:test';
import type Dockerode from 'dockerode';
import { prepareImage } from '../src/services/serverImage';

const IMAGE = 'itzg/minecraft-server:java21';

/** A Docker whose download only ends when the test says so. */
function fakeDocker({ isHere }: { isHere: boolean }) {
  let finish: (error: Error | null) => void = () => {};
  const pulled: string[] = [];
  const docker = {
    listImages: async () => (isHere ? [{}] : []),
    pull: async (image: string) => { pulled.push(image); return {}; },
    modem: { followProgress: (_stream: unknown, done: typeof finish) => { finish = done; } },
  } as unknown as Dockerode;
  return { docker, pulled, finish: (error: Error | null = null) => finish(error) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('server image', () => {
  test('should not wait for a newer image when one is already here', async () => {
    const { docker, pulled } = fakeDocker({ isHere: true });
    await prepareImage(docker, IMAGE, { shouldWait: false });
    await settle();
    expect(pulled).toEqual([IMAGE]);
  });

  test('should wait for the download when there is no image yet', async () => {
    const { docker, finish } = fakeDocker({ isHere: false });
    let isReady = false;
    const ready = prepareImage(docker, IMAGE, { shouldWait: false }).then(() => { isReady = true; });
    await settle();
    expect(isReady).toBe(false);
    finish();
    await ready;
    expect(isReady).toBe(true);
  });

  test('should wait for a newer image when faster starts are off', async () => {
    const { docker, finish } = fakeDocker({ isHere: true });
    let isReady = false;
    const ready = prepareImage(docker, IMAGE, { shouldWait: true }).then(() => { isReady = true; });
    await settle();
    expect(isReady).toBe(false);
    finish();
    await ready;
    expect(isReady).toBe(true);
  });

  test('should use the image that is here when waiting for a newer one fails', async () => {
    const { docker, finish } = fakeDocker({ isHere: true });
    const ready = prepareImage(docker, IMAGE, { shouldWait: true });
    await settle();
    finish(new Error('no internet'));
    await ready;
  });

  test('should fail when there is no image and it cannot be downloaded', async () => {
    const { docker, finish } = fakeDocker({ isHere: false });
    const ready = prepareImage(docker, IMAGE, { shouldWait: false });
    await settle();
    finish(new Error('no internet'));
    await expect(ready).rejects.toThrow('no internet');
  });

  test('should still start when a newer image cannot be downloaded', async () => {
    const { docker, finish } = fakeDocker({ isHere: true });
    await prepareImage(docker, IMAGE, { shouldWait: false });
    await settle();
    finish(new Error('no internet'));
    await settle(); // An unhandled rejection would fail the test run.
  });
});
