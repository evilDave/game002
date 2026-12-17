import { describe, expect, it } from 'vitest';
import type { MarkSegment } from '../src/rules/marks';
import { packSegments, unpackSegments } from './segmentCodec';

/** A wheel's trail of `count` pieces of 0.35 m heading east from (x, y), getting darker. */
function trail(x: number, y: number, count: number, surface: MarkSegment['surface'] = 'tarmac') {
  const segments: MarkSegment[] = [];
  for (let i = 0; i < count; i++) {
    segments.push({
      x1: x + i * 0.35,
      y1: y + Math.sin(i) * 0.1,
      x2: x + (i + 1) * 0.35,
      y2: y + Math.sin(i + 1) * 0.1,
      alpha: (i % 10) / 10,
      surface,
    });
  }
  return segments;
}

/** Interleaves several trails the way the game lays them: one piece from each wheel in turn. */
function interleave(...trails: MarkSegment[][]): MarkSegment[] {
  const out: MarkSegment[] = [];
  for (let i = 0; i < Math.max(...trails.map((t) => t.length)); i++) {
    for (const t of trails) if (t[i]) out.push(t[i]);
  }
  return out;
}

function expectClose(actual: MarkSegment[], expected: MarkSegment[]) {
  expect(actual).toHaveLength(expected.length);
  const byStart = (a: MarkSegment, b: MarkSegment) => a.x1 - b.x1 || a.y1 - b.y1;
  const sortedActual = [...actual].sort(byStart);
  const sortedExpected = [...expected].sort(byStart);
  sortedExpected.forEach((e, i) => {
    const a = sortedActual[i];
    // Points to within 1 cm, darkness to within one of 64 levels.
    for (const key of ['x1', 'y1', 'x2', 'y2'] as const) {
      expect(Math.abs(a[key] - e[key])).toBeLessThan(0.01);
    }
    expect(Math.abs(a.alpha - e.alpha)).toBeLessThanOrEqual(1 / 126 + 1e-9);
    expect(a.surface).toBe(e.surface);
  });
}

describe('packSegments', () => {
  it('packs nothing into nothing', () => {
    expect(unpackSegments(packSegments([]))).toEqual([]);
  });

  it('gives back the same pieces, to within a centimetre', () => {
    const segments = trail(10, 20, 50);
    expectClose(unpackSegments(packSegments(segments)), segments);
  });

  it('keeps each piece joined to the last, as it was laid', () => {
    const out = unpackSegments(packSegments(trail(10, 20, 50)));
    for (let i = 1; i < out.length; i++) {
      expect(out[i].x1).toBe(out[i - 1].x2);
      expect(out[i].y1).toBe(out[i - 1].y2);
    }
  });

  it('does not let rounding build up along a long trail', () => {
    const segments = trail(0.123, 0.456, 3000);
    const out = unpackSegments(packSegments(segments));
    expect(Math.abs(out[2999].x2 - segments[2999].x2)).toBeLessThan(0.006);
  });

  it('takes 5 bytes a piece for four wheels laid together', () => {
    const segments = interleave(
      trail(10, 20, 100),
      trail(10, 21.5, 100, 'gravel'),
      trail(14, 20, 100),
      trail(14, 21.5, 100, 'grass'),
    );
    const packed = packSegments(segments);
    expectClose(unpackSegments(packed), segments);
    // Four chains, each a 10-byte start, then 5 bytes a piece.
    expect(packed.byteLength).toBe(4 * 10 + 400 * 5);
  });

  it('starts a new chain where a wheel jumps', () => {
    const segments = [...trail(10, 20, 5), ...trail(100, 150, 5)];
    expectClose(unpackSegments(packSegments(segments)), segments);
  });

  it('keeps every surface', () => {
    const segments = [
      ...trail(0, 0, 2, 'tarmac'),
      ...trail(0, 5, 2, 'gravel'),
      ...trail(0, 10, 2, 'grass'),
    ];
    expectClose(unpackSegments(packSegments(segments)), segments);
  });

  it('refuses packed data that is cut short', () => {
    const packed = packSegments(trail(10, 20, 10));
    expect(() => unpackSegments(packed.subarray(0, packed.byteLength - 2))).toThrow();
  });

  it('refuses a surface it does not know', () => {
    const packed = packSegments(trail(10, 20, 1));
    packed[10 + 4] = 0xff;
    expect(() => unpackSegments(packed)).toThrow();
  });
});
