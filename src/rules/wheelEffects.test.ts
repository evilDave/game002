import { describe, expect, it } from 'vitest';
import { EFFECTS_CONFIG, type EffectKind, type WheelEffectSettings } from '../config/effects';
import type { Surface } from '../config/surfaces';
import { createRandom } from '../random';
import { carAtRest, type CarState, type WheelState } from './car';
import { effectAmounts, emitEffects, newEffectEmitter, type EffectSpawn } from './wheelEffects';

const kinds = EFFECTS_CONFIG.kinds;
const wheel = (surface: Surface, slipMps = 0, x = 0, y = 0): WheelState => ({
  x,
  y,
  surface,
  slipMps,
});

/** A car heading north at `speed` metres per second. */
const northAt = (speed: number): CarState => ({
  ...carAtRest(0, 0, Math.PI / 2),
  forwardSpeed: speed,
});

describe('effectAmounts', () => {
  it('makes no dust or anything else from a car standing on gravel', () => {
    const rates = effectAmounts(wheel('gravel'), 0, kinds);
    expect(Object.values(rates).every((r) => r === 0)).toBe(true);
  });

  it('makes more dust on gravel the faster the car rolls, up to its full speed', () => {
    const slow = effectAmounts(wheel('gravel'), 8, kinds).dust;
    const fast = effectAmounts(wheel('gravel'), 20, kinds).dust;
    const full = effectAmounts(wheel('gravel'), kinds.dust.fullSpeedMps, kinds).dust;
    const faster = effectAmounts(wheel('gravel'), kinds.dust.fullSpeedMps * 2, kinds).dust;
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(slow);
    expect(full).toBeCloseTo(kinds.dust.rollRatePerS);
    expect(faster).toBeCloseTo(full);
  });

  it('makes more dust and throws stones when a wheel slides or spins on gravel', () => {
    const rolling = effectAmounts(wheel('gravel'), 15, kinds);
    const sliding = effectAmounts(wheel('gravel', 6), 15, kinds);
    expect(rolling.stones).toBe(0);
    expect(sliding.stones).toBeGreaterThan(0);
    expect(sliding.dust).toBeGreaterThan(rolling.dust);
  });

  it('makes no dust, stones or turf on tarmac, and smoke only when sliding hard enough', () => {
    const rolling = effectAmounts(wheel('tarmac'), 30, kinds);
    const scrub = effectAmounts(wheel('tarmac', kinds.smoke.startSlipMps * 0.5), 30, kinds);
    const sliding = effectAmounts(wheel('tarmac', 8), 30, kinds);
    expect(rolling).toEqual({ dust: 0, smoke: 0, stones: 0, turf: 0 });
    expect(scrub.smoke).toBe(0);
    expect(sliding.smoke).toBeGreaterThan(0);
    expect(sliding.dust + sliding.stones + sliding.turf).toBe(0);
  });

  it('throws turf only from a wheel sliding or spinning on grass', () => {
    expect(effectAmounts(wheel('grass'), 20, kinds).turf).toBe(0);
    const sliding = effectAmounts(wheel('grass', 6), 20, kinds);
    expect(sliding.turf).toBeGreaterThan(0);
    expect(sliding.dust + sliding.smoke + sliding.stones).toBe(0);
  });

  it('makes the most from sliding at its full sliding speed, and no more beyond it', () => {
    const full = effectAmounts(wheel('tarmac', kinds.smoke.fullSlipMps), 10, kinds).smoke;
    const more = effectAmounts(wheel('tarmac', kinds.smoke.fullSlipMps * 3), 10, kinds).smoke;
    expect(full).toBeCloseTo(kinds.smoke.slipRatePerS);
    expect(more).toBeCloseTo(full);
  });
});

describe('emitEffects', () => {
  const fourWheels = (surface: Surface, slipMps = 0): WheelState[] =>
    [
      [-0.8, 1.3],
      [0.8, 1.3],
      [-0.8, -1.3],
      [0.8, -1.3],
    ].map(([x, y]) => wheel(surface, slipMps, x, y));

  function run(
    car: CarState,
    wheels: WheelState[],
    seconds: number,
    share = 1,
    dt = 1 / 120,
  ): EffectSpawn[] {
    const random = createRandom(7);
    let emitter = newEffectEmitter();
    const spawns: EffectSpawn[] = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      const step = emitEffects(emitter, car, wheels, kinds, share, dt, random);
      emitter = step.emitter;
      spawns.push(...step.spawns);
    }
    return spawns;
  }
  const count = (spawns: EffectSpawn[], kind: EffectKind) =>
    spawns.filter((s) => s.kind === kind).length;

  it('makes as many particles over time as the rates say, carrying the part-particles over', () => {
    const car = northAt(kinds.dust.fullSpeedMps);
    const spawns = run(car, fourWheels('gravel'), 2);
    // Each wheel may still owe part of a particle at the end.
    const expected = kinds.dust.rollRatePerS * 4 * 2;
    expect(count(spawns, 'dust')).toBeLessThanOrEqual(expected);
    expect(count(spawns, 'dust')).toBeGreaterThanOrEqual(expected - 4);
    expect(count(spawns, 'stones')).toBe(0);
  });

  it('makes fewer particles with a smaller share, as on a phone', () => {
    const car = northAt(kinds.dust.fullSpeedMps);
    const all = count(run(car, fourWheels('gravel'), 2, 1), 'dust');
    const half = count(run(car, fourWheels('gravel'), 2, 0.5), 'dust');
    expect(Math.abs(half - all / 2)).toBeLessThanOrEqual(4);
    expect(run(car, fourWheels('gravel'), 2, 0)).toEqual([]);
  });

  it('makes each particle near the wheel that threw it', () => {
    const car = northAt(20);
    const wheels = [wheel('tarmac', 0, 0, 0), wheel('gravel', 0, 10, 5)];
    const spawns = run(car, wheels, 1);
    expect(spawns.length).toBeGreaterThan(0);
    for (const s of spawns) {
      expect(Math.hypot(s.x - 10, s.y - 5)).toBeLessThanOrEqual(kinds.dust.jitterM + 1e-9);
    }
  });

  it('leaves dust behind the car, carried along with only a share of its speed', () => {
    const speed = 25;
    const spawns = run(northAt(speed), fourWheels('gravel'), 1);
    const dust = spawns.filter((s) => s.kind === 'dust');
    const meanVy = dust.reduce((sum, s) => sum + s.vy, 0) / dust.length;
    expect(meanVy).toBeCloseTo(speed * kinds.dust.carryShare, 0);
    for (const s of dust)
      expect(Math.hypot(s.vx, s.vy - meanVy)).toBeLessThan(2 * kinds.dust.spreadMps);
  });

  it('throws stones backwards off a spinning tyre, the opposite way to the car', () => {
    const car = northAt(2);
    const spawns = run(car, fourWheels('gravel', kinds.stones.fullSlipMps), 1);
    const stones = spawns.filter((s) => s.kind === 'stones');
    expect(stones.length).toBeGreaterThan(0);
    const meanVy = stones.reduce((sum, s) => sum + s.vy, 0) / stones.length;
    expect(meanVy).toBeLessThan(-kinds.stones.throwMps * 0.6);
  });

  it('throws stones forwards when reversing', () => {
    const car = northAt(-3);
    const spawns = run(car, fourWheels('gravel', kinds.stones.fullSlipMps), 1);
    const stones = spawns.filter((s) => s.kind === 'stones');
    const meanVy = stones.reduce((sum, s) => sum + s.vy, 0) / stones.length;
    expect(meanVy).toBeGreaterThan(kinds.stones.throwMps * 0.6);
  });

  it('makes the same particles from the same seed', () => {
    const car = northAt(20);
    expect(run(car, fourWheels('gravel', 5), 0.5)).toEqual(run(car, fourWheels('gravel', 5), 0.5));
  });

  it('takes each kind’s settings from the config it is given', () => {
    const none: WheelEffectSettings = { ...kinds.dust, rollRatePerS: 0, slipRatePerS: 0 };
    const quiet = { ...kinds, dust: none };
    const random = createRandom(1);
    const step = emitEffects(
      newEffectEmitter(),
      northAt(30),
      fourWheels('gravel'),
      quiet,
      1,
      1,
      random,
    );
    expect(step.spawns).toEqual([]);
  });
});
