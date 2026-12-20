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
// A straight road east, 15 m in from the south fence: start at a, gate B, finish C.
const track = buildTrack(parseTrack('.........\n.........\n.a..B..C.\n.........'), TRACK_CONFIG);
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

  it('stands a bollard at each gate post at every start', () => {
    const run = startRun(track, settings);
    expect(run.bollards).toHaveLength(track.gates.length * 2);
    expect(run.bollards.every((b) => b.phase === 'standing')).toBe(true);
    expect(run.bollards[0]).toMatchObject(track.gates[0].a);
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
});

describe('the fence round the grid', () => {
  const { bodyLengthM, bodyWidthM } = CAR_CONFIG;

  /** The car's body corners, metres east and north. */
  function corners(car: RunState['car']) {
    const cos = Math.cos(car.heading);
    const sin = Math.sin(car.heading);
    return [-1, 1].flatMap((along) =>
      [-1, 1].map((across) => {
        const a = (along * bodyLengthM) / 2;
        const b = (across * bodyWidthM) / 2;
        return { x: car.x + a * cos - b * sin, y: car.y + a * sin + b * cos };
      }),
    );
  }

  /** A running car on the grass at (x, y), heading `heading`, at `speed` metres a second. */
  function racing(x: number, y: number, heading: number, speed = 0): RunState {
    const run = advance(startRun(track, settings), NO_INPUT, 3.1).run;
    return { ...run, car: { ...run.car, x, y, heading, forwardSpeed: speed } };
  }

  it('stops the car with its body against the fence', () => {
    const run = advance(racing(40, 30, Math.PI / 2), full, 5).run;
    expect(run.car.y).toBeCloseTo(track.heightM - bodyLengthM / 2, 5);
    expect(run.car.forwardSpeed).toBeCloseTo(0, 1);
  });

  it('lets the car slide along the fence', () => {
    // Driven at 20 m/s into the north fence at a glancing angle, the car keeps going east along it.
    const start = racing(20, track.heightM - 4, Math.PI / 12, 20);
    const run = advance(start, full, 1).run;
    expect(run.car.x).toBeGreaterThan(start.car.x + 15);
    expect(Math.max(...corners(run.car).map((c) => c.y))).toBeCloseTo(track.heightM, 5);
  });

  it('never lets any corner of the car through, whichever way it is driven at the fence', () => {
    for (let i = 0; i < 16; i++) {
      const heading = (i / 16) * Math.PI * 2;
      let run = racing(track.widthM / 2, track.heightM / 2, heading, 30);
      for (let step = 0; step < 4 / dt; step++) {
        run = stepRun(run, { ...full, steer: 1 }, track, settings, dt).run;
        for (const c of corners(run.car)) {
          expect(c.x).toBeGreaterThanOrEqual(-1e-9);
          expect(c.x).toBeLessThanOrEqual(track.widthM + 1e-9);
          expect(c.y).toBeGreaterThanOrEqual(-1e-9);
          expect(c.y).toBeLessThanOrEqual(track.heightM + 1e-9);
        }
      }
    }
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

  it('throws aside a post’s bollard the car hits, and the car goes on as if it were not there', () => {
    const y = postY + halfTrack - 0.2;
    let run = rollingAt(y);
    let bare: RunState = { ...run, bollards: [] };
    const cleared: number[] = [];
    for (let i = 0; i < 120; i++) {
      const step = stepRun(run, NO_INPUT, wide, settings, dt);
      run = step.run;
      bare = stepRun(bare, NO_INPUT, wide, settings, dt).run;
      if (step.clearedGate !== null) cleared.push(step.clearedGate);
    }
    expect(cleared).toEqual([0]);
    expect(run.car).toEqual(bare.car);
    const hit = run.bollards.filter((b) => b.phase !== 'standing');
    expect(hit).toHaveLength(1);
    expect(hit[0].x).toBeGreaterThan(gate.a.x);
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
