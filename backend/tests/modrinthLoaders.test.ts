import { expect, test } from 'bun:test';
import { SERVER_LOADER_MAP, sortByLoader } from '../src/utils/modrinthLoaders';

const { loaders } = SERVER_LOADER_MAP.purpur;
const version = (name: string, ...on: string[]) => ({ name, loaders: on });
const names = (...versions: ReturnType<typeof version>[]) => sortByLoader(versions, loaders).map(({ name }) => name);

test('should prefer the file made for the closest platform', () => {
  expect(names(version('bukkit', 'bukkit', 'spigot'), version('paper', 'paper', 'folia'), version('purpur', 'purpur'))).toEqual(['purpur', 'paper', 'bukkit']);
});
test('should keep the newest first when they match equally well', () => {
  expect(names(version('2.0', 'paper'), version('1.0', 'spigot', 'paper'))).toEqual(['2.0', '1.0']);
});

test('should prefer a finished release over a newer beta', () => {
  const versions = [
    { id: 'beta', version_type: 'beta', loaders: ['paper'] },
    { id: 'release', version_type: 'release', loaders: ['paper'] },
    { id: 'older', version_type: 'release', loaders: ['paper'] },
  ];
  expect(sortByLoader(versions, ['paper']).map(({ id }) => id)).toEqual(['release', 'older', 'beta']);
});
