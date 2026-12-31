import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import fs from 'fs';
import path from 'path';

const dataDir = process.env.DATA_DIR!; // A throwaway folder, see setup.ts.

test('should upgrade an existing database and store the new launch settings', async () => {
  const old = new Database(path.join(dataDir, 'mc.db'), { create: true });
  old.exec(fs.readFileSync(path.join(import.meta.dir, '../src/db/schema.sql'), 'utf8'));
  old.exec("INSERT INTO servers (id, name, type, mc_version, rcon_password, host_directory) VALUES ('old', 'Old', 'forge', '1.20.1', 'x', '/x')");
  old.close();

  const { initDb, getDb } = await import('../src/db/database');
  const { createServer, getServer, updateServer } = await import('../src/models/Server');
  try {
    initDb();
    const existing = getServer('old')!;
    expect(existing).toMatchObject({ loaderVersion: null, pauseWhenEmpty: true, restartOnCrash: false });

    createServer({ ...existing, id: 'copy', loaderVersion: '47.2.0', pauseWhenEmpty: false });
    expect(getServer('copy')).toMatchObject({ loaderVersion: '47.2.0', pauseWhenEmpty: false });

    updateServer('copy', { loaderVersion: null, pauseWhenEmpty: true });
    expect(getServer('copy')).toMatchObject({ loaderVersion: null, pauseWhenEmpty: true });
  } finally {
    getDb().close();
    fs.rmSync(dataDir, { recursive: true });
  }
});
