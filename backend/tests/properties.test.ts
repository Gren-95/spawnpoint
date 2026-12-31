import { expect, test } from 'bun:test';
import { parseProperties, stringifyProperties } from '../src/services/FileService';

test('should read values the way Minecraft writes them and keep the other escapes', () => {
  const props = parseProperties('level-type=minecraft\\:normal\nmotd=\\u00A7aHi\\nthere \\\\:\nresource-pack=https\\://x.example/?a\\=b\n');
  expect(props).toEqual({ 'level-type': 'minecraft:normal', motd: '\\u00A7aHi\\nthere \\\\:', 'resource-pack': 'https://x.example/?a=b' });
  expect(parseProperties(stringifyProperties(props))).toEqual(props);
});
