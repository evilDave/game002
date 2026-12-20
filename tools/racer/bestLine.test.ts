import { describe, expect, it } from 'vitest';
import { BEST_LINE_FORMAT, bestLineFile, drivenPath, unusableBecause } from './bestLine';
import { centreSolution } from './line';
import { scoreSolution } from './search';
import type { TracePoint } from './sim';
import { loadStage } from './stage';

const stage = loadStage('test-straight');
const solution = centreSolution(stage);
const file = bestLineFile(stage, solution, scoreSolution(stage, solution), new Date(0));

describe('a best-line file', () => {
  it('is for the stage and its track key, with the predicted time', () => {
    expect(file.format).toBe(BEST_LINE_FORMAT);
    expect(file.stage).toBe('test-straight');
    expect(file.trackKey).toBe(stage.track.key);
    expect(file.timeS).toBeGreaterThan(0);
    expect(unusableBecause(file, stage)).toBeNull();
  });

  it('is not used once the track key has changed, or its knots no longer fit', () => {
    expect(unusableBecause({ ...file, trackKey: 'old' }, stage)).toMatch(/track old/);
    const solution = { ...file.solution, offsetsM: [0, 0] };
    expect(unusableBecause({ ...file, solution }, stage)).toMatch(/knots/);
    expect(unusableBecause({ ...file, format: 0 as 1 }, stage)).toMatch(/format/);
  });

  it('keeps the path driven from the start signal to the finish', () => {
    const { path } = file;
    expect(path.timeS[0]).toBeGreaterThanOrEqual(0);
    const n = path.x.length;
    for (const column of Object.values(path)) expect(column).toHaveLength(n);
    expect(path.timeS.at(-1)!).toBeCloseTo(file.timesS[0]!, 1);
  });
});

describe('drivenPath', () => {
  const keys = { accelerate: true, brake: false, left: false, right: false, handbrake: false };
  const point = (timeS: number, x: number, brake = false): TracePoint => ({
    timeS,
    x,
    y: 0,
    speedMps: 10,
    keys: { ...keys, accelerate: !brake, brake },
    nextGate: 0,
  });

  it('keeps a point a metre or so, from the start signal', () => {
    const trace = [-0.1, 0, 0.1, 0.2, 0.3, 0.4].map((t) => point(t, Math.max(0, t) * 6));
    expect(drivenPath(trace).x).toEqual([0, 1.2, 2.4]);
  });

  it('keeps a point wherever the bot starts or stops braking', () => {
    const trace = [point(0, 0), point(0.01, 0.1, true), point(0.02, 0.2, true), point(0.03, 0.3)];
    const path = drivenPath(trace);
    expect(path.x).toEqual([0, 0.1, 0.3]);
    expect(path.brake).toEqual([0, 1, 0]);
    expect(path.accelerate).toEqual([1, 0, 1]);
  });
});
