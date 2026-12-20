import { describe, expect, it } from 'vitest';
import type { Vec2 } from './geometry';
import { kerbedPoints, stripeAt } from './kerbs';

const SETTINGS = { maxRadiusM: 40, extendM: 3 };

/** A road sampled every metre: `before` m straight east, an arc of `radius` turning left by
 * `turnDegrees`, then `after` m straight on. Returns the points and where the arc starts and ends. */
function road(before: number, radius: number, turnDegrees: number, after: number) {
  const points: Vec2[] = [];
  for (let s = 0; s < before; s++) points.push({ x: s, y: 0 });
  const arcStart = points.length;
  const turn = (turnDegrees * Math.PI) / 180;
  const arcLength = Math.round(radius * turn);
  for (let s = 0; s < arcLength; s++) {
    const a = (s / radius) as number;
    points.push({ x: before + radius * Math.sin(a), y: -radius * (1 - Math.cos(a)) });
  }
  const arcEnd = points.length;
  const end = { x: before + radius * Math.sin(turn), y: -radius * (1 - Math.cos(turn)) };
  for (let s = 0; s <= after; s++) {
    points.push({ x: end.x + s * Math.cos(turn), y: end.y - s * Math.sin(turn) });
  }
  return { points, arcStart, arcEnd };
}

describe('kerbedPoints', () => {
  it('puts no kerbs on a straight', () => {
    const { points } = road(60, 20, 0, 0);
    expect(kerbedPoints(points, SETTINGS).some(Boolean)).toBe(false);
  });

  it('puts no kerbs on a bend gentler than the most radius', () => {
    const { points } = road(30, 120, 30, 30);
    expect(kerbedPoints(points, SETTINGS).some(Boolean)).toBe(false);
  });

  it('kerbs a tight bend, a little past each end, and leaves the straights either side', () => {
    const { points, arcStart, arcEnd } = road(40, 20, 45, 40);
    const kerbed = kerbedPoints(points, SETTINGS);
    for (let i = arcStart; i < arcEnd; i++) expect(kerbed[i]).toBe(true);
    expect(kerbed[arcStart - 3]).toBe(true);
    expect(kerbed[arcEnd + 2]).toBe(true);
    expect(kerbed.slice(0, arcStart - 8).some(Boolean)).toBe(false);
    expect(kerbed.slice(arcEnd + 8).some(Boolean)).toBe(false);
  });

  it('kerbs a bend either way', () => {
    const { points } = road(40, 20, 45, 40);
    const mirrored = points.map((p) => ({ x: p.x, y: -p.y }));
    expect(kerbedPoints(mirrored, SETTINGS)).toEqual(kerbedPoints(points, SETTINGS));
  });
});

describe('stripeAt', () => {
  it('alternates red and white every stripe length along the road', () => {
    expect([0, 0.5, 1, 1.5, 2, 2.9, 3].map((s) => stripeAt(s, 1))).toEqual([
      'red',
      'red',
      'white',
      'white',
      'red',
      'red',
      'white',
    ]);
  });
});
