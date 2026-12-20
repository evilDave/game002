import { describe, expect, it } from 'vitest';
import { parseTrack } from '../level/parseTrack';
import { buildTrack } from './track';
import type { TrackConfig } from '../config/track';

const config: TrackConfig = {
  cellSizeM: 10,
  roadWidthM: 6,
  shoulderWidthM: 2,
  gateMarginM: 1,
  centrelineSpacingM: 1,
  gatePlacement: {
    cornerRadiusM: 100,
    minStraightM: 10,
    maxTurnDeg: 90,
    minGapM: 25,
    bendSpanM: 5,
  },
};

// A straight road west to east along row 1, through gravel ground on the right.
const text = `
..........
.a..B::::.
.....::C:.
..........
`;

describe('buildTrack', () => {
  const track = buildTrack(parseTrack(text), config);

  it('sizes the world from the grid', () => {
    expect(track.widthM).toBe(100);
    expect(track.heightM).toBe(40);
  });

  it('places the start on the first point, facing along the road', () => {
    expect(track.start.x).toBeCloseTo(15);
    expect(track.start.y).toBeCloseTo(25);
    expect(Math.abs(track.start.heading)).toBeLessThan(0.3);
  });

  it('keeps a gate at every uppercase point, the last being the finish', () => {
    expect(track.gates).toHaveLength(2);
    expect(track.gates[1].isFinish).toBe(true);
    expect(track.gates[0].isFinish).toBe(false);
  });

  it('puts gate posts either side of the road, clear of it', () => {
    const gate = track.gates[0];
    const width = Math.hypot(gate.b.x - gate.a.x, gate.b.y - gate.a.y);
    expect(width).toBeCloseTo(config.roadWidthM + 2 * config.gateMarginM);
    expect((gate.a.x + gate.b.x) / 2).toBeCloseTo(45);
  });

  it('reads tarmac on the road, gravel on its shoulder and grass beyond', () => {
    expect(track.surfaceAt(30, 25)).toBe('tarmac');
    expect(track.surfaceAt(30, 25 + 3 + 1)).toBe('gravel');
    expect(track.surfaceAt(30, 5)).toBe('grass');
  });

  it('reads gravel on open gravel ground, and a gravel road where the road crosses it', () => {
    expect(track.surfaceAt(85, 5 + 10)).toBe('gravel');
    expect(track.surfaceAt(65, 25)).toBe('gravel');
  });

  it('rounds the corners of gravel patches', () => {
    // A 3 × 3 gravel block whose north-west corner is at x = 20, y = 50 (cells are 10 m).
    const block = buildTrack(
      parseTrack('........\n.a......\n..:::...\n..:::...\n..:::...\n......B.\n........'),
      config,
    );
    expect(block.gravelAmount(21, 49)).toBeLessThan(0.5);
    expect(block.gravelAmount(21, 35)).toBeGreaterThan(0.5);
  });

  it('measures the distance to the road centre line', () => {
    const straight = buildTrack(parseTrack('.......\n.a...B.\n.......'), config);
    expect(straight.roadDistance(30, 15)).toBeCloseTo(0);
    expect(straight.roadDistance(30, 18)).toBeCloseTo(3);
    expect(straight.roadDistance(30, 19.9)).toBeCloseTo(4.9);
  });

  it('gives a key that changes when the track text changes', () => {
    const other = buildTrack(parseTrack(text.replace('a..', 'a.:')), config);
    expect(other.key).not.toBe(track.key);
    expect(buildTrack(parseTrack(text), config).key).toBe(track.key);
  });

  it('keeps the key when only the gates change, so records carry over', () => {
    const fewerGates = buildTrack(parseTrack(text.replace('B', 'b')), config);
    expect(fewerGates.gates).toHaveLength(1);
    expect(fewerGates.key).toBe(track.key);
    const otherPlacement = {
      ...config,
      gateMarginM: 2,
      gatePlacement: { ...config.gatePlacement, maxTurnDeg: 60 },
    };
    expect(buildTrack(parseTrack(text), otherPlacement).key).toBe(track.key);
  });

  it('places gates by rule between the uppercase ones', () => {
    // East along row 2, a right-angle bend south, a long straight, and another bend west.
    const bends = buildTrack(
      parseTrack(`
............
.a....b.....
............
............
............
............
............
............
.D....c.....
............
`),
      config,
    );
    expect(bends.gates.length).toBeGreaterThan(1);
    expect(bends.gates[bends.gates.length - 1].isFinish).toBe(true);
    expect(bends.gates.slice(0, -1).every((g) => !g.isFinish)).toBe(true);
  });
});
