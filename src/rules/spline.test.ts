import { describe, expect, it } from 'vitest';
import { sampleCurveThrough } from './spline';

const points = [
  { x: 0, y: 0 },
  { x: 20, y: 0 },
  { x: 30, y: 15 },
  { x: 20, y: 30 },
];

describe('sampleCurveThrough', () => {
  it('passes through every control point', () => {
    const curve = sampleCurveThrough(points, 1);
    points.forEach((p, i) => {
      const q = curve.points[curve.controlIndices[i]];
      expect(q.x).toBeCloseTo(p.x);
      expect(q.y).toBeCloseTo(p.y);
    });
  });

  it('starts and ends at the first and last control points', () => {
    const curve = sampleCurveThrough(points, 1);
    expect(curve.controlIndices[0]).toBe(0);
    expect(curve.controlIndices[3]).toBe(curve.points.length - 1);
  });

  it('spaces its points close to the spacing asked for', () => {
    const curve = sampleCurveThrough(points, 1);
    for (let i = 1; i < curve.points.length; i++) {
      const a = curve.points[i - 1];
      const b = curve.points[i];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(1.6);
    }
  });
});
