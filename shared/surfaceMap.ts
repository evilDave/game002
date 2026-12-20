/**
 * How much of each pixel of a track's tyre-mark picture is tarmac and how much gravel (the rest is
 * grass), kept as bytes in tiles laid out like the mark tiles (`MarkTiles`). The track crew's
 * limits on tyre marks are read from it. The game records it as the ground is painted; the server
 * works each tile out from the ground the first time it needs it. Both turn shares into bytes here,
 * so they hold exactly the same numbers.
 */

export interface SurfaceMapOptions {
  widthM: number;
  heightM: number;
  pixelsPerMetre: number;
  /** Size of each square tile, pixels: the same as the mark tiles'. */
  tileSizePx: number;
}

/** How much of a point is tarmac and how much gravel, 0 to 1 each; the rest is grass. */
export interface Shares {
  tarmac: number;
  gravel: number;
}

/** A tile's shares: tarmac then gravel, one byte each (0 to 255), pixel by pixel. */
export type ShareBytes = Uint8Array<ArrayBuffer>;

export class SurfaceMap {
  readonly columns: number;
  readonly rows: number;
  private readonly tiles = new Map<number, ShareBytes | null>();
  private readonly mapWidthPx: number;
  private readonly mapHeightPx: number;

  /**
   * With `sharesAt` (the ground at a point, metres), each tile is worked out when first asked
   * for; without it, the map holds only what is recorded.
   */
  constructor(
    readonly options: SurfaceMapOptions,
    private readonly sharesAt?: (x: number, y: number) => Shares,
  ) {
    const { widthM, heightM, pixelsPerMetre, tileSizePx } = options;
    this.mapWidthPx = Math.ceil(widthM * pixelsPerMetre);
    this.mapHeightPx = Math.ceil(heightM * pixelsPerMetre);
    this.columns = Math.ceil(this.mapWidthPx / tileSizePx);
    this.rows = Math.ceil(this.mapHeightPx / tileSizePx);
  }

  /** A tile's shares, or undefined where the tile is all grass. */
  tile(index: number): ShareBytes | undefined {
    if (!this.tiles.has(index) && this.sharesAt) this.tiles.set(index, this.bake(index));
    return this.tiles.get(index) ?? undefined;
  }

  /** The tarmac and gravel bytes of a pixel of a tile, by its place in the tile. */
  at(tile: ShareBytes, x: number, y: number): ShareBytes {
    const offset = (y * this.options.tileSizePx + x) * 2;
    return tile.subarray(offset, offset + 2);
  }

  /** Records the shares of one pixel of the whole map, counted from its north-west corner. */
  record(px: number, py: number, shares: Shares): void {
    const tarmac = toByte(shares.tarmac);
    const gravel = toByte(shares.gravel);
    const size = this.options.tileSizePx;
    const index = Math.floor(py / size) * this.columns + Math.floor(px / size);
    let tile = this.tiles.get(index);
    if (tarmac === 0 && gravel === 0) {
      // Known to be grass so far, so not worked out again when asked for.
      if (tile === undefined) this.tiles.set(index, null);
      return;
    }
    if (!tile) {
      tile = new Uint8Array(size * size * 2);
      this.tiles.set(index, tile);
    }
    const offset = ((py % size) * size + (px % size)) * 2;
    tile[offset] = tarmac;
    tile[offset + 1] = gravel;
  }

  private bake(index: number): ShareBytes | null {
    const { tileSizePx: size, pixelsPerMetre: ppm, heightM } = this.options;
    const ox = (index % this.columns) * size;
    const oy = Math.floor(index / this.columns) * size;
    let tile: ShareBytes | null = null;
    for (let py = oy; py < Math.min(oy + size, this.mapHeightPx); py++) {
      const y = heightM - (py + 0.5) / ppm;
      for (let px = ox; px < Math.min(ox + size, this.mapWidthPx); px++) {
        const shares = this.sharesAt!((px + 0.5) / ppm, y);
        const tarmac = toByte(shares.tarmac);
        const gravel = toByte(shares.gravel);
        if (tarmac === 0 && gravel === 0) continue;
        tile ??= new Uint8Array(size * size * 2);
        const offset = ((py - oy) * size + (px - ox)) * 2;
        tile[offset] = tarmac;
        tile[offset + 1] = gravel;
      }
    }
    return tile;
  }
}

function toByte(share: number): number {
  return Math.round(Math.max(0, Math.min(1, share)) * 255);
}
