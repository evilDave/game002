import { createValueNoise } from './noise';

/**
 * The ground's light and dark patches, 0 to 1, about `patchSizeM` metres across. The pattern
 * repeats every `tileM` metres east-west and north-south, so the generated grass beyond the stage
 * can be one repeating tile that matches the stage's own grass without a seam.
 */
export function createPatches(
  seed: number,
  patchSizeM: number,
  tileM: number,
): (x: number, y: number) => number {
  const broadCells = Math.max(1, Math.round(tileM / patchSizeM));
  const broad = createValueNoise(seed, tileM / broadCells, broadCells);
  // A second, finer layer turned 45°, so the noise grid does not show as squares. Turned, a
  // tile's width is a diagonal step of tileM / √2 along each of the layer's own axes, so the
  // layer repeats every tileM / √2.
  const turnedTileM = tileM * Math.SQRT1_2;
  const fineCells = Math.max(1, Math.round(turnedTileM / (patchSizeM * 0.45)));
  const fine = createValueNoise(seed + 3, turnedTileM / fineCells, fineCells);
  return (x, y) => 0.65 * broad(x, y) + 0.35 * fine((x + y) * Math.SQRT1_2, (y - x) * Math.SQRT1_2);
}
