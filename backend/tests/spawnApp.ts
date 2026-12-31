import net from 'net';
import path from 'path';

export const freePort = () => new Promise<number>((resolve) => {
  const probe = net.createServer().listen(0, () => {
    const { port } = probe.address() as net.AddressInfo;
    probe.close(() => resolve(port));
  });
});

/** Runs the whole backend with only these settings, so nothing leaks in from the machine. */
export const spawnApp = (dataDir: string, env: Record<string, string>) => Bun.spawn(['bun', 'src/index.ts'], {
  cwd: path.resolve(import.meta.dir, '..'), stdout: 'ignore', stderr: 'pipe',
  env: { PATH: process.env.PATH!, HOME: dataDir, DATA_DIR: dataDir, HOST_DATA_DIR: dataDir, ...env },
});

export async function untilReady(base: string): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (await fetch(`${base}/api/health`).catch(() => null)) return;
    await Bun.sleep(50);
  }
  throw new Error('The backend did not start');
}
