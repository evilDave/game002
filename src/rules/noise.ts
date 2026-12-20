import { createRandom } from '../random';

/** Size of the table of random values the noise is made from, in grid cells each way. */
const TABLE_SIZE = 256;

/**
 * Smooth random patches: value noise on a grid `cellSize` metres apart, 0 to 1. The pattern
 * repeats every `repeatCells` cells (at most 256) each way.
 */
export function createValueNoise(
  seed: number,
  cellSize: number,
  repeatCells = TABLE_SIZE,
): (x: number, y: number) => number {
  const random = createRandom(seed);
  const values = Float32Array.from({ length: TABLE_SIZE * TABLE_SIZE }, () => random());
  const n = Math.max(1, Math.min(TABLE_SIZE, Math.round(repeatCells)));
  const wrap = (i: number) => ((i % n) + n) % n;
  const at = (c: number, r: number) => values[wrap(r) * TABLE_SIZE + wrap(c)];
  return (x, y) => {
    const gx = x / cellSize;
    const gy = y / cellSize;
    const c = Math.floor(gx);
    const r = Math.floor(gy);
    const fx = smooth(gx - c);
    const fy = smooth(gy - r);
    const top = at(c, r) * (1 - fx) + at(c + 1, r) * fx;
    const bottom = at(c, r + 1) * (1 - fx) + at(c + 1, r + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  };
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}
