/**
 * Draws tyre marks into tiles of RGBA pixels (the layout of a canvas's `ImageData`). The game and
 * the server both use it, so a mark drawn live in the game looks exactly like the same mark added
 * to the shared picture on the server.
 *
 * Map coordinates are metres with y pointing north; pixel rows run from the north edge down.
 */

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

/** A tile's pixels: red, green, blue and alpha bytes, row by row from the tile's top-left. */
export type Pixels = Uint8ClampedArray<ArrayBuffer>;

export class MarkTiles {
  readonly columns: number;
  readonly rows: number;
  private readonly tiles = new Map<number, Pixels>();
  private readonly mapWidthPx: number;
  private readonly mapHeightPx: number;

  constructor(readonly options: MarkTilesOptions) {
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

  /**
   * Draws one piece of mark: a band a tyre wide with square ends, its edges softened by how much
   * of each pixel it covers, laid over what is already there. Returns the areas it changed.
   */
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
            blend(tile, ((py - oy) * size + (px - ox)) * 4, colour, alpha * coverage);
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

/** Lays a colour of the given opacity over the pixel at `offset` ("source-over", unpremultiplied). */
function blend(data: Pixels, offset: number, colour: Colour, alpha: number): void {
  const below = data[offset + 3] / 255;
  const keep = below * (1 - alpha);
  const out = alpha + keep;
  data[offset] = Math.round((colour[0] * alpha + data[offset] * keep) / out);
  data[offset + 1] = Math.round((colour[1] * alpha + data[offset + 1] * keep) / out);
  data[offset + 2] = Math.round((colour[2] * alpha + data[offset + 2] * keep) / out);
  data[offset + 3] = Math.round(out * 255);
}
