import { expect, test } from 'bun:test';
import { getModBrowserNotice } from '../src/utils/getModBrowserNotice';

test('should let servers with a mod loader browse both', () => {
  for (const type of ['forge', 'neoforge', 'fabric', 'quilt']) {
    expect([getModBrowserNotice('modrinth', type), getModBrowserNotice('curseforge', type)]).toEqual([null, null]);
  }
});
test('should send plugin servers from CurseForge to Modrinth', () => {
  expect(getModBrowserNotice('curseforge', 'paper')).toContain('Modrinth tab');
  expect(getModBrowserNotice('modrinth', 'paper')).toBeNull();
});
test('should explain that vanilla servers cannot run mods', () => {
  for (const source of ['modrinth', 'curseforge'] as const) expect(getModBrowserNotice(source, 'vanilla')).toContain('no mod loader');
});
