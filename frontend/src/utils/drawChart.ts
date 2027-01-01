export interface ChartPoint {
  at: number;
  value: number;
}

interface Position {
  x: number;
  y: number;
}

const GAP_MS = 60_000; // Samples come every 15 seconds. After a longer silence the server was off.
const ROUND_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** The top of the scale: a round number that fits the highest value. */
export function getScaleTop(highest: number, lowestTop: number): number {
  if (highest <= lowestTop) return lowestTop;
  const size = 10 ** Math.floor(Math.log10(highest));
  return ROUND_STEPS.find((step) => step * size >= highest)! * size;
}

/** Percentages of the chart's width and height, counted from the top left. */
export function placePoints(points: ChartPoint[], top: number): Position[] {
  const start = points[0].at;
  const span = points[points.length - 1].at - start;
  return points.map(({ at, value }) => ({ x: ((at - start) / span) * 100, y: 100 - (value / top) * 100 }));
}

/** One line per stretch the server was on, so time it was off shows as a gap. */
export function splitAtGaps(points: ChartPoint[], positions: Position[]): Position[][] {
  const stretches: Position[][] = [];
  positions.forEach((position, i) => {
    if (i === 0 || points[i].at - points[i - 1].at > GAP_MS) stretches.push([]);
    stretches[stretches.length - 1].push(position);
  });
  return stretches;
}

export function findNearest(positions: Position[], x: number): number {
  return positions.reduce((best, position, i) => (Math.abs(position.x - x) < Math.abs(positions[best].x - x) ? i : best), 0);
}
