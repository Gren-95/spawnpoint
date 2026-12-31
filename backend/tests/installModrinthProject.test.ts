import { afterEach, expect, spyOn, test } from 'bun:test';
import { ZipArchive } from 'archiver';
import { buffer } from 'node:stream/consumers';
import { collectFiles, FABRIC_API, QUILT_FABRIC_API } from '../src/services/installModrinthProject';
import { getModSuggestions } from '../src/services/serverModSuggestions';
import type { ServerConfig } from '../src/types';

const LUCKPERMS = 'Vebnzrzj';
const WORLDGUARD = 'DKY9btbd';
const PLUGIN = 'https://cdn.modrinth.com/java';
const fetchSpy = spyOn(globalThis, 'fetch');
afterEach(() => { fetchSpy.mockReset(); });

/** A plugin whose main class was built for this Java version. */
async function makePlugin(java: number): Promise<Buffer> {
  const zip = new ZipArchive();
  zip.append('name: Test\nmain: org.test.Main\n', { name: 'plugin.yml' });
  zip.append(Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, java + 44]), { name: 'org/test/Main.class' });
  zip.finalize();
  return buffer(zip);
}

/** Answers like Modrinth. A project that is not listed has no matching version. */
function serve(needs: Record<string, string[]>, projects: object[] = []) {
  fetchSpy.mockImplementation((async (url: string) => {
    if (url.startsWith(PLUGIN)) return new Response(await makePlugin(Number(url.slice(PLUGIN.length))));
    const id = /project\/(\w+)\/version/.exec(url)?.[1];
    if (!id) return Response.json(projects);
    if (!needs[id]) return Response.json([]);
    return Response.json([{ project_id: id, loaders: ['fabric', 'paper', 'forge'], files: [{ url: `${PLUGIN}21`, filename: `${id}.jar`, primary: true }], dependencies: needs[id].map((project_id) => ({ project_id, dependency_type: 'required' })) }]);
  }) as unknown as typeof fetch);
}
const server = (type: string) => ({ type, mcVersion: '1.21.1', javaVersion: '21' }) as ServerConfig;
const plan = async (id: string, type: string, installed: string[] = []) => (await collectFiles(id, server(type), new Set(installed))).map(({ version }) => version.project_id);

test('should add everything a mod needs once, also when two mods need each other', async () => {
  serve({ a: ['b', 'c'], b: ['c', 'a'], c: [] });
  expect(await plan('a', 'forge')).toEqual(['a', 'b', 'c']);
});
test('should leave out what is already installed', async () => {
  serve({ a: ['b'], b: [] });
  expect(await plan('a', 'forge', ['a', 'b'])).toEqual(['a']);
});
test('should add Fabric API to suggested mods on Fabric only', async () => {
  serve({ [LUCKPERMS]: [], [FABRIC_API]: [], a: [] });
  expect(await plan(LUCKPERMS, 'fabric')).toEqual([LUCKPERMS, FABRIC_API]);
  expect(await plan(LUCKPERMS, 'paper')).toEqual([LUCKPERMS]);
  expect(await plan('a', 'fabric')).toEqual(['a']);
});
test("should use Quilt's own Fabric API where there is one, and never both", async () => {
  serve({ a: [FABRIC_API], [FABRIC_API]: [], [QUILT_FABRIC_API]: [] });
  expect(await plan('a', 'quilt')).toEqual(['a', QUILT_FABRIC_API]);
  expect(await plan(FABRIC_API, 'quilt')).toEqual([QUILT_FABRIC_API]);
  expect(await plan('a', 'quilt', [FABRIC_API])).toEqual(['a']);
  serve({ a: [FABRIC_API], [FABRIC_API]: [] });
  expect(await plan('a', 'quilt')).toEqual(['a', FABRIC_API]);
});
test('should refuse and name what is missing', async () => {
  serve({ a: ['b'] }, [{ id: 'b', title: 'Some Library' }]);
  await expect(plan('a', 'forge')).rejects.toThrow('This needs Some Library');
  await expect(plan('../user', 'forge')).rejects.toMatchObject({ status: 400 });
});
test('should only suggest mods with a file for this loader and version', async () => {
  const project = { loaders: ['paper'], game_versions: ['1.21.1'], title: 'x', slug: 'x', icon_url: null, downloads: 1, client_side: 'unsupported' };
  serve({ [LUCKPERMS]: [] }, [{ ...project, id: LUCKPERMS }, { ...project, id: WORLDGUARD }, { ...project, id: 'Lu3KuzdV', loaders: ['fabric'] }]);
  expect((await getModSuggestions('paper', '1.21.1')).map(({ project_id, purpose }) => [project_id, purpose])).toEqual([[LUCKPERMS, 'permissions']]);
  expect(await getModSuggestions('vanilla', '1.21.1')).toEqual([]);
});

test('should go back to the newest plugin version that runs on the server Java', async () => {
  const versions = (javas: number[]) => fetchSpy.mockImplementation((async (url: string) => {
    if (url.startsWith(PLUGIN)) return new Response(await makePlugin(Number(url.slice(PLUGIN.length))));
    if (url.includes('/projects?')) return Response.json([{ id: 'a', title: 'WorldEdit' }]);
    return Response.json(javas.map((java, i) => ({ project_id: 'a', loaders: ['paper'], files: [{ url: PLUGIN + java, filename: `${i}.jar`, primary: true }], dependencies: [] })));
  }) as unknown as typeof fetch);
  versions([25, 25, 21, 17]);
  expect((await collectFiles('a', server('paper'), new Set())).map(({ name }) => name)).toEqual(['2.jar']);
  versions([25]);
  await expect(collectFiles('a', server('paper'), new Set())).rejects.toThrow('WorldEdit needs Java 25, and this server uses Java 21');
});
