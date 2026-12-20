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

  it('times each gate as the car crosses it, the finish at the finish time', () => {
    let run = startRun(track, settings);
    const times: number[] = [];
    for (let i = 0; i < 15 / dt; i++) {
      const before = run.elapsed;
      const step = stepRun(run, full, track, settings, dt);
      run = step.run;
      if (step.clearedAt !== null) {
        expect(step.clearedAt).toBeGreaterThan(before);
        expect(step.clearedAt).toBeLessThanOrEqual(run.elapsed);
        times.push(step.clearedAt);
      } else expect(step.clearedGate).toBeNull();
    }
    expect(times).toHaveLength(2);
    expect(times[1]).toBe(run.finishTime);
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

describe('passing a gate', () => {
  // A straight road east along the middle row: start at a, gate B at x = 45, finish C.
  const wide = buildTrack(parseTrack('.........\n.a..B..C.\n.........'), TRACK_CONFIG);
  const gate = wide.gates[0];
  const postY = Math.max(gate.a.y, gate.b.y);
  const halfTrack = CAR_CONFIG.trackWidthM / 2;

  /** A run under way with the car rolling east at `y`, its front just short of the gate. */
  function rollingAt(y: number): RunState {
    const run = startRun(wide, settings);
    const car = { ...run.car, x: gate.a.x - 3, y, heading: 0, forwardSpeed: 15 };
    return { ...run, phase: 'running', countdownRemaining: 0, car };
  }

  function clearedRolling(run: RunState, seconds: number): number[] {
    const cleared: number[] = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      const step = stepRun(run, NO_INPUT, wide, settings, dt);
      run = step.run;
      if (step.clearedGate !== null) cleared.push(step.clearedGate);
    }
    return cleared;
  }

  it('counts a wheel crossing the line while the car’s centre passes outside a post', () => {
    const y = postY + halfTrack - 0.2;
    expect(clearedRolling(rollingAt(y), 1)).toEqual([0]);
  });

  it('does not count the car passing wholly outside a post', () => {
    const y = postY + halfTrack + 0.2;
    expect(clearedRolling(rollingAt(y), 1)).toEqual([]);
  });

  it('clears the gate when the front wheels reach the line, before the car’s centre does', () => {
    let run = rollingAt(wide.start.y);
    let clearedAt: number | null = null;
    for (let i = 0; i < 120 && clearedAt === null; i++) {
      const step = stepRun(run, NO_INPUT, wide, settings, dt);
      if (step.clearedGate !== null) clearedAt = run.car.x;
      run = step.run;
    }
    expect(clearedAt).not.toBeNull();
    expect(clearedAt!).toBeLessThan(gate.a.x - CAR_CONFIG.cgToFrontAxleM + 0.2);
  });
});

describe('isNewBest', () => {
  it('takes the first time, then only faster ones', () => {
    expect(isNewBest(60, null)).toBe(true);
    expect(isNewBest(59, 60)).toBe(true);
    expect(isNewBest(61, 60)).toBe(false);
  });
});
