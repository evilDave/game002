import { BOLLARDS_CONFIG } from '../config/bollards';
import type { CarConfig } from '../config/car';
import type { Surface, SurfaceSettings } from '../config/surfaces';
import {
  carAtRest,
  NO_INPUT,
  stepCar,
  wheelPositions,
  wheelsAtRest,
  type AxleReading,
  type CarInput,
  type CarState,
  type WheelState,
} from './car';
import { standBollards, stepBollards, type Bollard } from './bollards';
import { segmentCrossing } from './geometry';
import type { Gate, Track } from './track';

export type RunPhase = 'countdown' | 'running' | 'finished';

/** One timed attempt at the track. */
export interface RunState {
  phase: RunPhase;
  /** Seconds of countdown still to go. */
  countdownRemaining: number;
  /** Seconds since the start signal. */
  elapsed: number;
  /** Index of the gate to pass next; equals the number of gates once finished. */
  nextGate: number;
  /** The run's time, seconds, once finished. */
  finishTime: number | null;
  car: CarState;
  /** The gate posts' bollards: all standing at the start, each thrown aside if the car hits it. */
  bollards: Bollard[];
}

export interface RunSettings {
  car: CarConfig;
  surfaces: Record<Surface, SurfaceSettings>;
  countdownSeconds: number;
}

export interface RunStep {
  run: RunState;
  wheels: WheelState[];
  /** How the front and rear tyres used their grip this step; null while the car is held. */
  axles: { front: AxleReading; rear: AxleReading } | null;
  /** Index of a gate passed during this step, if one was. */
  clearedGate: number | null;
  /** When that gate was passed, seconds since the start signal (for its split time). */
  clearedAt: number | null;
}

export function startRun(track: Track, settings: RunSettings): RunState {
  return {
    phase: 'countdown',
    countdownRemaining: settings.countdownSeconds,
    elapsed: 0,
    nextGate: 0,
    finishTime: null,
    car: carAtRest(track.start.x, track.start.y, track.start.heading),
    bollards: standBollards(track.gates),
  };
}

/** The number to show during the countdown (3, 2, 1), or 0 once it is over. */
export function countdownNumber(run: RunState): number {
  return run.phase === 'countdown' ? Math.ceil(run.countdownRemaining) : 0;
}

/** Whether a finished time beats the best so far. */
export function isNewBest(time: number, best: number | null): boolean {
  return best === null || time < best;
}

export function stepRun(
  run: RunState,
  input: CarInput,
  track: Track,
  settings: RunSettings,
  dt: number,
): RunStep {
  let phase = run.phase;
  let countdownRemaining = run.countdownRemaining;
  let elapsed = run.elapsed;
  // Seconds of this step that come after the start signal.
  let movingTime = dt;

  if (phase === 'countdown') {
    countdownRemaining -= dt;
    if (countdownRemaining > 0) movingTime = 0;
    else {
      phase = 'running';
      movingTime = -countdownRemaining;
      countdownRemaining = 0;
    }
  }

  // The car is held during the countdown and stops itself once finished.
  const carInput: CarInput =
    run.phase === 'countdown' || phase === 'countdown'
      ? NO_INPUT
      : phase === 'finished'
        ? { ...NO_INPUT, handbrake: true, brake: false }
        : input;
  const world = { surfaceAt: track.surfaceAt, surfaces: settings.surfaces };
  const moved = movingTime > 0 ? stepCar(run.car, carInput, world, settings.car, movingTime) : null;
  const stepped = moved ?? { car: run.car, wheels: wheelsAtRest(run.car, world, settings.car) };
  const car = keepInsideFence(stepped.car, track, settings.car);
  // The car feels nothing from a bollard it hits: only the bollard moves.
  const bollards = stepBollards(run.bollards, car, settings.car, track, BOLLARDS_CONFIG, dt);

  let nextGate = run.nextGate;
  let finishTime = run.finishTime;
  let clearedGate: number | null = null;
  let clearedAt: number | null = null;
  if (phase === 'running') {
    const gate = track.gates[nextGate];
    const crossing = gate ? wheelCrossing(run.car, car, gate, settings.car) : null;
    if (crossing !== null) {
      clearedGate = nextGate;
      clearedAt = elapsed + movingTime * crossing;
      nextGate++;
      if (gate.isFinish) {
        phase = 'finished';
        finishTime = clearedAt;
      }
    }
    elapsed += movingTime;
  }

  return {
    run: { phase, countdownRemaining, elapsed, nextGate, finishTime, car, bollards },
    wheels: stepped.wheels,
    axles: moved && { front: moved.front, rear: moved.rear },
    clearedGate,
    clearedAt,
  };
}

/**
 * When in a step the first wheel crossed the line between a gate's posts, as a share (0 to 1) of
 * the step, or null if no wheel did. Any wheel counts, even with the car's centre outside a post.
 */
function wheelCrossing(
  before: CarState,
  after: CarState,
  gate: Gate,
  config: CarConfig,
): number | null {
  const from = wheelPositions(before, config);
  const to = wheelPositions(after, config);
  let first: number | null = null;
  from.forEach((wheel, i) => {
    const t = segmentCrossing(wheel, to[i], gate.a, gate.b);
    if (t !== null && (first === null || t < first)) first = t;
  });
  return first;
}

/**
 * A fence runs along the grid's outside edge: the car's body stops against it and slides along
 * it, losing only the speed it had into the fence.
 */
function keepInsideFence(car: CarState, track: Track, config: CarConfig): CarState {
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  const halfLength = config.bodyLengthM / 2;
  const halfWidth = config.bodyWidthM / 2;
  // How far the body reaches from its centre, east-west and north-south.
  const reachX = Math.abs(cos) * halfLength + Math.abs(sin) * halfWidth;
  const reachY = Math.abs(sin) * halfLength + Math.abs(cos) * halfWidth;
  const x = Math.max(reachX, Math.min(track.widthM - reachX, car.x));
  const y = Math.max(reachY, Math.min(track.heightM - reachY, car.y));
  if (x === car.x && y === car.y) return car;
  let worldVx = car.forwardSpeed * cos - car.sideSpeed * sin;
  let worldVy = car.forwardSpeed * sin + car.sideSpeed * cos;
  // Only the speed into the fence is lost.
  if (x < car.x) worldVx = Math.min(0, worldVx);
  if (x > car.x) worldVx = Math.max(0, worldVx);
  if (y < car.y) worldVy = Math.min(0, worldVy);
  if (y > car.y) worldVy = Math.max(0, worldVy);
  return {
    ...car,
    x,
    y,
    forwardSpeed: worldVx * cos + worldVy * sin,
    sideSpeed: -worldVx * sin + worldVy * cos,
  };
}
