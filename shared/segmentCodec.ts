import type { Surface } from '../src/config/surfaces';
import type { MarkSegment } from '../src/rules/marks';

/**
 * Packs tyre-mark pieces small enough to send to the server. Each wheel's marks form a chain, a
 * piece starting where the last ended, so a chain is kept as its start point and then, for each
 * piece, the step to its end in centimetres with its surface and darkness:
 *
 *   chain: x (Float32, metres), y (Float32), piece count (Uint16), then the pieces
 *   piece: step x (Int16, centimetres), step y (Int16), surface (2 bits) and darkness (6 bits)
 *
 * All little-endian. Each step is from the rounded previous point, so rounding never builds up.
 */

/** Surfaces by their number in packed data. Only ever add to the end. */
const SURFACES: readonly Surface[] = ['tarmac', 'gravel', 'grass'];
const CHAIN_BYTES = 10;
const PIECE_BYTES = 5;
const DARKNESS_LEVELS = 63;
const MAX_STEP_CM = 32767;
const MAX_PIECES = 65535;

interface Chain {
  startX: number;
  startY: number;
  /** The end of the chain as the receiver will see it (rounded). */
  x: number;
  y: number;
  pieces: number[];
}

export function packSegments(segments: readonly MarkSegment[]): Uint8Array<ArrayBuffer> {
  const chains: Chain[] = [];
  /** Open chains by where their last piece ended, exactly as laid. */
  const byEnd = new Map<string, Chain>();
  for (const s of segments) {
    const startKey = `${s.x1},${s.y1}`;
    let chain = byEnd.get(startKey);
    byEnd.delete(startKey);
    let stepX = chain ? Math.round((s.x2 - chain.x) * 100) : 0;
    let stepY = chain ? Math.round((s.y2 - chain.y) * 100) : 0;
    if (
      !chain ||
      chain.pieces.length / 3 >= MAX_PIECES ||
      Math.abs(stepX) > MAX_STEP_CM ||
      Math.abs(stepY) > MAX_STEP_CM
    ) {
      const startX = Math.fround(s.x1);
      const startY = Math.fround(s.y1);
      chain = { startX, startY, x: startX, y: startY, pieces: [] };
      chains.push(chain);
      stepX = Math.round((s.x2 - chain.x) * 100);
      stepY = Math.round((s.y2 - chain.y) * 100);
      if (Math.abs(stepX) > MAX_STEP_CM || Math.abs(stepY) > MAX_STEP_CM) {
        throw new Error('A mark piece is too long to pack');
      }
    }
    chain.x += stepX / 100;
    chain.y += stepY / 100;
    const surface = SURFACES.indexOf(s.surface);
    const darkness = Math.round(Math.min(1, Math.max(0, s.alpha)) * DARKNESS_LEVELS);
    chain.pieces.push(stepX, stepY, (surface << 6) | darkness);
    byEnd.set(`${s.x2},${s.y2}`, chain);
  }

  const size = chains.reduce(
    (total, c) => total + CHAIN_BYTES + (c.pieces.length / 3) * PIECE_BYTES,
    0,
  );
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const chain of chains) {
    view.setFloat32(at, chain.startX, true);
    view.setFloat32(at + 4, chain.startY, true);
    view.setUint16(at + 8, chain.pieces.length / 3, true);
    at += CHAIN_BYTES;
    for (let i = 0; i < chain.pieces.length; i += 3) {
      view.setInt16(at, chain.pieces[i], true);
      view.setInt16(at + 2, chain.pieces[i + 1], true);
      view.setUint8(at + 4, chain.pieces[i + 2]);
      at += PIECE_BYTES;
    }
  }
  return bytes;
}

/** Unpacks what `packSegments` made. Throws if the data is cut short or not understood. */
export function unpackSegments(bytes: Uint8Array): MarkSegment[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const segments: MarkSegment[] = [];
  let at = 0;
  while (at < bytes.byteLength) {
    if (at + CHAIN_BYTES > bytes.byteLength) throw new Error('Packed marks are cut short');
    let x = view.getFloat32(at, true);
    let y = view.getFloat32(at + 4, true);
    const count = view.getUint16(at + 8, true);
    at += CHAIN_BYTES;
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Packed marks are not a place');
    if (at + count * PIECE_BYTES > bytes.byteLength) throw new Error('Packed marks are cut short');
    for (let i = 0; i < count; i++) {
      const nextX = x + view.getInt16(at, true) / 100;
      const nextY = y + view.getInt16(at + 2, true) / 100;
      const packed = view.getUint8(at + 4);
      const surface = SURFACES[packed >> 6];
      if (!surface) throw new Error('Packed marks name an unknown surface');
      segments.push({
        x1: x,
        y1: y,
        x2: nextX,
        y2: nextY,
        alpha: (packed & DARKNESS_LEVELS) / DARKNESS_LEVELS,
        surface,
      });
      x = nextX;
      y = nextY;
      at += PIECE_BYTES;
    }
  }
  return segments;
}
