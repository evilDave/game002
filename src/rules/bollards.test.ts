import { describe, expect, it } from 'vitest';
import { BOLLARDS_CONFIG } from '../config/bollards';
import { CAR_CONFIG } from '../config/car';
import { carAtRest, type CarState } from './car';
import { standBollards, stepBollards, type Bollard } from './bollards';
import type { Gate } from './track';

const dt = 1 / 120;
const config = BOLLARDS_CONFIG;
const stage = { widthM: 400, heightM: 400 };
const radius = config.diameterM / 2;
// The car's body reaches this far ahead of its centre of mass (the body sits a little back).
const noseM =
  CAR_CONFIG.bodyLengthM / 2 - (CAR_CONFIG.cgToRearAxleM - CAR_CONFIG.cgToFrontAxleM) / 2;

const gate: Gate = { a: { x: 100, y: 103 }, b: { x: 100, y: 97 }, heading: 0, isFinish: false };

/** A car at (x, y) heading east at `speed` metres per second. */
function carEast(x: number, y: number, speed: number): CarState {
  return { ...carAtRest(x, y, 0), forwardSpeed: speed };
}

function step(bollards: Bollard[], car: CarState, at = stage): Bollard[] {
  return stepBollards(bollards, car, CAR_CONFIG, at, config, dt);
}

/** Steps a hit bollard on, with the car far away, until it rests or the time runs out. */
function settle(bollards: Bollard[], seconds = 30): { bollards: Bollard[]; seconds: number } {
  const away = carAtRest(0, 0, 0);
  let t = 0;
  while (t < seconds && bollards.some((b) => b.phase === 'flying' || b.phase === 'sliding')) {
    bollards = stepBollards(bollards, away, CAR_CONFIG, stage, config, dt);
    t += dt;
  }
  return { bollards, seconds: t };
}

/** A bollard on (100, 100), and a car heading east with its nose just touching it. */
function hitAt(speed: number, sideways = 0): Bollard {
  const [bollard] = standBollards([{ ...gate, a: { x: 100, y: 100 + sideways } }]);
  const car = carEast(100 - radius - noseM + 0.05, 100, speed);
  return step([bollard], car)[0];
}

describe('bollards', () => {
  it('stand one at each post of every gate', () => {
    const bollards = standBollards([gate, { ...gate, a: { x: 5, y: 6 }, b: { x: 7, y: 8 } }]);
    expect(bollards.map((b) => [b.x, b.y, b.phase])).toEqual([
      [100, 103, 'standing'],
      [100, 97, 'standing'],
      [5, 6, 'standing'],
      [7, 8, 'standing'],
    ]);
  });

  it('stay standing while the car is clear of them', () => {
    const bollards = standBollards([gate]);
    // Driving between the posts, with a gap either side of the body.
    expect(step(bollards, carEast(100, 100, 30))).toEqual(bollards);
    // Its nose just short of a post.
    expect(step(bollards, carEast(100 - radius - noseM - 0.05, 103, 30))).toEqual(bollards);
  });

  it('are missed by a corner of the car that passes just outside them', () => {
    const [bollard] = standBollards([{ ...gate, a: { x: 100, y: 100 } }]);
    // The body's front left corner sits just off the bollard's edge, diagonally.
    const corner = { x: noseM, y: CAR_CONFIG.bodyWidthM / 2 };
    const off = (radius + 0.05) / Math.SQRT2;
    const car = carEast(100 - corner.x - off, 100 - corner.y - off, 20);
    expect(step([bollard], car)[0].phase).toBe('standing');
    const touching = (radius - 0.05) / Math.SQRT2;
    const closer = carEast(100 - corner.x - touching, 100 - corner.y - touching, 20);
    expect(step([bollard], closer)[0].phase).toBe('flying');
  });

  it('are thrown along the car’s travel at about its speed, to the side they were on', () => {
    const left = hitAt(20, 0.5);
    expect(left.phase).toBe('flying');
    expect(Math.hypot(left.vx, left.vy)).toBeCloseTo(20 * config.launchSpeedShare, 5);
    expect(Math.atan2(left.vy, left.vx)).toBeCloseTo(config.deflectRad, 5);
    const right = hitAt(20, -0.5);
    expect(Math.atan2(right.vy, right.vx)).toBeCloseTo(-config.deflectRad, 5);
  });

  it('are pushed clear by a car that only nudges them', () => {
    const nudged = hitAt(0.2);
    expect(nudged.vx).toBeCloseTo(config.minLaunchSpeedMps, 5);
    expect(nudged.vy).toBeCloseTo(0, 5);
  });

  it('take the speed of the part of the car that hits them, when it is spinning', () => {
    const [bollard] = standBollards([{ ...gate, a: { x: 100, y: 100 } }]);
    // A car at rest but turning anticlockwise: its nose swings north into the bollard.
    const car = { ...carEast(100 - radius - noseM + 0.05, 100, 0), yawRate: 3 };
    const hit = step([bollard], car)[0];
    expect(hit.vy).toBeGreaterThan(config.minLaunchSpeedMps);
    expect(Math.abs(hit.vx)).toBeLessThan(hit.vy);
  });

  it('fly up and tumble, land lying on their side, then slide to a stop', () => {
    let bollards = [hitAt(20)];
    let highest = 0;
    let seenSliding = false;
    const away = carAtRest(0, 0, 0);
    for (let t = 0; t < 30 && bollards[0].phase !== 'resting'; t += dt) {
      bollards = stepBollards(bollards, away, CAR_CONFIG, stage, config, dt);
      const b = bollards[0];
      highest = Math.max(highest, b.lift);
      expect(b.lift).toBeGreaterThanOrEqual(0);
      if (b.phase === 'sliding') {
        if (!seenSliding) expect(Math.abs(Math.cos(b.tumble))).toBeLessThan(1e-9);
        seenSliding = true;
        expect(b.lift).toBe(0);
      }
    }
    const b = bollards[0];
    expect(highest).toBeGreaterThan(0.5);
    expect(seenSliding).toBe(true);
    expect(b.phase).toBe('resting');
    expect(Math.abs(Math.cos(b.tumble))).toBeLessThan(1e-9);
  });

  it('go as far as their flight and their slide take them', () => {
    const hit = hitAt(20);
    const speed = Math.hypot(hit.vx, hit.vy);
    const lift = Math.max(config.minLiftMps, speed * config.liftShare);
    const flight = (speed * 2 * lift) / config.gravityMps2;
    const slide = speed ** 2 / (2 * config.slideFriction * config.gravityMps2);
    const { bollards } = settle([hit]);
    const b = bollards[0];
    expect(Math.hypot(b.x - hit.x, b.y - hit.y)).toBeCloseTo(flight + slide, 0);
  });

  it('spin as they go, and stop spinning when they stop', () => {
    const hit = hitAt(20, 0.5);
    const { bollards } = settle([hit]);
    const b = bollards[0];
    const travelled = Math.hypot(b.x - hit.x, b.y - hit.y);
    expect(Math.abs(b.yaw - hit.yaw)).toBeCloseTo(travelled * config.spinRadPerM, 1);
  });

  it('never move again once they have come to rest, even when hit', () => {
    const { bollards } = settle([hitAt(20)]);
    const rested = bollards[0];
    const car = carEast(rested.x - noseM, rested.y, 30);
    expect(step(bollards, car)).toEqual(bollards);
  });

  it('are not hit again while flying', () => {
    const hit = hitAt(20);
    // The car keeps up with the bollard for a step: it carries on as it was thrown.
    const after = step([hit], carEast(hit.x - noseM, hit.y, 20))[0];
    expect(after.vx).toBe(hit.vx);
    expect(after.vy).toBe(hit.vy);
  });

  it('stop against the fence', () => {
    const small = { widthM: 110, heightM: 400 };
    const [bollard] = standBollards([{ ...gate, a: { x: 100, y: 100 } }]);
    let bollards = step([bollard], carEast(100 - radius - noseM + 0.05, 100, 30), small);
    const away = carAtRest(0, 0, 0);
    for (let t = 0; t < 30 && bollards[0].phase !== 'resting'; t += dt) {
      bollards = stepBollards(bollards, away, CAR_CONFIG, small, config, dt);
      expect(bollards[0].x).toBeLessThanOrEqual(small.widthM - config.heightM / 2);
    }
    expect(bollards[0].phase).toBe('resting');
  });

  it('take only the bollard hit, leaving the rest standing', () => {
    const bollards = standBollards([gate]);
    const car = carEast(100 - radius - noseM + 0.05, 103, 20);
    expect(step(bollards, car).map((b) => b.phase)).toEqual(['flying', 'standing']);
  });
});
