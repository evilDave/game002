import type { BollardsConfig } from '../config/bollards';
import type { CarConfig } from '../config/car';
import type { CarState } from './car';
import type { Gate } from './track';

/**
 * Standing at its gate; thrown into the air by the car; sliding along the ground on its side; or
 * come to rest, where it lies for the rest of the run.
 */
export type BollardPhase = 'standing' | 'flying' | 'sliding' | 'resting';

/**
 * One of the yellow plastic bollards that mark a gate's posts. The car feels nothing when it hits
 * one: only the bollard moves. Once knocked it is never hit again in that run.
 */
export interface Bollard {
  phase: BollardPhase;
  /** Position of its middle on the ground, metres east and north. */
  x: number;
  y: number;
  /** Height of its lowest point above the ground, metres. */
  lift: number;
  /** Speed along the ground, metres per second east and north. */
  vx: number;
  vy: number;
  /** Upward speed it was thrown with, metres per second. */
  launchLift: number;
  /** Seconds since it was thrown, while flying. */
  airTime: number;
  /** Seconds it spends in the air, from the throw to landing. */
  airDuration: number;
  /**
   * Turn about the upright, radians anticlockwise from east: the direction it tumbles towards,
   * and once lying on its side, the direction its top points.
   */
  yaw: number;
  /** Turn about the upright for each metre travelled, radians per metre, anticlockwise positive. */
  spinPerM: number;
  /** Turn end over end, radians: 0 standing, π/2 (and every π after) lying on its side. */
  tumble: number;
  /** Turn end over end while in the air, radians per second. */
  tumbleRate: number;
}

/** The stage, for its fence. */
export interface BollardStage {
  widthM: number;
  heightM: number;
}

/** A bollard standing at each post of every gate, as at the start of every run. */
export function standBollards(gates: readonly Gate[]): Bollard[] {
  return gates
    .flatMap((gate) => [gate.a, gate.b])
    .map(({ x, y }) => ({
      phase: 'standing',
      x,
      y,
      lift: 0,
      vx: 0,
      vy: 0,
      launchLift: 0,
      airTime: 0,
      airDuration: 0,
      yaw: 0,
      spinPerM: 0,
      tumble: 0,
      tumbleRate: 0,
    }));
}

/**
 * Moves the bollards on by `dt` seconds: throws any standing bollard the car's body now touches,
 * and carries on those already thrown. A run's car is never changed by them.
 */
export function stepBollards(
  bollards: readonly Bollard[],
  car: CarState,
  carConfig: CarConfig,
  stage: BollardStage,
  config: BollardsConfig,
  dt: number,
): Bollard[] {
  return bollards.map((b) => {
    switch (b.phase) {
      case 'standing':
        return touches(car, carConfig, b, config) ? launch(b, car, config) : b;
      case 'flying':
      case 'sliding':
        return move(b, stage, config, dt);
      case 'resting':
        return b;
    }
  });
}

/** Whether the car's body, a rectangle, overlaps the standing bollard, a circle seen from above. */
function touches(car: CarState, carConfig: CarConfig, b: Bollard, config: BollardsConfig): boolean {
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  // The body sits a little back from the centre of mass, as it is drawn.
  const back = (carConfig.cgToRearAxleM - carConfig.cgToFrontAxleM) / 2;
  const dx = b.x - (car.x - back * cos);
  const dy = b.y - (car.y - back * sin);
  // The bollard's middle in the body's own frame: along it, and across it.
  const along = dx * cos + dy * sin;
  const across = -dx * sin + dy * cos;
  const halfLength = carConfig.bodyLengthM / 2;
  const halfWidth = carConfig.bodyWidthM / 2;
  const nearAlong = along - Math.max(-halfLength, Math.min(halfLength, along));
  const nearAcross = across - Math.max(-halfWidth, Math.min(halfWidth, across));
  return Math.hypot(nearAlong, nearAcross) < config.diameterM / 2;
}

/**
 * Throws a bollard the car has hit: along the way the part of the car that hit it was moving, at
 * about that speed, turned a little to the side it was on, so the car does not run it down again.
 */
function launch(b: Bollard, car: CarState, config: BollardsConfig): Bollard {
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  const rx = b.x - car.x;
  const ry = b.y - car.y;
  // The car's speed where it hit: its own, plus its turning about its centre of mass.
  const hitVx = car.forwardSpeed * cos - car.sideSpeed * sin - car.yawRate * ry;
  const hitVy = car.forwardSpeed * sin + car.sideSpeed * cos + car.yawRate * rx;
  const hitSpeed = Math.hypot(hitVx, hitVy);
  let speed = hitSpeed * config.launchSpeedShare;
  let direction: number;
  // Which side of the hit's path the bollard was on: left positive, right negative.
  let side: number;
  if (speed < config.minLaunchSpeedMps) {
    // A nudge: pushed straight away from the car.
    speed = config.minLaunchSpeedMps;
    direction = Math.atan2(ry, rx);
    side = 0;
  } else {
    side = Math.sign(hitVx * ry - hitVy * rx);
    direction = Math.atan2(hitVy, hitVx) + side * config.deflectRad;
  }

  const launchLift = Math.max(config.minLiftMps, speed * config.liftShare);
  const airDuration = (2 * launchLift) / config.gravityMps2;
  return {
    ...b,
    phase: 'flying',
    vx: speed * Math.cos(direction),
    vy: speed * Math.sin(direction),
    launchLift,
    airTime: 0,
    airDuration,
    yaw: direction,
    spinPerM: (side || 1) * config.spinRadPerM,
    tumble: 0,
    tumbleRate: landingTumble(airDuration, config) / airDuration,
  };
}

/**
 * How far a bollard tumbles in the air: about its tumbling rate, rounded so it lands lying on its
 * side, at a quarter turn and some number of half turns.
 */
function landingTumble(airDuration: number, config: BollardsConfig): number {
  const halfTurns = Math.max(0, Math.round((config.tumbleRadPerS * airDuration) / Math.PI - 0.5));
  return Math.PI / 2 + halfTurns * Math.PI;
}

/** Carries a thrown bollard on through the air and along the ground. */
function move(b: Bollard, stage: BollardStage, config: BollardsConfig, dt: number): Bollard {
  let next = { ...b };
  let left = dt;
  if (next.phase === 'flying') {
    const t = Math.min(left, next.airDuration - next.airTime);
    next = travel(next, t, stage, config);
    next.airTime += t;
    left -= t;
    if (next.airTime >= next.airDuration) {
      next.phase = 'sliding';
      next.airTime = next.airDuration;
      next.lift = 0;
      next.tumble = landingTumble(next.airDuration, config);
    } else {
      const a = next.airTime;
      next.lift = next.launchLift * a - (config.gravityMps2 * a * a) / 2;
      next.tumble = next.tumbleRate * a;
    }
  }
  if (next.phase === 'sliding' && left > 0) {
    const speed = Math.hypot(next.vx, next.vy);
    const slowing = config.slideFriction * config.gravityMps2;
    // Friction slows it steadily, until it stops, perhaps partway through the step.
    const t = Math.min(left, speed / slowing);
    const after = speed - slowing * t;
    const share = speed > 0 ? after / speed : 0;
    const distance = ((speed + after) / 2) * t;
    next = travel(next, speed > 0 ? distance / speed : 0, stage, config);
    next.vx *= share;
    next.vy *= share;
    if (after < config.restSpeedMps) next = { ...next, phase: 'resting', vx: 0, vy: 0 };
  }
  return next;
}

/**
 * Moves a bollard along the ground at its speed for `t` seconds, spinning as it goes, and stops
 * it against the fence, losing only its speed into the fence.
 */
function travel(b: Bollard, t: number, stage: BollardStage, config: BollardsConfig): Bollard {
  const reach = Math.max(config.diameterM, config.heightM) / 2;
  const wantX = b.x + b.vx * t;
  const wantY = b.y + b.vy * t;
  const x = Math.max(reach, Math.min(stage.widthM - reach, wantX));
  const y = Math.max(reach, Math.min(stage.heightM - reach, wantY));
  return {
    ...b,
    x,
    y,
    vx: x === wantX ? b.vx : 0,
    vy: y === wantY ? b.vy : 0,
    yaw: b.yaw + b.spinPerM * Math.hypot(x - b.x, y - b.y),
  };
}
