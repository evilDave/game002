import { EFFECT_KINDS, type EffectKind, type WheelEffectSettings } from '../config/effects';
import type { Random } from '../random';
import type { CarState, WheelState } from './car';
import { clamp } from './geometry';

/**
 * How much dust, smoke, stones and turf each wheel throws up, and where each particle starts and
 * which way it goes. Plain rules, so they can be tested; `render/effectsView.ts` draws them.
 */

/** One particle to make: where, on the ground (metres east and north), and its velocity (metres per second). */
export interface EffectSpawn {
  kind: EffectKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** The part-particles each wheel still owes of each kind, carried from one step to the next. */
export interface EffectEmitter {
  /** By wheel, then by kind in the order of `EFFECT_KINDS`. */
  owed: number[][];
}

export function newEffectEmitter(): EffectEmitter {
  return { owed: [] };
}

/** How far into a range a value is, 0 at `start` to 1 at `full` and beyond. */
function ramp(value: number, start: number, full: number): number {
  if (full <= start) return value >= full ? 1 : 0;
  return clamp((value - start) / (full - start), 0, 1);
}

/** How hard a wheel is sliding for one kind of effect, 0 (not enough to make any) to 1 (the most). */
function slideAmount(wheel: WheelState, k: WheelEffectSettings): number {
  return ramp(wheel.slipMps, k.startSlipMps, k.fullSlipMps);
}

/**
 * Particles a second of each kind one wheel throws up, from the ground under it, how hard it
 * slides or spins, and the car's speed (metres per second).
 */
export function effectAmounts(
  wheel: WheelState,
  speedMps: number,
  kinds: Record<EffectKind, WheelEffectSettings>,
): Record<EffectKind, number> {
  const rate = (k: WheelEffectSettings) =>
    wheel.surface !== k.surface
      ? 0
      : k.rollRatePerS * ramp(speedMps, k.startSpeedMps, k.fullSpeedMps) +
        k.slipRatePerS * slideAmount(wheel, k);
  return {
    dust: rate(kinds.dust),
    smoke: rate(kinds.smoke),
    stones: rate(kinds.stones),
    turf: rate(kinds.turf),
  };
}

/**
 * Moves the wheels' effects on by dt seconds: the particles to make this step, with `share` of
 * the full number (fewer on phones). Each particle starts near its wheel and leaves with a share
 * of the car's velocity, thrown backwards off the tyre as hard as it slides, plus a little at
 * random.
 */
export function emitEffects(
  emitter: EffectEmitter,
  car: CarState,
  wheels: WheelState[],
  kinds: Record<EffectKind, WheelEffectSettings>,
  share: number,
  dt: number,
  random: Random,
): { emitter: EffectEmitter; spawns: EffectSpawn[] } {
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  const carVx = car.forwardSpeed * cos - car.sideSpeed * sin;
  const carVy = car.forwardSpeed * sin + car.sideSpeed * cos;
  const speed = Math.hypot(car.forwardSpeed, car.sideSpeed);
  // The tyres throw backwards when driving forwards, and forwards when reversing.
  const backwards = car.forwardSpeed < 0 ? 1 : -1;

  const spawns: EffectSpawn[] = [];
  const owed = wheels.map((wheel, w) => {
    const amounts = effectAmounts(wheel, speed, kinds);
    return EFFECT_KINDS.map((kind, i) => {
      const k = kinds[kind];
      let due = (emitter.owed[w]?.[i] ?? 0) + amounts[kind] * share * dt;
      const throwMps = k.throwMps * slideAmount(wheel, k) * backwards;
      while (due >= 1) {
        due -= 1;
        const [jx, jy] = inDisc(random, k.jitterM);
        const [sx, sy] = inDisc(random, k.spreadMps);
        spawns.push({
          kind,
          x: wheel.x + jx,
          y: wheel.y + jy,
          vx: carVx * k.carryShare + cos * throwMps + sx,
          vy: carVy * k.carryShare + sin * throwMps + sy,
        });
      }
      // With no more coming, a part-particle is let go, so the next slide does not start with one.
      return amounts[kind] > 0 ? due : 0;
    });
  });
  return { emitter: { owed }, spawns };
}

/** A random point in a disc of the given radius, evenly spread over its area. */
function inDisc(random: Random, radius: number): [number, number] {
  const r = radius * Math.sqrt(random());
  const angle = random() * 2 * Math.PI;
  return [r * Math.cos(angle), r * Math.sin(angle)];
}
