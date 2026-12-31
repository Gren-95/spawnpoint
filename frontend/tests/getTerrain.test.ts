import { describe, expect, test } from 'bun:test';
import { getLightLeft, getTerrain, TERRAIN_HEIGHT, TERRAIN_WIDTH } from '../src/utils/getTerrain';

const seeds = Array.from({ length: 200 }, (_, index) => `server-${index}`);

describe('getTerrain', () => {
  test('should always draw the same land for the same server', () => {
    expect(getTerrain('abc')).toEqual(getTerrain('abc'));
  });

  test('should draw different land for different servers', () => {
    expect(new Set(seeds.map((seed) => getTerrain(seed).surface)).size).toBe(seeds.length);
  });

  test('should use every biome', () => {
    expect(new Set(seeds.map((seed) => getTerrain(seed).colors)).size).toBe(6);
  });

  test('should keep the ground and trees inside the picture', () => {
    for (const seed of seeds) {
      const { surface, leaves } = getTerrain(seed);
      const starts = [...(surface + leaves).matchAll(/M(-?\d+) (-?\d+)/g)];
      expect(starts.length).toBeGreaterThanOrEqual(TERRAIN_WIDTH);
      for (const [, x, y] of starts) {
        expect(Number(x)).toBeGreaterThanOrEqual(0);
        expect(Number(x)).toBeLessThan(TERRAIN_WIDTH);
        expect(Number(y)).toBeGreaterThanOrEqual(0);
        expect(Number(y)).toBeLessThan(TERRAIN_HEIGHT);
      }
    }
  });

  test('should work without an ID', () => {
    expect(getTerrain('').surface).not.toBe('');
  });
});

test('should fill a panorama and keep trees away from the sun', () => {
  const width = 384;
  for (const seed of seeds) {
    const { surface, trunks } = getTerrain(seed, width);
    expect(surface.match(/M/g)).toHaveLength(width);
    for (const [, x] of trunks.matchAll(/M(\d+) /g)) expect(Math.abs(Number(x) - getLightLeft(width))).toBeGreaterThanOrEqual(4);
  }
});
