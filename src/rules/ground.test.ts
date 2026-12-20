import { describe, expect, it } from 'vitest';
import { TRACK_CONFIG, type TrackConfig } from '../config/track';
import { parseTrack } from '../level/parseTrack';
import { createGroundSampler, surfaceShares, type GroundSettings } from './ground';
import { buildTrack } from './track';

const config: TrackConfig = {
  cellSizeM: 10,
  roadWidthM: 6,
  shoulderWidthM: 2,
  gateMarginM: 1,
  centrelineSpacingM: 1,
  gatePlacement: TRACK_CONFIG.gatePlacement,
};

const settings: GroundSettings = {
  seed: 7,
  patchSizeM: 3,
  grassTileM: 102.4,
  edgeBlendM: 0.4,
  edgeWanderM: 0.35,
};

// A straight road west to east along row 2 (y = 35 m), through gravel ground at the east end.
const text = `
...............
...............
.a.....B..:::C.
.........::::..
...............
...............
`;

describe('the ground sampler', () => {
  const track = buildTrack(parseTrack(text), config);
  const sample = createGroundSampler(track, settings);
  const shares = (x: number, y: number) => surfaceShares(sample(x, y));

  it('gives all tarmac on the middle of the road', () => {
    expect(shares(40, 35)).toEqual({ tarmac: 1, gravel: 0 });
  });

  it('gives all grass far from the road and the gravel', () => {
    expect(shares(40, 10)).toEqual({ tarmac: 0, gravel: 0 });
  });

  it('gives all gravel on the shoulder', () => {
    // The road is 6 m wide, so its edge is 3 m from the middle; the shoulder runs to 5 m.
    expect(shares(40, 35 - 4)).toEqual({ tarmac: 0, gravel: 1 });
  });

  it('gives a gravel road where the road crosses gravel ground', () => {
    expect(shares(115, 35)).toEqual({ tarmac: 0, gravel: 1 });
  });

  it('mixes tarmac and gravel across the soft edge of the road', () => {
    const across = Array.from({ length: 41 }, (_, i) => shares(40, 31 + i * 0.05));
    const mixed = across.filter((s) => s.tarmac > 0.05 && s.tarmac < 0.95);
    expect(mixed.length).toBeGreaterThan(0);
    for (const s of mixed) expect(s.tarmac + s.gravel).toBeCloseTo(1, 6);
  });

  it('never gives more than the whole ground', () => {
    for (let x = 0; x < 130; x += 0.7) {
      for (let y = 0; y < 60; y += 0.7) {
        const s = shares(x, y);
        expect(s.tarmac).toBeGreaterThanOrEqual(0);
        expect(s.gravel).toBeGreaterThanOrEqual(0);
        expect(s.tarmac + s.gravel).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it('gives the same ground for the same seed', () => {
    const again = createGroundSampler(track, settings);
    expect(again(41.3, 32.7)).toEqual(sample(41.3, 32.7));
  });
});
