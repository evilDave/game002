/**
 * Several tiles in one answer: the track's tile version (Uint32), the tile count (Uint16), then
 * for each tile its index (Uint16), its length in bytes (Uint32) and its bytes. Little-endian.
 */

export interface BundledTile {
  index: number;
  data: Uint8Array;
}

export function packTileBundle(
  version: number,
  tiles: readonly BundledTile[],
): Uint8Array<ArrayBuffer> {
  const size = 6 + tiles.reduce((total, tile) => total + 6 + tile.data.byteLength, 0);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, version, true);
  view.setUint16(4, tiles.length, true);
  let at = 6;
  for (const tile of tiles) {
    view.setUint16(at, tile.index, true);
    view.setUint32(at + 2, tile.data.byteLength, true);
    bytes.set(tile.data, at + 6);
    at += 6 + tile.data.byteLength;
  }
  return bytes;
}

/** Unpacks what `packTileBundle` made. Throws if it is cut short. */
export function unpackTileBundle(bytes: Uint8Array): { version: number; tiles: BundledTile[] } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 6) throw new Error('Tile bundle is cut short');
  const version = view.getUint32(0, true);
  const count = view.getUint16(4, true);
  const tiles: BundledTile[] = [];
  let at = 6;
  for (let i = 0; i < count; i++) {
    if (at + 6 > bytes.byteLength) throw new Error('Tile bundle is cut short');
    const index = view.getUint16(at, true);
    const length = view.getUint32(at + 2, true);
    if (at + 6 + length > bytes.byteLength) throw new Error('Tile bundle is cut short');
    tiles.push({ index, data: bytes.slice(at + 6, at + 6 + length) });
    at += 6 + length;
  }
  return { version, tiles };
}
