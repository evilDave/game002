import { describe, expect, it } from 'vitest';
import { RACER_CONFIG } from './config';
import { buildLine, centreSolution, gateExcessM, knotValue } from './line';
import { loadStage } from './stage';

const stage = loadStage('test-straight');

describe('knotValue', () => {
  it('passes through each knot', () => {
    const values = [0, 2, -1, 3, 0.5];
    values.forEach((v, k) => expect(knotValue(values, k)).toBeCloseTo(v));
  });

  it('runs smoothly between knots, and holds the end values beyond them', () => {
    expect(knotValue([1, 1, 1, 1], 1.5)).toBeCloseTo(1);
    expect(knotValue([0, 0, 4, 4], 1.5)).toBeCloseTo(2);
    expect(knotValue([0, 2, 5], 9)).toBeCloseTo(5);
  });
});

describe('buildLine', () => {
  it('follows the centre line when every offset is 0, then runs on past the finish', () => {
    const line = buildLine(stage, centreSolution(stage));
    const centre = stage.track.centreline;
    expect(line.x).toHaveLength(centre.length + RACER_CONFIG.runOutM);
    centre.forEach((p, i) => {
      expect(line.x[i]).toBeCloseTo(p.x);
      expect(line.y[i]).toBeCloseTo(p.y);
    });
    const last = centre.length - 1;
    const beyond = line.s[line.s.length - 1] - line.s[last];
    expect(beyond).toBeCloseTo(RACER_CONFIG.runOutM);
  });

  it('moves the line to the left of the road by a positive offset', () => {
    const solution = { ...centreSolution(stage), offsetsM: new Array(stage.knotCount).fill(2) };
    const line = buildLine(stage, solution);
    stage.track.centreline.forEach((p, i) => {
      const n = stage.normals[i];
      expect((line.x[i] - p.x) * n.x + (line.y[i] - p.y) * n.y).toBeCloseTo(2);
    });
  });

  it('plans a lower speed through the bend than on the straight before it', () => {
    const line = buildLine(stage, centreSolution(stage, 1));
    const bend = line.v.indexOf(Math.min(...line.v));
    expect(bend).toBeGreaterThan(5);
    expect(line.v[bend]).toBeLessThan(line.v[2]);
  });

  it('plans full speed at both ends of the line, where the road runs straight', () => {
    const line = buildLine(stage, centreSolution(stage, 1));
    const top = RACER_CONFIG.maxPlannedSpeedMps;
    expect(line.v.slice(-RACER_CONFIG.runOutM)).toEqual(new Array(RACER_CONFIG.runOutM).fill(top));
    expect(line.v[0]).toBe(top);
  });

  it('keeps the handbrake off where its knots are below 0', () => {
    const line = buildLine(stage, centreSolution(stage));
    expect(line.hb.every((h) => h <= 0)).toBe(true);
  });
});

describe('gateExcessM', () => {
  it('is 0 for a line within the gate limit, and how far beyond it otherwise', () => {
    const within = new Array(stage.knotCount).fill(stage.gateLimitM - 0.5);
    expect(gateExcessM(stage, within)).toBe(0);
    const beyond = new Array(stage.knotCount).fill(-(stage.gateLimitM + 1));
    expect(gateExcessM(stage, beyond)).toBeCloseTo(stage.track.gates.length);
  });
});
