import { RUN_CONFIG } from '../../src/config/run';
import { Steering } from '../../src/input/steering';
import { createRandom } from '../../src/random';
import { startRun, stepRun } from '../../src/rules/run';
import { RACER_CONFIG, type FrameTiming } from './config';
import { makeDriver, type BotSettings, type Keys, type Line } from './driver';
import type { Stage } from './stage';

/** The car after one frame of an offline run, as the bot saw it. */
export interface TracePoint {
  /** Seconds since the start signal (negative in the countdown). */
  timeS: number;
  x: number;
  y: number;
  speedMps: number;
  /** The keys the bot chose after this frame. */
  keys: Keys;
  /** The gate to pass next. */
  nextGate: number;
}

export interface SimResult {
  /** The run's time, seconds, or null if it did not finish. */
  timeS: number | null;
  /** Gates passed. */
  gates: number;
  /** Share of the line the bot got along, 0 to 1. */
  progress: number;
  /** Every frame, when asked for. */
  trace: TracePoint[];
}

const NO_KEYS: Keys = {
  accelerate: false,
  brake: false,
  left: false,
  right: false,
  handbrake: false,
};

/**
 * Drives a line in an offline copy of the game, as `Game.frame` runs it: frames of the timing's
 * length, the arrow keys' steering moved on by the game's own `Steering`, then fixed physics steps
 * of the game's own rules. The bot sees the car after each frame, working out its speed from how
 * far it moved as the browser must, and its keys act from the next frame.
 */
export function simulate(
  stage: Stage,
  line: Line,
  bot: BotSettings,
  timing: FrameTiming,
  keepTrace = false,
): SimResult {
  const { track, settings } = stage;
  const car = settings.car;
  const driver = makeDriver(line, bot, car.cgToFrontAxleM + car.cgToRearAxleM);
  const steering = new Steering();
  const step = 1 / RUN_CONFIG.physicsStepsPerSecond;
  const random = createRandom(timing.seed);
  const trace: TracePoint[] = [];
  let run = startRun(track, settings);
  let keys = NO_KEYS;
  let accumulator = 0;
  let previous = run.car;
  let seen = { vx: 0, vy: 0, yaw: 0 };
  // The bot starts pressing keys just before the start signal, counted in physics steps as the
  // page counts them.
  let totalSteps = 0;
  const startSteps = Math.round(
    (settings.countdownSeconds - RACER_CONFIG.keysBeforeStartS) * RUN_CONFIG.physicsStepsPerSecond,
  );
  let clock = 0;
  while (clock < RACER_CONFIG.maxRunSeconds) {
    let frame = 1 / timing.fps;
    if (timing.jitter) frame *= 1 + (random() - 0.5) * 2 * timing.jitter;
    clock += frame;
    const dt = Math.min(frame, RUN_CONFIG.maxFrameSeconds);
    steering.keys(keys.left, keys.right, dt);
    const input = {
      accelerate: keys.accelerate,
      brake: keys.brake,
      handbrake: keys.handbrake,
      steer: steering.value,
    };
    accumulator += dt;
    let steps = 0;
    while (accumulator >= step) {
      accumulator -= step;
      run = stepRun(run, input, track, settings, step).run;
      steps++;
    }
    if (run.phase === 'finished') {
      return { timeS: run.finishTime, gates: run.nextGate, progress: 1, trace };
    }

    // As the page must: velocity from how far the car moved over the steps run, kept from the
    // last frame when no step ran.
    const now = run.car;
    if (steps > 0) {
      const seconds = steps * step;
      seen = {
        vx: (now.x - previous.x) / seconds,
        vy: (now.y - previous.y) / seconds,
        yaw: (now.heading - previous.heading) / seconds,
      };
      previous = now;
    }
    const { vx, vy, yaw } = seen;
    const forward = vx * Math.cos(now.heading) + vy * Math.sin(now.heading);
    const maxAngle = car.maxSteerAngleRad / (1 + Math.abs(forward) / car.steerHalvingSpeedMps);
    totalSteps += steps;
    if (totalSteps >= startSteps) {
      keys = driver.decide({
        x: now.x,
        y: now.y,
        heading: now.heading,
        vx,
        vy,
        yaw,
        keySteer: steering.value,
        maxAngle,
      });
    }
    if (keepTrace) {
      trace.push({
        timeS: run.phase === 'running' ? run.elapsed : -run.countdownRemaining,
        x: now.x,
        y: now.y,
        speedMps: Math.hypot(vx, vy),
        keys,
        nextGate: run.nextGate,
      });
    }
    if (run.phase === 'running' && driver.index < line.x.length - 1) {
      const off = Math.hypot(line.x[driver.index] - now.x, line.y[driver.index] - now.y);
      if (off > RACER_CONFIG.offLineM) break;
    }
  }
  return {
    timeS: null,
    gates: run.nextGate,
    progress: driver.index / line.x.length,
    trace,
  };
}
