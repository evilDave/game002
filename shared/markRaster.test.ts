import { describe, expect, it } from 'vitest';
import { MarkTiles, type MarkTilesOptions } from './markRaster';

// A 20 × 10 m map at 10 pixels a metre: 200 × 100 pixels, in 64-pixel tiles (4 columns, 2 rows).
const options: MarkTilesOptions = {
  widthM: 20,
  heightM: 10,
  pixelsPerMetre: 10,
  tileSizePx: 64,
  tyreWidthM: 0.4,
};
const black = [0, 0, 0] as const;

/** The red, green, blue and alpha of the pixel at map pixel (x, y), or zeros if never drawn. */
function pixel(tiles: MarkTiles, x: number, y: number): number[] {
  const size = options.tileSizePx;
  const index = Math.floor(y / size) * tiles.columns + Math.floor(x / size);
  const data = tiles.pixels(index);
  if (!data) return [0, 0, 0, 0];
  const offset = ((y % size) * size + (x % size)) * 4;
  return [...data.slice(offset, offset + 4)];
}

/** Draws a horizontal mark from x1 to x2 metres at height y metres. */
function across(tiles: MarkTiles, x1: number, x2: number, y: number, alpha = 0.5) {
  return tiles.draw({ x1, y1: y, x2, y2: y }, [200, 100, 50], alpha);
}

describe('MarkTiles', () => {
  it('splits the map into tiles', () => {
    const tiles = new MarkTiles(options);
    expect(tiles.columns).toBe(4);
    expect(tiles.rows).toBe(2);
    expect(tiles.tileCount).toBe(8);
  });

  it('colours the pixels under a mark with its colour and darkness', () => {
    const tiles = new MarkTiles(options);
    // y = 5 m is pixel row 50 (counted down from the north edge); its centre is at 49.5..50.5.
    across(tiles, 2, 4, 5.0, 0.5);
    expect(pixel(tiles, 30, 49)).toEqual([200, 100, 50, 128]);
    expect(pixel(tiles, 30, 50)).toEqual([200, 100, 50, 128]);
  });

  it('counts y from the south, as the game does, with row 0 at the north edge', () => {
    const tiles = new MarkTiles(options);
    across(tiles, 2, 4, 9.5);
    expect(pixel(tiles, 30, 5)[3]).toBeGreaterThan(0);
    expect(pixel(tiles, 30, 95)[3]).toBe(0);
  });

  it('covers a band as wide as the tyre', () => {
    const tiles = new MarkTiles(options);
    // A 0.4 m tyre is 4 pixels wide: rows 48 to 51 around the line between rows 49 and 50.
    across(tiles, 2, 4, 5.0, 1);
    const column = [46, 47, 48, 49, 50, 51, 52, 53].map((y) => pixel(tiles, 30, y)[3]);
    expect(column).toEqual([0, 0, 255, 255, 255, 255, 0, 0]);
  });

  it('softens the edges of a band that does not line up with the pixels', () => {
    const tiles = new MarkTiles(options);
    // The line runs through the middle of row 50, so rows 48 and 52 are each half covered.
    across(tiles, 2, 4, 4.95, 1);
    const column = [47, 48, 49, 50, 51, 52, 53].map((y) => pixel(tiles, 30, y)[3]);
    [0, 128, 255, 255, 255, 128, 0].forEach((expected, i) =>
      expect(Math.abs(column[i] - expected)).toBeLessThanOrEqual(1),
    );
  });

  it('ends square at each end of the piece', () => {
    const tiles = new MarkTiles(options);
    // From x = 20 to 40 pixels.
    across(tiles, 2, 4, 5.0, 1);
    expect(pixel(tiles, 19, 50)[3]).toBe(0);
    expect(pixel(tiles, 20, 50)[3]).toBe(255);
    expect(pixel(tiles, 39, 50)[3]).toBe(255);
    expect(pixel(tiles, 40, 50)[3]).toBe(0);
  });

  it('lays later marks over earlier ones', () => {
    const tiles = new MarkTiles(options);
    across(tiles, 2, 4, 5.0, 0.5);
    across(tiles, 2, 4, 5.0, 0.5);
    // Two half-dark coats: 1 - 0.5 × 0.5 = 0.75, so about 191.
    expect(Math.abs(pixel(tiles, 30, 50)[3] - 191)).toBeLessThanOrEqual(1);
  });

  it('blends a mark of another colour over what is there', () => {
    const tiles = new MarkTiles(options);
    tiles.draw({ x1: 2, y1: 5, x2: 4, y2: 5 }, black, 1);
    tiles.draw({ x1: 2, y1: 5, x2: 4, y2: 5 }, [200, 100, 50], 0.5);
    expect(pixel(tiles, 30, 50)).toEqual([100, 50, 25, 255]);
  });

  it('draws a slanted mark along its line', () => {
    const tiles = new MarkTiles(options);
    tiles.draw({ x1: 2, y1: 8, x2: 8, y2: 2 }, black, 1);
    // Pixel (50, 50) lies on the line from (20, 20) to (80, 80); (50, 60) is well off it.
    expect(pixel(tiles, 50, 50)[3]).toBe(255);
    expect(pixel(tiles, 50, 60)[3]).toBe(0);
  });

  it('draws into every tile a mark crosses and says which areas changed', () => {
    const tiles = new MarkTiles(options);
    // From x = 50 to 80 pixels crosses the edge between tiles 0 and 1 at x = 64.
    const changed = across(tiles, 5, 8, 5.0);
    expect(changed.map((area) => area.index)).toEqual([0, 1]);
    expect(pixel(tiles, 60, 50)[3]).toBeGreaterThan(0);
    expect(pixel(tiles, 70, 50)[3]).toBeGreaterThan(0);
    // Each area holds every pixel the mark touched in that tile: rows 48 to 51.
    const [left, right] = changed;
    expect(left.x).toBeLessThanOrEqual(50);
    expect(left.x + left.width).toBe(64);
    expect(left.y).toBeLessThanOrEqual(48);
    expect(left.y + left.height).toBeGreaterThanOrEqual(52);
    expect(right.x).toBe(0);
    expect(right.x + right.width).toBeGreaterThanOrEqual(80 - 64);
  });

  it('makes no tile until something is drawn on it', () => {
    const tiles = new MarkTiles(options);
    across(tiles, 2, 4, 5.0);
    expect(tiles.pixels(0)).toBeDefined();
    expect(tiles.pixels(3)).toBeUndefined();
    expect([...tiles.drawnTiles()]).toEqual([0]);
  });

  it('ignores what falls off the map', () => {
    const tiles = new MarkTiles(options);
    expect(across(tiles, -5, -1, 5.0)).toEqual([]);
    const changed = across(tiles, 19.5, 25, 5.0);
    expect(changed.map((area) => area.index)).toEqual([3]);
  });

  it('ignores a mark of no length', () => {
    const tiles = new MarkTiles(options);
    expect(across(tiles, 3, 3, 5.0)).toEqual([]);
  });

  it('takes tile pixels from elsewhere and clears them', () => {
    const tiles = new MarkTiles(options);
    const data = new Uint8ClampedArray(64 * 64 * 4).fill(9);
    tiles.setPixels(2, data);
    expect(tiles.pixels(2)?.[0]).toBe(9);
    tiles.clear();
    expect(tiles.pixels(2)).toBeUndefined();
  });

  it('names the tiles a mark may touch before drawing it', () => {
    const tiles = new MarkTiles(options);
    expect(tiles.tilesNear({ x1: 5, y1: 5, x2: 8, y2: 5 })).toEqual([0, 1]);
    expect(tiles.tilesNear({ x1: 2, y1: 9, x2: 2, y2: 1 })).toEqual([0, 4]);
    expect(tiles.tilesNear({ x1: -5, y1: 5, x2: -1, y2: 5 })).toEqual([]);
  });
});
