import { describe, expect, test } from 'bun:test';
import { findNearest, getScaleTop, placePoints, splitAtGaps } from '../src/utils/drawChart';

const points = [{ at: 0, value: 0 }, { at: 15_000, value: 50 }, { at: 30_000, value: 100 }, { at: 150_000, value: 25 }];

describe('drawChart', () => {
  test('should end the scale on a round number that fits', () => {
    expect(getScaleTop(30, 100)).toBe(100);
    expect(getScaleTop(101, 100)).toBe(150);
    expect(getScaleTop(586, 100)).toBe(600);
    expect(getScaleTop(2100, 2048)).toBe(2500);
    expect(getScaleTop(0, 4)).toBe(4);
  });

  test('should place points by time and value', () => {
    expect(placePoints(points, 100)).toEqual([{ x: 0, y: 100 }, { x: 10, y: 50 }, { x: 20, y: 0 }, { x: 100, y: 75 }]);
  });

  test('should break the line while the server was off', () => {
    expect(splitAtGaps(points, placePoints(points, 100)).map((stretch) => stretch.length)).toEqual([3, 1]);
  });

  test('should find the point nearest to the pointer', () => {
    const positions = placePoints(points, 100);
    expect([-5, 14, 16, 90].map((x) => findNearest(positions, x))).toEqual([0, 1, 2, 3]);
  });
});
