import { describe, expect, it } from 'vitest';
import { SurfaceMap, type SurfaceMapOptions } from './surfaceMap';

// A 20 × 10 m map at 10 pixels a metre: 200 × 100 pixels, in 64-pixel tiles (4 columns, 2 rows).
const options: SurfaceMapOptions = { widthM: 20, heightM: 10, pixelsPerMetre: 10, tileSizePx: 64 };

/** Tarmac in the west half's north, gravel in a band south of it, a soft mix between. */
const sharesAt = (x: number, y: number) => ({
  tarmac: x < 10 && y > 6 ? 1 : x < 10 && y > 5 ? (y - 5) / 1 : 0,
  gravel: x < 10 && y <= 6 && y > 3 ? (y > 5 ? 1 - (y - 5) : 1) : 0,
});

describe('SurfaceMap', () => {
  it('works out a tile from the ground the first time it is asked for', () => {
    const map = new SurfaceMap(options, sharesAt);
    const tile = map.tile(0)!;
    // Pixel (10, 10) is at x = 1.05 m, y = 8.95 m: all tarmac.
    expect([...map.at(tile, 10, 10)]).toEqual([255, 0]);
    // Pixel (10, 45) is at y = 5.45 m: 45% tarmac, the rest gravel.
    expect([...map.at(tile, 10, 45)]).toEqual([Math.round(0.45 * 255), Math.round(0.55 * 255)]);
    expect(map.tile(0)).toBe(tile);
  });

  it('keeps no tile where the ground is all grass', () => {
    const map = new SurfaceMap(options, sharesAt);
    // Tile 3 covers x from 19.2 m: grass only.
    expect(map.tile(3)).toBeUndefined();
  });

  it('gives the same bytes recorded pixel by pixel as worked out per tile', () => {
    const baked = new SurfaceMap(options, sharesAt);
    const recorded = new SurfaceMap(options);
    for (let py = 0; py < 100; py++) {
      for (let px = 0; px < 200; px++) {
        const x = (px + 0.5) / 10;
        const y = 10 - (py + 0.5) / 10;
        recorded.record(px, py, sharesAt(x, y));
      }
    }
    for (let index = 0; index < 8; index++) {
      expect(recorded.tile(index)).toEqual(baked.tile(index));
    }
  });

  it('records nothing for grass, so all-grass tiles take no memory', () => {
    const map = new SurfaceMap(options);
    map.record(199, 99, { tarmac: 0, gravel: 0 });
    expect(map.tile(3 + 4)).toBeUndefined();
  });

  it('does not work out again a tile recorded as all grass', () => {
    let asked = 0;
    const map = new SurfaceMap(options, () => {
      asked++;
      return { tarmac: 1, gravel: 0 };
    });
    map.record(0, 0, { tarmac: 0, gravel: 0 });
    expect(map.tile(0)).toBeUndefined();
    expect(asked).toBe(0);
  });
});
