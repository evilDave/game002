import { describe, expect, it } from 'vitest';
import { clampLook, panLook, zoomLook, type LookLimits, type LookView } from './lookView';

const stage = { widthM: 260, heightM: 200 };
const wide = { widthPx: 1000, heightPx: 500 };
const tall = { widthPx: 400, heightPx: 800 };
const NORTH = Math.PI / 2;
const EAST = 0;

/** A home view near the stage's south-west corner, as at a start line. */
const home: LookView = { x: 35, y: 25, viewShortSideM: 50, heading: NORTH };
const limits = (h: LookView = home): LookLimits => ({ home: h, stageMarginM: 10 });

describe('clampLook', () => {
  it('leaves the home view exactly as it is, even where it shows past the stage', () => {
    // 100 m wide around x = 35 reaches 15 m west of the stage, past its 10 m margin.
    expect(clampLook(home, stage, wide, limits())).toEqual(home);
  });

  it('zooms in no further than the home view', () => {
    const view = clampLook({ ...home, viewShortSideM: 10 }, stage, wide, limits());
    expect(view.viewShortSideM).toBe(50);
  });

  it('zooms out no further than the whole stage and its margin', () => {
    // North up on a wide screen: 220 m tall over 500 px.
    const view = clampLook({ ...home, viewShortSideM: 900 }, stage, wide, limits());
    expect(view.viewShortSideM).toBeCloseTo(220);
  });

  it('fits the whole stage across an upright screen', () => {
    const view = clampLook({ ...home, viewShortSideM: 900 }, stage, tall, limits());
    expect(view.viewShortSideM).toBeCloseTo(280);
  });

  it('fits the whole stage turned with the view', () => {
    // East up: the stage's 280 m (with margins) runs up the screen, 220 m across.
    const eastHome = { ...home, heading: EAST };
    const view = clampLook({ ...eastHome, viewShortSideM: 900 }, stage, wide, limits(eastHome));
    // 280 m up a 500 px tall screen needs 280 m across the shorter side.
    expect(view.viewShortSideM).toBeCloseTo(280);
  });

  it('keeps the view within the stage, its margin and the home view', () => {
    const view = clampLook({ ...home, x: 900, y: 900 }, stage, wide, limits());
    // 100 m wide and 50 m tall: the east edge stops 10 m past the stage's.
    expect(view.x).toBeCloseTo(270 - 50);
    expect(view.y).toBeCloseTo(210 - 25);
  });

  it('centres the stage on an axis the view is wider than', () => {
    const view = clampLook({ ...home, x: 0, y: 0, viewShortSideM: 220 }, stage, wide, limits());
    expect(view.x).toBeCloseTo(130);
    expect(view.y).toBeCloseTo(100);
  });
});

describe('panLook', () => {
  const start: LookView = { x: 130, y: 100, viewShortSideM: 50, heading: NORTH };

  it('moves the ground with the pointer: right and down drag the view west and north', () => {
    // 50 m over 500 px: 0.1 m a pixel.
    const view = panLook(start, 100, 50, stage, wide, limits(start));
    expect(view.x).toBeCloseTo(120);
    expect(view.y).toBeCloseTo(105);
    expect(view.viewShortSideM).toBe(50);
  });

  it('pans in the turned view: with east up, a drag down moves the view east', () => {
    const turned = { ...start, heading: EAST };
    const view = panLook(turned, 0, 50, stage, wide, limits(turned));
    expect(view.x).toBeCloseTo(135);
    expect(view.y).toBeCloseTo(100);
  });

  it('stops at the stage edges', () => {
    const view = panLook(start, -100000, 0, stage, wide, limits(start));
    expect(view.x).toBeCloseTo(270 - 50);
  });
});

describe('zoomLook', () => {
  const start: LookView = { x: 130, y: 100, viewShortSideM: 100, heading: NORTH };
  const closeHome = { ...start, viewShortSideM: 40 };

  it('scales the view by the factor about the screen centre', () => {
    const view = zoomLook(start, 0.5, { xPx: 0, yPx: 0 }, stage, wide, limits(closeHome));
    expect(view.viewShortSideM).toBe(50);
    expect(view.x).toBe(130);
    expect(view.y).toBe(100);
  });

  it('keeps the ground under the pointer where it is', () => {
    // 100 m over 500 px: 0.2 m a pixel, so 100 px right and 50 px up is (150, 110).
    const anchor = { xPx: 100, yPx: -50 };
    const view = zoomLook(start, 0.5, anchor, stage, wide, limits(closeHome));
    // At 0.1 m a pixel the same pixel is 10 m east of and 5 m north of the new centre.
    expect(view.x + 10).toBeCloseTo(150);
    expect(view.y + 5).toBeCloseTo(110);
  });

  it('zooms in no further than the home view', () => {
    const view = zoomLook(start, 0.01, { xPx: 0, yPx: 0 }, stage, wide, limits(closeHome));
    expect(view.viewShortSideM).toBe(40);
  });
});
