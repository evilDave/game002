import type { CarConfig } from '../config/car';
import type { Surface, SurfaceSettings } from '../config/surfaces';
import { clamp } from './geometry';

/** The car at one moment. Velocities are in the car's own frame. */
export interface CarState {
  /** Position of the centre of mass, metres east and north. */
  x: number;
  y: number;
  /** Direction the car points, radians anticlockwise from east. */
  heading: number;
  /** Speed along the car's length, forward positive, metres per second. */
  forwardSpeed: number;
  /** Speed across the car, to its left positive, metres per second. */
  sideSpeed: number;
  /** Turning rate, anticlockwise positive, radians per second. */
  yawRate: number;
  /** Front wheels' angle, left positive, radians. */
  steerAngle: number;
  /** True once the car has stopped and the brake key now drives it backwards. */
  reversing: boolean;
  /** How long the brake has been held with the car stopped, seconds. */
  stoppedBrakeSeconds: number;
}

/** What the driver asks for. */
export interface CarInput {
  accelerate: boolean;
  brake: boolean;
  handbrake: boolean;
  /** Steering, -1 (full right) to 1 (full left). */
  steer: number;
}

export const NO_INPUT: CarInput = { accelerate: false, brake: false, handbrake: false, steer: 0 };

/** One wheel after a step: where it is, the ground under it and how hard it is sliding. */
export interface WheelState {
  x: number;
  y: number;
  surface: Surface;
  /** Sliding speed of the tyre over the ground, metres per second (0 when gripping). */
  slipMps: number;
}

/** How one axle's tyres are using the grip under them, for the dev menu's readout. */
export interface AxleReading {
  surface: Surface;
  /** Force asked of the tyres as a share of the grip, 0 up; above 1 the axle slides. */
  gripAsked: number;
  sliding: boolean;
}

export interface CarStep {
  car: CarState;
  /** Front left, front right, rear left, rear right. */
  wheels: WheelState[];
  front: AxleReading;
  rear: AxleReading;
}

export interface CarWorld {
  surfaceAt(x: number, y: number): Surface;
  surfaces: Record<Surface, SurfaceSettings>;
}

export function carAtRest(x: number, y: number, heading: number): CarState {
  return {
    x,
    y,
    heading,
    forwardSpeed: 0,
    sideSpeed: 0,
    yawRate: 0,
    steerAngle: 0,
    reversing: false,
    stoppedBrakeSeconds: 0,
  };
}

/** Where each wheel touches the ground: front left, front right, rear left, rear right. */
export function wheelPositions(car: CarState, config: CarConfig): { x: number; y: number }[] {
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  const half = config.trackWidthM / 2;
  const offsets: [number, number][] = [
    [config.cgToFrontAxleM, half],
    [config.cgToFrontAxleM, -half],
    [-config.cgToRearAxleM, half],
    [-config.cgToRearAxleM, -half],
  ];
  return offsets.map(([forward, left]) => ({
    x: car.x + forward * cos - left * sin,
    y: car.y + forward * sin + left * cos,
  }));
}

/** The wheels of a car standing still. */
export function wheelsAtRest(car: CarState, world: CarWorld, config: CarConfig): WheelState[] {
  return wheelPositions(car, config).map((p) => ({
    ...p,
    surface: world.surfaceAt(p.x, p.y),
    slipMps: 0,
  }));
}

/**
 * Moves the car on by dt seconds: a two-axle ("bicycle") model with tyre grip limited by the
 * surface under each axle, so the car slides when asked for more grip than the ground gives.
 */
export function stepCar(
  state: CarState,
  input: CarInput,
  world: CarWorld,
  config: CarConfig,
  dt: number,
): CarStep {
  const c = config;
  const a = c.cgToFrontAxleM;
  const b = c.cgToRearAxleM;
  const wheelbase = a + b;
  const m = c.massKg;
  const g = c.gravityMps2;
  const cos = Math.cos(state.heading);
  const sin = Math.sin(state.heading);

  // Steering: the wheels turn towards the asked angle at a limited rate, and less at speed.
  const speed = Math.hypot(state.forwardSpeed, state.sideSpeed);
  // Only forward speed narrows the steering, so a sideways slide does not take the steering away.
  const maxAngle = c.maxSteerAngleRad / (1 + Math.abs(state.forwardSpeed) / c.steerHalvingSpeedMps);
  const targetAngle = clamp(input.steer, -1, 1) * maxAngle;
  const steerStep = c.steerRateRadPerS * dt;
  const steerAngle =
    state.steerAngle + clamp(targetAngle - state.steerAngle, -steerStep, steerStep);

  // The ground under each axle.
  const frontSurfaceName = world.surfaceAt(state.x + a * cos, state.y + a * sin);
  const rearSurfaceName = world.surfaceAt(state.x - b * cos, state.y - b * sin);
  const frontSurface = world.surfaces[frontSurfaceName];
  const rearSurface = world.surfaces[rearSurfaceName];

  // Driving, braking and reversing.
  const vx = state.forwardSpeed;
  let reversing = state.reversing;
  let stoppedBrakeSeconds = 0;
  let drive = 0;
  let braking = false;
  if (input.accelerate && !input.brake) {
    if (reversing && vx < -c.stopSpeedMps) braking = true;
    else {
      reversing = false;
      drive = Math.min(c.maxDriveForceN, c.enginePowerW / Math.max(vx, 1));
    }
  } else if (input.brake && !input.accelerate) {
    if (!reversing && vx > c.stopSpeedMps) braking = true;
    else if (!reversing) {
      braking = true;
      stoppedBrakeSeconds = state.stoppedBrakeSeconds + dt;
      if (stoppedBrakeSeconds >= c.reverseDelaySeconds) reversing = true;
    }
    if (reversing && vx > -c.maxReverseSpeedMps) drive = -c.reverseForceN;
  } else if (input.brake && input.accelerate) {
    braking = true;
  }

  const direction = Math.sign(vx);
  const frontLoad = (m * g * b) / wheelbase;
  const rearLoad = (m * g * a) / wheelbase;
  const rearGrip = input.handbrake ? c.handbrakeRearGripFactor : 1;
  const frontGripForce = frontSurface.grip * frontLoad;
  const rearGripForce = rearSurface.grip * rearGrip * rearLoad;

  // Sideways tyre forces from the slip angle of each axle.
  const slipSpeed = Math.max(Math.abs(vx), c.slipAngleMinSpeedMps);
  const frontSideVelocity = state.sideSpeed + state.yawRate * a;
  const rearSideVelocity = state.sideSpeed - state.yawRate * b;
  const frontSlipAngle = Math.atan2(frontSideVelocity, slipSpeed) - steerAngle * (direction || 1);
  const rearSlipAngle = Math.atan2(rearSideVelocity, slipSpeed);
  let frontFy = -c.frontCorneringStiffnessNPerRad * frontSlipAngle;
  let rearFy = -c.rearCorneringStiffnessNPerRad * rearSlipAngle;

  // Near a standstill, never push harder sideways than it takes to stop the axle's sideways
  // slide this step, so the tyres do not judder. (At speed this would cancel the steering.)
  if (Math.abs(vx) < c.slipAngleMinSpeedMps && !steering(input)) {
    frontFy = clamp(frontFy, ...stopLimit((frontLoad / g) * frontSideVelocity, dt));
    rearFy = clamp(rearFy, ...stopLimit((rearLoad / g) * rearSideVelocity, dt));
  }

  // Traction control: never more than a share of the grip, so the tyres keep cornering. The
  // share falls from going straight to cornering at the limit, as the sideways force uses more of
  // the grip, and rises again as the axle goes into a full slide: the wheels spin and push the car.
  const driveLimit = (share: number, grip: number, sideForce: number) => {
    const limit = tractionShare(sideForce, grip, c) * grip;
    return clamp(drive * share, -limit, limit);
  };
  let frontFx = driveLimit(c.frontDriveShare, frontGripForce, frontFy);
  let rearFx = driveLimit(1 - c.frontDriveShare, rearGripForce, rearFy);
  if (braking) {
    // Anti-lock brakes: never more than a share of the grip, so the wheels keep steering.
    frontFx -=
      direction * Math.min(c.brakeForceN * c.frontBrakeShare, c.absGripShare * frontGripForce);
    rearFx -=
      direction * Math.min(c.brakeForceN * (1 - c.frontBrakeShare), c.absGripShare * rearGripForce);
  }
  if (!input.accelerate && drive === 0) {
    frontFx -= direction * c.engineBrakingN * c.frontDriveShare;
    rearFx -= direction * c.engineBrakingN * (1 - c.frontDriveShare);
  }
  if (input.handbrake) rearFx -= direction * c.handbrakeForceN;

  // Each axle's grip is a circle: forward and sideways forces share it. Under the brakes or the
  // handbrake the sideways force keeps its full claim on the grip, so the anti-lock brakes leave
  // the steering its grip and the handbrake still swings the tail.
  const keepSide = braking || input.handbrake;
  const front = limitToGrip(frontFx, frontFy, frontGripForce, keepSide ? null : c);
  const rear = limitToGrip(rearFx, rearFy, rearGripForce, keepSide ? null : c);

  // Rolling resistance, drag from the ground (long grass, deep gravel) and air drag.
  const rolling =
    frontSurface.rollingResistance * frontLoad + rearSurface.rollingResistance * rearLoad;
  const groundDrag = -((frontSurface.dragNPerMps + rearSurface.dragNPerMps) / 2) * vx;
  // Tyres pushed sideways plough through long grass and deep gravel.
  const groundDragY =
    -((frontSurface.sidewaysDragNPerMps + rearSurface.sidewaysDragNPerMps) / 2) * state.sideSpeed;
  const dragX = -c.dragNPerMps2 * speed * vx;
  const dragY = -c.dragNPerMps2 * speed * state.sideSpeed;
  const rollingX = -direction * rolling;

  const fx = front.fx * Math.cos(steerAngle) - front.fy * Math.sin(steerAngle) + rear.fx;
  const fy = front.fx * Math.sin(steerAngle) + front.fy * Math.cos(steerAngle) + rear.fy;
  let forwardSpeed =
    vx + ((fx + dragX + rollingX + groundDrag) / m + state.yawRate * state.sideSpeed) * dt;
  let sideSpeed = state.sideSpeed + ((fy + dragY + groundDragY) / m - state.yawRate * vx) * dt;
  // While either axle slides, the steering still turns the car, scaled by the grip under the
  // front wheels and faded in from a standstill (by the car's speed, not its forward speed, so it
  // still works fully sideways), and the rotation is damped, so in a slide the steering sets how
  // fast the car rotates.
  const sliding = front.sliding || rear.sliding;
  const slideSteer = sliding
    ? (steerAngle / c.maxSteerAngleRad) *
      c.slideSteerTorqueNm *
      frontSurface.grip *
      Math.min(1, speed / c.slideSteerFadeSpeedMps) *
      (vx < -c.slipAngleMinSpeedMps ? -1 : 1)
    : 0;
  let yawRate =
    state.yawRate +
    ((a * (front.fy * Math.cos(steerAngle) + front.fx * Math.sin(steerAngle)) -
      b * rear.fy +
      slideSteer -
      (sliding ? c.slideYawDampingNmPerRadPerS * state.yawRate : 0)) /
      c.yawInertiaKgM2) *
      dt;

  // Brakes and resistance stop the car; they never push it the other way.
  if (drive === 0 && direction !== 0 && Math.sign(forwardSpeed) !== direction) forwardSpeed = 0;
  if (drive === 0 && Math.abs(forwardSpeed) < 0.05 && Math.abs(sideSpeed) < 0.05) {
    forwardSpeed = 0;
    sideSpeed = 0;
    yawRate *= 0.5;
  }

  const heading = state.heading + yawRate * dt;
  const worldVx = forwardSpeed * Math.cos(heading) - sideSpeed * Math.sin(heading);
  const worldVy = forwardSpeed * Math.sin(heading) + sideSpeed * Math.cos(heading);
  const car: CarState = {
    x: state.x + worldVx * dt,
    y: state.y + worldVy * dt,
    heading,
    forwardSpeed,
    sideSpeed,
    yawRate,
    steerAngle,
    reversing,
    stoppedBrakeSeconds,
  };

  // How hard each axle's tyres slide over the ground, for the marks they leave.
  const axleSlip = (sliding: boolean, sideVelocity: number, longExcess: number): number =>
    (sliding ? Math.abs(sideVelocity) : 0) + clamp(longExcess, 0, 1) * c.wheelspinSlipMps;
  const frontSlip = axleSlip(front.sliding, frontSideVelocity, front.forwardExcess);
  const rearSlip = axleSlip(rear.sliding, rearSideVelocity, rear.forwardExcess);
  const wheels = wheelPositions(car, c).map((p, i) => ({
    ...p,
    surface: world.surfaceAt(p.x, p.y),
    slipMps: i < 2 ? frontSlip : rearSlip,
  }));
  return {
    car,
    wheels,
    front: { surface: frontSurfaceName, gripAsked: front.asked, sliding: front.sliding },
    rear: { surface: rearSurfaceName, gripAsked: rear.asked, sliding: rear.sliding },
  };
}

/**
 * How far into a full slide an axle is, 0 (at most at the limit of its grip) to 1 (asked for
 * `fullSlideGripAsked` times its grip sideways, or more), from the sideways force asked of it.
 */
function intoFullSlide(sideAsked: number, c: CarConfig): number {
  return clamp((sideAsked - 1) / (c.fullSlideGripAsked - 1), 0, 1);
}

/** The most of an axle's grip traction control lets the engine use, 0 to 1. */
function tractionShare(sideForce: number, grip: number, c: CarConfig): number {
  const sideAsked = grip > 0 ? Math.abs(sideForce) / grip : Infinity;
  if (sideAsked <= 1) {
    return lerp(c.straightTractionGripShare, c.tractionGripShare, sideAsked);
  }
  return lerp(c.tractionGripShare, c.slideTractionGripShare, intoFullSlide(sideAsked, c));
}

function lerp(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

function steering(input: CarInput): boolean {
  return Math.abs(input.steer) > 0.01;
}

function stopLimit(momentum: number, dt: number): [number, number] {
  const limit = Math.abs(momentum) / dt;
  return [-limit, limit];
}

/**
 * Fits an axle's forward and sideways forces into its grip. The sideways force asked for grows
 * with the slip angle without limit, so, given `c`, going into a full slide it is brought down
 * towards `slideSideForceCap` times the grip: otherwise it would dwarf the drive and scale it away
 * to nothing.
 */
function limitToGrip(
  fx: number,
  fyAsked: number,
  maxForce: number,
  c: CarConfig | null,
): { fx: number; fy: number; sliding: boolean; forwardExcess: number; asked: number } {
  const askedTotal = Math.hypot(fx, fyAsked);
  const asked = maxForce > 0 ? askedTotal / maxForce : askedTotal > 0 ? Infinity : 0;
  const forwardExcess = maxForce > 0 ? Math.abs(fx) / maxForce - 1 : 0;
  if (askedTotal <= maxForce) return { fx, fy: fyAsked, sliding: false, forwardExcess, asked };
  const sideAsked = Math.abs(fyAsked) / maxForce;
  const side = c ? lerp(sideAsked, c.slideSideForceCap, intoFullSlide(sideAsked, c)) : sideAsked;
  const fy = Math.sign(fyAsked) * side * maxForce;
  const scale = maxForce / Math.max(Math.hypot(fx, fy), maxForce);
  return { fx: fx * scale, fy: fy * scale, sliding: true, forwardExcess, asked };
}
