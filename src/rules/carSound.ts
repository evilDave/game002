import type { AudioConfig, EngineSoundConfig } from '../config/audio';
import type { Surface } from '../config/surfaces';
import type { WheelState } from './car';
import { clamp } from './geometry';

/**
 * What the car sounds like, worked out from the car: an imagined engine with gears that exist only
 * in the sound (the handling has none), and the tyres on each surface. Plain rules, so they can be
 * tested; `audio/carSound.ts` plays them.
 */

/** The imagined engine. */
export interface EngineState {
  /** Gear, 1 (first) to the number of gears. Reverse uses first. */
  gear: number;
  /** Engine speed, revolutions per minute. */
  rpm: number;
}

/** What drives the imagined engine. */
export interface EngineInput {
  /** Road speed along the car, either way, metres per second. */
  speedMps: number;
  /** True while the throttle is down (the brake key when reversing). */
  throttle: boolean;
  /** True while racing; false in the countdown and after the finish, when the engine runs free. */
  inGear: boolean;
}

export function engineAtIdle(config: EngineSoundConfig): EngineState {
  return { gear: 1, rpm: config.idleRpm };
}

/** Engine speed for a road speed in a gear, revolutions per minute (not limited to the red line). */
export function roadRpm(speedMps: number, gear: number, config: EngineSoundConfig): number {
  return (Math.abs(speedMps) / config.gearTopSpeedsMps[gear - 1]) * config.redlineRpm;
}

/**
 * How far the engine runs ahead of the road speed with the throttle down, as if the clutch were
 * slipping, revolutions per minute: `pullAwayRpm` at a standstill, shrinking to nothing by
 * `pullAwayEndMps`, so pulling away sounds lively and the note climbs from the first moment.
 */
export function pullAwayRpm(speedMps: number, config: EngineSoundConfig): number {
  return config.pullAwayRpm * clamp(1 - Math.abs(speedMps) / config.pullAwayEndMps, 0, 1);
}

/** Moves the imagined engine on by dt seconds: picks the gear, then moves towards its speed. */
export function stepEngine(
  state: EngineState,
  input: EngineInput,
  config: EngineSoundConfig,
  dt: number,
): EngineState {
  const c = config;
  let gear = input.inGear ? state.gear : 1;
  if (input.inGear) {
    const top = c.gearTopSpeedsMps.length;
    while (gear < top && roadRpm(input.speedMps, gear, c) > c.shiftUpRpm) gear++;
    while (
      gear > 1 &&
      roadRpm(input.speedMps, gear, c) < c.shiftDownRpm &&
      roadRpm(input.speedMps, gear - 1, c) < c.shiftUpRpm
    ) {
      gear--;
    }
  }

  const road = roadRpm(input.speedMps, gear, c);
  const target = Math.min(
    c.redlineRpm,
    input.inGear
      ? Math.max(road + (input.throttle ? pullAwayRpm(input.speedMps, c) : 0), c.idleRpm)
      : input.throttle
        ? c.freeRevRpm
        : c.idleRpm,
  );
  const fallRate = input.inGear ? c.fallRpmPerS : c.neutralFallRpmPerS;
  const rpm =
    target > state.rpm
      ? Math.min(target, state.rpm + c.riseRpmPerS * dt)
      : Math.max(target, state.rpm - fallRate * dt);
  return { gear, rpm };
}

/** Where each sound should be now. Volumes are 0 to 1 before the overall volume. */
export interface SoundMix {
  engine: { hz: number; volume: number; filterHz: number };
  squeal: { volume: number; hz: number };
  gravel: { volume: number; rate: number };
  grass: { volume: number; filterHz: number };
}

/**
 * The sounds for the engine, whether the throttle is down, the car's road speed (metres per
 * second, any direction) and its four wheels.
 */
export function soundMix(
  engine: EngineState,
  throttle: boolean,
  speedMps: number,
  wheels: WheelState[],
  config: AudioConfig,
): SoundMix {
  const e = config.engine;
  const rev = clamp((engine.rpm - e.idleRpm) / (e.redlineRpm - e.idleRpm), 0, 1);
  const engineSound = {
    hz: (engine.rpm / 60) * e.pulsesPerRev,
    volume: e.volume * lerp(e.idleVolumeShare, 1, rev) * (throttle ? 1 : e.offThrottleVolumeShare),
    filterHz:
      lerp(e.filterIdleHz, e.filterRedlineHz, rev) * (throttle ? 1 : e.offThrottleFilterShare),
  };

  // Before the first physics step there are no wheels yet: no tyre sounds.
  const count = Math.max(1, wheels.length);
  const share = (surface: Surface) => wheels.filter((w) => w.surface === surface).length / count;
  // Moving off with the throttle down, every tyre sounds as if it slides at least this hard.
  const spin = throttle ? pullAwaySpinMps(speedMps, config.pullAwaySpin) : 0;
  // Sliding speed on a surface, averaged over all four wheels, so one wheel on it counts a quarter.
  const slip = (surface: Surface) =>
    wheels.reduce((sum, w) => sum + (w.surface === surface ? Math.max(w.slipMps, spin) : 0), 0) /
    count;

  const s = config.squeal;
  const squealAmount = clamp(
    (slip('tarmac') - s.startSlipMps) / (s.fullSlipMps - s.startSlipMps),
    0,
    1,
  );

  const g = config.gravel;
  const gravelVolume =
    share('gravel') * clamp(speedMps / g.fullSpeedMps, 0, 1) * g.rollVolume +
    clamp(slip('gravel') / g.fullSlipMps, 0, 1) * g.slideVolume;

  const r = config.grass;
  const grassVolume =
    share('grass') * clamp(speedMps / r.fullSpeedMps, 0, 1) * r.rollVolume +
    clamp(slip('grass') / r.fullSlipMps, 0, 1) * r.slideVolume;

  return {
    engine: engineSound,
    squeal: { volume: squealAmount * s.volume, hz: lerp(s.startHz, s.fullHz, squealAmount) },
    gravel: { volume: gravelVolume, rate: g.baseRate + g.ratePerMps * speedMps },
    grass: { volume: grassVolume, filterHz: r.filterHz + r.filterHzPerMps * speedMps },
  };
}

/**
 * How hard the tyres sound as if they slide as the car moves off, metres per second: strongest as
 * it starts to move, gone by `endMps`, and nothing at a standstill.
 */
function pullAwaySpinMps(speedMps: number, config: AudioConfig['pullAwaySpin']): number {
  if (speedMps < config.startMps) return 0;
  return config.slipMps * clamp(1 - speedMps / config.endMps, 0, 1);
}

function lerp(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}
