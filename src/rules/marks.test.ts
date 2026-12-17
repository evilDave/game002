import { describe, expect, it } from 'vitest';
import { SURFACE_CONFIG } from '../config/surfaces';
import type { WheelState } from './car';
import { markAlpha, newMarkRecorder, recordMarks } from './marks';

const settings = { surfaces: SURFACE_CONFIG, segmentLengthM: 0.5, maxJumpM: 3 };
const wheelsAt = (x: number, slipMps = 0): WheelState[] =>
  [0, 1, 2, 3].map((i) => ({ x, y: i, surface: 'tarmac', slipMps }));

describe('recordMarks', () => {
  it('lays nothing until a wheel has travelled a segment length', () => {
    let { recorder, segments } = recordMarks(newMarkRecorder(), wheelsAt(0), settings);
    expect(segments).toHaveLength(0);
    ({ recorder, segments } = recordMarks(recorder, wheelsAt(0.3), settings));
    expect(segments).toHaveLength(0);
    ({ segments } = recordMarks(recorder, wheelsAt(0.6), settings));
    expect(segments).toHaveLength(4);
    expect(segments[0]).toMatchObject({ x1: 0, x2: 0.6, y1: 0, y2: 0 });
  });

  it('marks darker for the hardest slide since the last piece', () => {
    let { recorder } = recordMarks(newMarkRecorder(), wheelsAt(0), settings);
    ({ recorder } = recordMarks(recorder, wheelsAt(0.2, 4), settings));
    const { segments } = recordMarks(recorder, wheelsAt(0.6, 0), settings);
    expect(segments[0].alpha).toBeCloseTo(markAlpha(SURFACE_CONFIG.tarmac, 4));
    expect(segments[0].alpha).toBeGreaterThan(markAlpha(SURFACE_CONFIG.tarmac, 0));
  });

  it('starts a new mark after a jump instead of joining across it', () => {
    const { recorder } = recordMarks(newMarkRecorder(), wheelsAt(0), settings);
    const { segments } = recordMarks(recorder, wheelsAt(50), settings);
    expect(segments).toHaveLength(0);
  });
});

describe('markAlpha', () => {
  it('never goes past the surface maximum', () => {
    expect(markAlpha(SURFACE_CONFIG.tarmac, 1000)).toBe(SURFACE_CONFIG.tarmac.markMaxAlpha);
  });
});
