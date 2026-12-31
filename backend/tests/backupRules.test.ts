import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createBackupArchive } from '../src/services/BackupService';
import type { BackupRecord } from '../src/types';
import { chooseBackupsToDelete } from '../src/utils/autoBackups';
import { hasChangedSince } from '../src/utils/hasChangedSince';
import { removePartialFiles } from '../src/utils/removePartialFiles';
import { isBackupDue } from '../src/utils/isBackupDue';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const at = (hour: number, minute = 0) => ({ dayOfWeek: 1, hour, minute, stamp: '' });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawnpoint-backup-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('deciding when a backup is due', () => {
  const NIGHT = { from: 22, to: 6 };
  test('should follow the interval without quiet hours', () => {
    expect(isBackupDue(23 * HOUR, 24, null, at(15))).toBe(false);
    expect(isBackupDue(24 * HOUR, 24, null, at(15))).toBe(true);
  });
  test('should wait for quiet hours, also past midnight', () => {
    expect([21, 22, 0, 5, 6, 12].map((hour) => isBackupDue(100 * HOUR, 24, NIGHT, at(hour)))).toEqual([false, true, true, true, false, false]);
  });
  test('should not slip later every night', () => {
    expect(isBackupDue(23.5 * HOUR, 24, { from: 3, to: 6 }, at(3, 5))).toBe(true);
  });
  test('should not run again in the same night before the interval is over', () => {
    expect(isBackupDue(5 * MINUTE + 50_000, 24, NIGHT, at(22, 5))).toBe(false);
    expect(isBackupDue(5 * MINUTE + 50_000, 6, NIGHT, at(22, 5))).toBe(false);
    expect(isBackupDue(6 * HOUR, 6, NIGHT, at(4))).toBe(true);
  });
  test('should not run a day early on a longer interval', () => {
    expect(isBackupDue(24 * HOUR, 48, { from: 3, to: 6 }, at(3, 5))).toBe(false);
    expect(isBackupDue(47.9 * HOUR, 48, { from: 3, to: 6 }, at(3, 5))).toBe(true);
  });
  test('should count each night simulated over two weeks once', () => {
    let last = -Infinity;
    let runs = 0;
    for (let now = 0; now < 14 * 24 * HOUR; now += 5 * MINUTE + 1000) {
      const clock = at(Math.floor(now / HOUR) % 24, Math.floor(now / MINUTE) % 60);
      if (isBackupDue(now - last, 24, { from: 3, to: 4 }, clock)) { last = now; runs++; }
    }
    expect(runs).toBe(14);
  });
});

describe('keeping under the size limit', () => {
  const backup = (id: string, serverId: string, isAuto = true): BackupRecord => ({
    id, serverId, label: '', sizeBytes: 10, type: 'full', createdAt: '', filePath: isAuto ? `/b/${serverId}/${id}.tar.gz` : `/b/${id}.tar.gz`,
  });
  const newestFirst = [backup('a3', 'a'), backup('b2', 'b'), backup('a2', 'a'), backup('mine', 'a', false), backup('b1', 'b'), backup('a1', 'a')];
  const chosen = (max: number) => chooseBackupsToDelete(newestFirst, max).map(({ id }) => id);

  test('should delete nothing that fits', () => expect(chosen(60)).toEqual([]));
  test('should delete the oldest automatic ones first, across servers', () => expect(chosen(45)).toEqual(['a1', 'b1']));
  test('should keep manual backups and the newest of each server', () => expect(chosen(0)).toEqual(['a1', 'b1', 'a2']));
});

test('should notice new, deleted and unpacked files but not an untouched folder', async () => {
  const world = path.join(dir, 'server', 'world');
  fs.mkdirSync(world, { recursive: true });
  fs.writeFileSync(path.join(world, 'level.dat'), 'x');
  const server = path.join(dir, 'server');
  const pause = async () => { await Bun.sleep(20); const now = Date.now(); await Bun.sleep(20); return now; };

  let since = await pause();
  expect(await hasChangedSince(server, since)).toBe(false);
  fs.writeFileSync(path.join(world, 'old.dat'), 'x');
  fs.utimesSync(path.join(world, 'old.dat'), 0, 0); // Unpacked files keep their old date.
  expect(await hasChangedSince(server, since)).toBe(true);
  since = await pause();
  fs.unlinkSync(path.join(world, 'old.dat'));
  expect(await hasChangedSince(server, since)).toBe(true);
});

test('should report a full disk instead of crashing', async () => {
  const target = path.join(dir, 'backup.tar.gz');
  fs.symlinkSync('/dev/full', `${target}.partial`); // Refuses every write. Only this link gets cleaned up.
  await expect(createBackupArchive(path.join(dir, 'server'), target)).rejects.toThrow(/ENOSPC|no space/i);
  expect(fs.readdirSync(dir)).toEqual(['server']);
});

test('should clear only half-written backups at startup', () => {
  const backups = path.join(dir, 'backups', 'server-id');
  fs.mkdirSync(backups, { recursive: true });
  ['done.tar.gz', 'half.tar.gz.partial', 'notes.partial'].forEach((name) => fs.writeFileSync(path.join(backups, name), 'x'));
  removePartialFiles(path.join(dir, 'backups'));
  expect(fs.readdirSync(backups).sort()).toEqual(['done.tar.gz', 'notes.partial']);
});
