import { createRandom } from '../random';

/** Smooth random patches: value noise on a grid `cellSize` metres apart, 0 to 1. */
export function createValueNoise(seed: number, cellSize: number): (x: number, y: number) => number {
  const random = createRandom(seed);
  const size = 256;
  const values = Float32Array.from({ length: size * size }, () => random());
  const at = (c: number, r: number) => values[(r & (size - 1)) * size + (c & (size - 1))];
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
