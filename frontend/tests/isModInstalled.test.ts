import { expect, test } from 'bun:test';
import { isModInstalled } from '../src/utils/isModInstalled';

test('should tell mods apart that start with the same word', () => {
  const additions = { slug: 'create-stuff-additions', fileName: 'create-stuff-additions1.20.1_v2.0.4.jar' };
  expect(isModInstalled(additions, ['create-1.20.1-0.5.1.f.jar'])).toBe(false);
  expect(isModInstalled({ slug: 'create', fileName: 'create-1.20.1-0.5.1.f.jar' }, [additions.fileName])).toBe(false);
});

test('should accept another version, and the same mod from Modrinth', () => {
  const mod = { slug: 'more-overlays-updated', fileName: 'moreoverlays-1.24.4.jar' };
  expect(isModInstalled(mod, ['moreoverlays-1.25.0-mc1.21.jar'])).toBe(true);
  expect(isModInstalled(mod, ['more-overlays-updated-fabric-1.25.jar'])).toBe(true);
  expect(isModInstalled({ slug: 'skin-layers-3d', fileName: '3dskinlayers-1.6.jar' }, ['4other-1.jar'])).toBe(false);
});

test('should still guess for packs without file names', () => {
  expect(isModInstalled({ slug: 'more-overlays-updated' }, ['moreoverlays-1.24.4.jar'])).toBe(true);
  expect(isModInstalled({ slug: 'bad-wither-no-cookie-reloaded' }, ['bwncr-3.jar'])).toBe(true);
  expect(isModInstalled({ slug: 'jei' }, ['sodium-1.jar'])).toBe(false);
});
