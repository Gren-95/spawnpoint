import { describe, expect, test } from 'bun:test';
import { getPageTitle } from '../src/utils/getPageTitle';

const servers = [{ id: 'a1', name: 'Alpha' }];

describe('getPageTitle', () => {
  test('should name the page', () => {
    expect(getPageTitle('/', servers, 0)).toBe('Dashboard | Spawnpoint');
    expect(getPageTitle('/settings', servers, 0)).toBe('Settings | Spawnpoint');
    expect(getPageTitle('/servers/new', servers, 0)).toBe('Add Server | Spawnpoint');
  });

  test('should name the server and its tab', () => {
    expect(getPageTitle('/servers/a1', servers, 0)).toBe('Alpha: Status | Spawnpoint');
    expect(getPageTitle('/servers/a1/console', servers, 0)).toBe('Alpha: Console | Spawnpoint');
    expect(getPageTitle('/servers/a1/backups', servers, 0)).toBe('Alpha: Backups | Spawnpoint');
  });

  test('should show how many servers run', () => {
    expect(getPageTitle('/', servers, 2)).toBe('(2 live) Dashboard | Spawnpoint');
  });

  test('should work before the servers are loaded', () => {
    expect(getPageTitle('/servers/a1/files', [], 0)).toBe('Server: Files | Spawnpoint');
  });
});
