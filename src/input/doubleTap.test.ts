import { describe, expect, it } from 'vitest';
import { PAGE_ZOOM_CONFIG } from '../config/pageZoom';
import { DoubleTaps } from './doubleTap';

const c = PAGE_ZOOM_CONFIG;

/** A quick tap by finger `id` at (x, 0), landing at `at` milliseconds. */
function tap(taps: DoubleTaps, id: number, at: number, x = 0): boolean {
  taps.down(id, at);
  return taps.up(id, at + 50, x, 0);
}

describe('DoubleTaps', () => {
  it('counts two quick taps close together as a double tap', () => {
    const taps = new DoubleTaps();
    expect(tap(taps, 1, 0)).toBe(false);
    expect(tap(taps, 2, 50 + c.doubleTapMaxGapMs - 1, 30)).toBe(true);
  });

  it('does not count taps with too long between them', () => {
    const taps = new DoubleTaps();
    tap(taps, 1, 0);
    expect(tap(taps, 2, 50 + c.doubleTapMaxGapMs + 1)).toBe(false);
  });

  it('does not count taps too far apart', () => {
    const taps = new DoubleTaps();
    tap(taps, 1, 0);
    expect(tap(taps, 2, 100, c.doubleTapMaxDistancePx + 1)).toBe(false);
  });

  it('does not count a press held longer than a tap', () => {
    const taps = new DoubleTaps();
    taps.down(1, 0);
    taps.up(1, c.tapMaxMs + 1, 0, 0);
    expect(tap(taps, 2, c.tapMaxMs + 50)).toBe(false);
  });

  it('starts again after a double tap, so a triple tap counts once', () => {
    const taps = new DoubleTaps();
    tap(taps, 1, 0);
    expect(tap(taps, 2, 100)).toBe(true);
    expect(tap(taps, 3, 200)).toBe(false);
  });

  it('ignores a finger lifting that it never saw land', () => {
    const taps = new DoubleTaps();
    expect(taps.up(7, 10, 0, 0)).toBe(false);
  });
});
