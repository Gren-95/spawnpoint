import { afterEach, expect, spyOn, test } from 'bun:test';
import { getModpackChangelog } from '../src/services/modpackChangelog';
import type { ServerConfig } from '../src/types';

const fetchSpy = spyOn(globalThis, 'fetch');
afterEach(() => { fetchSpy.mockReset(); });
const server = { modpackSource: 'modrinth', modpackProjectId: 'pack' } as ServerConfig;

test('should return the changelog with a link to the version', async () => {
  fetchSpy.mockResolvedValue(Response.json({ changelog: '- Added a mod' }));
  expect(await getModpackChangelog(server, 'abc123')).toEqual({ format: 'markdown', text: '- Added a mod', pageUrl: 'https://modrinth.com/modpack/pack/version/abc123' });
});
test('should return an empty text when the author wrote nothing', async () => {
  fetchSpy.mockResolvedValue(Response.json({ changelog: null }));
  expect((await getModpackChangelog(server, 'abc123')).text).toBe('');
});
test('should refuse anything but a version ID without asking anyone', () => {
  for (const id of ['../user', 'a/b', 'a?b', '']) expect(() => getModpackChangelog(server, id)).toThrow("isn't a version");
  expect(fetchSpy).not.toHaveBeenCalled();
});
