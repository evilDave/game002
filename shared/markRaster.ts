/**
 * Draws tyre marks into tiles of RGBA pixels (the layout of a canvas's `ImageData`). The game and
 * the server both use it, so a mark drawn live in the game looks exactly like the same mark added
 * to the shared picture on the server.
 *
 * Map coordinates are metres with y pointing north; pixel rows run from the north edge down.
 */

import type { ShareBytes, SurfaceMap } from './surfaceMap';

export interface MarkTilesOptions {
  widthM: number;
  heightM: number;
  pixelsPerMetre: number;
  /** Size of each square tile, pixels. */
  tileSizePx: number;
  /** Width of one tyre's mark, metres. */
  tyreWidthM: number;
}

/** A straight piece of mark between two points, metres. */
export interface MarkLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A rectangle of a tile that a drawing changed, in the tile's pixels. */
export interface ChangedArea {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Colour = readonly [number, number, number];

/**
 * How the track crew looks after the marks on tarmac and gravel. Grass has no most and is never
 * faded.
 */
export interface CrewSettings {
  /** Most opacity the marks on a tarmac pixel can reach, 0 to 1. */
  tarmacMostAlpha: number;
  /** Most opacity the marks on a gravel pixel can reach, 0 to 1. */
  gravelMostAlpha: number;
  /** Share of a tarmac pixel's mark opacity that each visit keeps, 0 to 1. */
  tarmacKeepShare: number;
  /** Share of a gravel pixel's mark opacity that each visit keeps, 0 to 1. */
  gravelKeepShare: number;
}

/** The track crew for a picture: where each surface is, and how it is looked after. */
export interface Crew {
  surfaces: SurfaceMap;
  /** Read at each mark and visit, so changes (from the dev menu) apply at once. */
  settings: CrewSettings;
}

/** A tile's pixels: red, green, blue and alpha bytes, row by row from the tile's top-left. */
export type Pixels = Uint8ClampedArray<ArrayBuffer>;

export class MarkTiles {
  readonly columns: number;
  readonly rows: number;
  private readonly tiles = new Map<number, Pixels>();
  private readonly mapWidthPx: number;
  private readonly mapHeightPx: number;

  /**
   * With a crew, each pixel's marks are kept within its surface's most, and `maintain` fades them
   * (the shared picture of every run). Without one, marks build up freely (the best and record
   * lines).
   */
  constructor(
    readonly options: MarkTilesOptions,
    private readonly crew?: Crew,
  ) {
    const { widthM, heightM, pixelsPerMetre, tileSizePx } = options;
    this.mapWidthPx = Math.ceil(widthM * pixelsPerMetre);
    this.mapHeightPx = Math.ceil(heightM * pixelsPerMetre);
    this.columns = Math.ceil(this.mapWidthPx / tileSizePx);
    this.rows = Math.ceil(this.mapHeightPx / tileSizePx);
  }

  get tileCount(): number {
    return this.columns * this.rows;
  }

  /** A tile's pixels, or undefined if nothing has been drawn on it. */
  pixels(index: number): Pixels | undefined {
    return this.tiles.get(index);
  }

  /** Replaces a tile's pixels (for example with a saved or downloaded tile). */
  setPixels(index: number, pixels: Pixels): void {
    this.tiles.set(index, pixels);
  }

  /** The tiles that have pixels. */
  drawnTiles(): IterableIterator<number> {
    return this.tiles.keys();
  }

  clear(): void {
    this.tiles.clear();
  }

  /** The tiles a mark may touch, by index, so they can be loaded before drawing. */
  tilesNear(line: MarkLine): number[] {
    const span = this.span(line);
    if (!span) return [];
    const size = this.options.tileSizePx;
    const indices: number[] = [];
    for (
      let row = Math.floor(span.top / size);
      row <= Math.floor((span.bottom - 1) / size);
      row++
    ) {
      for (
        let column = Math.floor(span.left / size);
        column <= Math.floor((span.right - 1) / size);
        column++
      ) {
        indices.push(row * this.columns + column);
      }
    }
    return indices;
  }

  /**
   * Draws one piece of mark: a band a tyre wide with square ends, its edges softened by how much
   * of each pixel it covers, laid over what is already there, as far as the crew allows. Returns
   * the areas it changed.
   */
  draw(line: MarkLine, colour: Colour, alpha: number): ChangedArea[] {
    const span = this.span(line);
    if (!span || alpha <= 0) return [];
    const { ax, ay, ux, uy, length, half, left, right, top, bottom } = span;
    const size = this.options.tileSizePx;

    const changed: ChangedArea[] = [];
    for (let row = Math.floor(top / size); row <= Math.floor((bottom - 1) / size); row++) {
      for (
        let column = Math.floor(left / size);
        column <= Math.floor((right - 1) / size);
        column++
      ) {
        const index = row * this.columns + column;
        const ox = column * size;
        const oy = row * size;
        const x0 = Math.max(left, ox);
        const x1 = Math.min(right, ox + size);
        const y0 = Math.max(top, oy);
        const y1 = Math.min(bottom, oy + size);
        let touched = false;
        let minX = x1;
        let maxX = x0;
        let minY = y1;
        let maxY = y0;
        let tile = this.tiles.get(index);
        const shares = this.crew?.surfaces.tile(index);
        for (let py = y0; py < y1; py++) {
          for (let px = x0; px < x1; px++) {
            const dx = px + 0.5 - ax;
            const dy = py + 0.5 - ay;
            const along = dx * ux + dy * uy;
            const side = Math.abs(dx * uy - dy * ux);
            const coverage =
              clamp01(half + 0.5 - side) * clamp01(Math.min(along, length - along) + 0.5);
            if (coverage <= 0) continue;
            if (!tile) {
              tile = new Uint8ClampedArray(size * size * 4);
              this.tiles.set(index, tile);
            }
            const offset = (py - oy) * size + (px - ox);
            const most = shares ? this.mostAt(shares, offset * 2) : 1;
            blend(tile, offset * 4, colour, alpha * coverage, most);
            touched = true;
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
        if (touched) {
          changed.push({
            index,
            x: minX - ox,
            y: minY - oy,
            width: maxX - minX + 1,
            height: maxY - minY + 1,
          });
        }
      }
    }
    return changed;
  }
  /**
   * The crew's visit, as many times over as `visits`: the marks on tarmac and gravel fade by the
   * share each visit keeps, rounded down so the faintest go in the end, and any pixel darker than
   * its surface's most is brought down to it. Grass is left alone, and so are the colours. Returns
   * the tiles it changed.
   */
  maintain(visits: number): number[] {
    if (!this.crew || visits <= 0) return [];
    const { tarmacKeepShare, gravelKeepShare } = this.crew.settings;
    const tarmacKeep = tarmacKeepShare ** visits;
    const gravelKeep = gravelKeepShare ** visits;
    const changed: number[] = [];
    for (const [index, tile] of this.tiles) {
      const shares = this.crew.surfaces.tile(index);
      if (!shares) continue;
      let touched = false;
      for (let offset = 0; offset < shares.length; offset += 2) {
        const tarmac = shares[offset];
        const gravel = shares[offset + 1];
        const a = offset * 2 + 3;
        if ((tarmac === 0 && gravel === 0) || tile[a] === 0) continue;
        const keep = 1 - (tarmac / 255) * (1 - tarmacKeep) - (gravel / 255) * (1 - gravelKeep);
        const most = Math.round(this.mostAt(shares, offset) * 255);
        const faded = Math.min(Math.floor(tile[a] * keep), most);
        if (faded !== tile[a]) {
          tile[a] = faded;
          touched = true;
        }
      }
      if (touched) changed.push(index);
    }
    return changed;
  }

  /** The most a pixel's marks can reach, 0 to 1, mixed from its surfaces. */
  private mostAt(shares: ShareBytes, offset: number): number {
    const { tarmacMostAlpha, gravelMostAlpha } = this.crew!.settings;
    return (
      1 -
      (shares[offset] / 255) * (1 - tarmacMostAlpha) -
      (shares[offset + 1] / 255) * (1 - gravelMostAlpha)
    );
  }

  /** Where a mark lies in pixels, and the pixels it may touch, clipped to the map. */
  private span(line: MarkLine) {
    const { pixelsPerMetre: ppm, heightM, tyreWidthM } = this.options;
    const ax = line.x1 * ppm;
    const ay = (heightM - line.y1) * ppm;
    const bx = line.x2 * ppm;
    const by = (heightM - line.y2) * ppm;
    const length = Math.hypot(bx - ax, by - ay);
    if (length === 0) return undefined;
    const half = (tyreWidthM * ppm) / 2;
    const reach = half + 1;
    const left = Math.max(0, Math.floor(Math.min(ax, bx) - reach));
    const right = Math.min(this.mapWidthPx, Math.ceil(Math.max(ax, bx) + reach));
    const top = Math.max(0, Math.floor(Math.min(ay, by) - reach));
    const bottom = Math.min(this.mapHeightPx, Math.ceil(Math.max(ay, by) + reach));
    if (left >= right || top >= bottom) return undefined;
    // The unit vector along the piece.
    const ux = (bx - ax) / length;
    const uy = (by - ay) / length;
    return { ax, ay, ux, uy, length, half, left, right, top, bottom };
  }
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

/**
 * Lays a colour of the given opacity over the pixel at `offset` ("source-over", unpremultiplied),
 * as far as `most`: a mark that would pass it goes in only as far as reaches it, and a pixel at or
 * past it is left alone.
 */
function blend(data: Pixels, offset: number, colour: Colour, alpha: number, most: number): void {
  const below = data[offset + 3] / 255;
  if (most < 1) {
    if (below >= most) return;
    if (alpha + below * (1 - alpha) > most) alpha = (most - below) / (1 - below);
  }
  const keep = below * (1 - alpha);
  const out = alpha + keep;
  data[offset] = Math.round((colour[0] * alpha + data[offset] * keep) / out);
  data[offset + 1] = Math.round((colour[1] * alpha + data[offset + 1] * keep) / out);
  data[offset + 2] = Math.round((colour[2] * alpha + data[offset + 2] * keep) / out);
  data[offset + 3] = Math.round(out * 255);
}
