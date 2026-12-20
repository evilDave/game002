import { describe, expect, it } from 'vitest';
import { createPatches } from './patches';

describe('createPatches', () => {
  const tileM = 102.4;
  const patches = createPatches(7, 3, tileM);
  const points = Array.from({ length: 50 }, (_, i) => ({ x: i * 7.3 - 120, y: i * 3.1 - 40 }));

  it('gives values from 0 to 1 that vary from place to place', () => {
    const values = points.map((p) => patches(p.x, p.y));
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.2);
  });

  it('repeats every tile east-west and north-south, so tiles of it meet without a seam', () => {
    for (const { x, y } of points) {
      expect(patches(x + tileM, y)).toBeCloseTo(patches(x, y), 9);
      expect(patches(x, y - tileM)).toBeCloseTo(patches(x, y), 9);
      expect(patches(x + 3 * tileM, y + 2 * tileM)).toBeCloseTo(patches(x, y), 9);
    }
  });
});
