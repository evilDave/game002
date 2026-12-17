import { describe, expect, it } from 'vitest';
import { distanceToSegment, segmentCrossing, wrapAngle } from './geometry';

describe('segmentCrossing', () => {
  it('finds where a movement crosses a gate, as a share of the movement', () => {
    const t = segmentCrossing({ x: 0, y: -1 }, { x: 0, y: 3 }, { x: -2, y: 0 }, { x: 2, y: 0 });
    expect(t).toBeCloseTo(0.25);
  });

  it('gives null when the movement passes outside the gate posts', () => {
    expect(
      segmentCrossing({ x: 5, y: -1 }, { x: 5, y: 1 }, { x: -2, y: 0 }, { x: 2, y: 0 }),
    ).toBeNull();
  });

  it('gives null when the movement stops short of the gate', () => {
    expect(
      segmentCrossing({ x: 0, y: -2 }, { x: 0, y: -1 }, { x: -2, y: 0 }, { x: 2, y: 0 }),
    ).toBeNull();
  });

  it('gives null for parallel lines', () => {
    expect(
      segmentCrossing({ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
    ).toBeNull();
  });
});

describe('distanceToSegment', () => {
  it('measures to the nearest point along the segment', () => {
    expect(distanceToSegment({ x: 1, y: 2 }, { x: 0, y: 0 }, { x: 4, y: 0 })).toBeCloseTo(2);
  });

  it('measures to the nearer end beyond the segment', () => {
    expect(distanceToSegment({ x: 7, y: 4 }, { x: 0, y: 0 }, { x: 4, y: 0 })).toBeCloseTo(5);
  });
});

describe('wrapAngle', () => {
  it('keeps angles within a half turn either way', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI / 2 - 2 * Math.PI)).toBeCloseTo(-Math.PI / 2);
    expect(wrapAngle(0.5)).toBeCloseTo(0.5);
  });
});
