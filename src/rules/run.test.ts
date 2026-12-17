import { describe, expect, it } from 'vitest';
import { CAR_CONFIG } from '../config/car';
import { SURFACE_CONFIG } from '../config/surfaces';
import { TRACK_CONFIG } from '../config/track';
import { parseTrack } from '../level/parseTrack';
import { NO_INPUT, type CarInput } from './car';
import { countdownNumber, isNewBest, startRun, stepRun, type RunState } from './run';
import { buildTrack } from './track';

const dt = 1 / 120;
const settings = { car: CAR_CONFIG, surfaces: SURFACE_CONFIG, countdownSeconds: 3 };
// A straight road east: start at a, gate B, finish C.
const track = buildTrack(parseTrack('.a..B..C.'), TRACK_CONFIG);
const full: CarInput = { ...NO_INPUT, accelerate: true };

function advance(run: RunState, input: CarInput, seconds: number) {
  const cleared: number[] = [];
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    const step = stepRun(run, input, track, settings, dt);
    run = step.run;
    if (step.clearedGate !== null) cleared.push(step.clearedGate);
  }
  return { run, cleared };
}

describe('a run', () => {
  it('counts down 3, 2, 1 with the car held still', () => {
    let run = startRun(track, settings);
    expect(countdownNumber(run)).toBe(3);
    run = advance(run, full, 1.5).run;
    expect(countdownNumber(run)).toBe(2);
    expect(run.car.x).toBe(track.start.x);
    expect(run.elapsed).toBe(0);
  });

  it('starts the clock at the end of the countdown', () => {
    const run = advance(startRun(track, settings), full, 4).run;
    expect(run.phase).toBe('running');
    expect(run.elapsed).toBeCloseTo(1, 1);
    expect(run.car.x).toBeGreaterThan(track.start.x);
  });

  it('clears the gates in order and finishes with a time', () => {
    const { run, cleared } = advance(startRun(track, settings), full, 15);
    expect(cleared).toEqual([0, 1]);
    expect(run.phase).toBe('finished');
    expect(run.finishTime).toBeGreaterThan(1);
    expect(run.finishTime).toBeLessThan(run.elapsed);
  });

  it('does not finish while a gate is missed', () => {
    let run = advance(startRun(track, settings), NO_INPUT, 3.1).run;
    // Drive around gate B on the grass to the north, then back down to the finish.
    run = { ...run, car: { ...run.car, x: 40, y: 30 } };
    run = advance(run, full, 0.01).run;
    run = { ...run, car: { ...run.car, x: 60, y: 30, heading: -Math.PI / 2 } };
    const result = advance(run, full, 3);
    expect(result.cleared).toEqual([]);
    expect(result.run.phase).toBe('running');
  });

  it('keeps the car inside the map', () => {
    let run = advance(startRun(track, settings), NO_INPUT, 3.1).run;
    run = { ...run, car: { ...run.car, heading: Math.PI / 2 } };
    run = advance(run, full, 5).run;
    expect(run.car.y).toBeLessThanOrEqual(track.heightM);
  });
});

describe('isNewBest', () => {
  it('takes the first time, then only faster ones', () => {
    expect(isNewBest(60, null)).toBe(true);
    expect(isNewBest(59, 60)).toBe(true);
    expect(isNewBest(61, 60)).toBe(false);
  });
});
