import { describe, expect, it } from 'vitest';
import { SURFACE_CONFIG } from '../config/surfaces';
import { lineAlpha, ownLineStyle, type LineStyle } from './lines';
import type { MarkSegment } from './marks';

const record: LineStyle = { colour: [255, 200, 60], baseAlpha: 0.4, maxAlpha: 0.8 };
const best: LineStyle = { colour: [170, 190, 215], baseAlpha: 0.2, maxAlpha: 0.4 };
const piece = (alpha: number): MarkSegment => ({
  x1: 0,
  y1: 0,
  x2: 1,
  y2: 0,
  alpha,
  surface: 'tarmac',
});

describe('lineAlpha', () => {
  it('draws a rolling piece at the line’s base opacity', () => {
    expect(lineAlpha(record, piece(0), SURFACE_CONFIG)).toBe(0.4);
  });

  it('draws the hardest slide at the line’s most opacity', () => {
    const hardest = piece(SURFACE_CONFIG.tarmac.markMaxAlpha);
    expect(lineAlpha(record, hardest, SURFACE_CONFIG)).toBe(0.8);
    expect(lineAlpha(best, hardest, SURFACE_CONFIG)).toBe(0.4);
  });

  it('goes no further than the most opacity', () => {
    expect(lineAlpha(best, piece(5), SURFACE_CONFIG)).toBe(0.4);
  });
});

describe('ownLineStyle', () => {
  it('draws the player’s best in the record’s style when they hold the record', () => {
    expect(ownLineStyle(true, { record, best })).toBe(record);
  });

  it('draws it in its own style otherwise', () => {
    expect(ownLineStyle(false, { record, best })).toBe(best);
  });
});
