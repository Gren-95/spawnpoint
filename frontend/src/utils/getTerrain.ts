export const TERRAIN_WIDTH = 64;
export const TERRAIN_HEIGHT = 16;

const BIOMES = {
  plains: { surface: '#6cb544', soil: '#8a5f3f', stone: '#6f737c', leaves: '#3f8a34', trunk: '#5f4429' },
  desert: { surface: '#e2cf94', soil: '#d3bb7c', stone: '#b59a62', leaves: '#4f8a3c', trunk: '#4f8a3c' },
  snow: { surface: '#eef4f8', soil: '#86644a', stone: '#737b88', leaves: '#3c6b57', trunk: '#4e3a28' },
  cherry: { surface: '#7fbe55', soil: '#8a5f3f', stone: '#6f737c', leaves: '#f0a8c8', trunk: '#4a2f36' },
  badlands: { surface: '#cf7a3c', soil: '#a9552f', stone: '#8c4a35', leaves: '#8a8f3c', trunk: '#5f4429' },
  mushroom: { surface: '#8d7f94', soil: '#7d5a45', stone: '#6f737c', leaves: '#c8403a', trunk: '#e0d6c4' },
};

const BIOME_NAMES = Object.keys(BIOMES) as (keyof typeof BIOMES)[];
const HILL_WIDTHS = [16, 6]; // Wide hills with smaller bumps on them.
const HILL_HEIGHTS = [6, 2];
const LOWEST_GROUND = 3;
const SOIL_DEPTH = 2;
const TREE_CHANCE = 0.16;
const TREE_SPACING = 5;
const CLEAR_AROUND_LIGHT = 4;

export interface Terrain {
  colors: (typeof BIOMES)[keyof typeof BIOMES];
  surface: string; // These are SVG paths.
  soil: string;
  stone: string;
  trunks: string;
  leaves: string;
}

/** Numbers from 0 to 1 that are always the same for the same text. */
function createRandom(seed: string): () => number {
  let state = 2166136261;
  for (const letter of seed) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function createGround(random: () => number, terrainWidth: number): number[] {
  const ground = new Array<number>(terrainWidth).fill(LOWEST_GROUND);
  HILL_WIDTHS.forEach((width, octave) => {
    const points = Array.from({ length: Math.ceil(terrainWidth / width) + 1 }, random);
    for (let x = 0; x < terrainWidth; x++) {
      const left = Math.floor(x / width);
      const along = (x % width) / width;
      const smooth = along * along * (3 - 2 * along);
      ground[x] += (points[left] * (1 - smooth) + points[left + 1] * smooth) * HILL_HEIGHTS[octave];
    }
  });
  return ground.map(Math.round);
}

const block = (x: number, top: number, width: number, height: number) => `M${x} ${TERRAIN_HEIGHT - top}h${width}v${height}h-${width}z`;

/** Where the sun or moon stands. Right of the middle, so narrow screens show it too. */
export const getLightLeft = (width: number) => (width === TERRAIN_WIDTH ? 52 : width / 2 + 40);

/** A small block landscape. The same server always gets the same one. */
export function getTerrain(seed: string, width = TERRAIN_WIDTH): Terrain {
  const random = createRandom(seed);
  const colors = BIOMES[BIOME_NAMES[Math.floor(random() * BIOME_NAMES.length)]];
  const ground = createGround(random, width);
  const terrain: Terrain = { colors, surface: '', soil: '', stone: '', trunks: '', leaves: '' };

  let nextTree = 2;
  ground.forEach((top, x) => {
    terrain.surface += block(x, top, 1, 1);
    terrain.soil += block(x, top - 1, 1, SOIL_DEPTH);
    terrain.stone += block(x, top - 1 - SOIL_DEPTH, 1, TERRAIN_HEIGHT);
    const isUnderLight = Math.abs(x - getLightLeft(width)) < CLEAR_AROUND_LIGHT;
    if (x < nextTree || x > width - 3 || isUnderLight || random() > TREE_CHANCE) return;
    terrain.trunks += block(x, top + 2, 1, 2);
    terrain.leaves += block(x - 1, top + 4, 3, 2) + block(x, top + 5, 1, 1);
    nextTree = x + TREE_SPACING;
  });
  return terrain;
}
