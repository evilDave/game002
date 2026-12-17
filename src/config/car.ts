/** The rally car's body, engine, brakes and tyres. */
export const CAR_CONFIG = {
  /** Mass, kilograms. */
  massKg: 1200,
  /** Resistance to turning about the vertical axis, kilogram square metres. */
  yawInertiaKgM2: 1700,
  /** Distance from the centre of mass forward to the front axle, metres. */
  cgToFrontAxleM: 1.2,
  /** Distance from the centre of mass back to the rear axle, metres. */
  cgToRearAxleM: 1.3,
  /** Distance between the left and right wheels, metres. */
  trackWidthM: 1.55,
  /** Body length, metres (drawing only). */
  bodyLengthM: 4.1,
  /** Body width, metres (drawing only). */
  bodyWidthM: 1.8,

  /** Most pulling force the engine can give at low speed, newtons. */
  maxDriveForceN: 7500,
  /** Engine power, watts: drive force falls away as power divided by speed. */
  enginePowerW: 150000,
  /** Share of drive force sent to the front wheels, 0 (rear-wheel drive) to 1. */
  frontDriveShare: 0.4,
  /** Pulling force in reverse, newtons. */
  reverseForceN: 3500,
  /** Fastest speed in reverse, metres per second. */
  maxReverseSpeedMps: 8,

  /** Total force of the foot brake, newtons. */
  brakeForceN: 15000,
  /** Share of foot-brake force on the front wheels, 0 to 1. */
  frontBrakeShare: 0.6,
  /** Force of the handbrake on the rear wheels, newtons. */
  handbrakeForceN: 6000,
  /** Rear grip while the handbrake is on, as a share of normal grip. */
  handbrakeRearGripFactor: 0.45,
  /** Below this speed the car counts as stopped, metres per second. */
  stopSpeedMps: 0.5,
  /** How long the brake must be held with the car stopped before it drives backwards, seconds. */
  reverseDelaySeconds: 0.25,

  /** Front tyres' sideways force per radian of slip angle, newtons per radian. */
  frontCorneringStiffnessNPerRad: 90000,
  /** Rear tyres' sideways force per radian of slip angle, newtons per radian. */
  rearCorneringStiffnessNPerRad: 100000,
  /** Lowest forward speed used when working out slip angles, so they stay sane near a standstill, metres per second. */
  slipAngleMinSpeedMps: 3,
  /** How far a fully locked or spinning wheel counts as sliding, metres per second of slip. */
  wheelspinSlipMps: 6,

  /** Air drag: force per square of speed, newtons per (metre per second) squared. */
  dragNPerMps2: 0.8,
  /** Gravity, metres per second squared. */
  gravityMps2: 9.81,

  /** Front wheels' furthest turn either way, radians. */
  maxSteerAngleRad: 0.6,
  /** Speed at which the furthest steering angle has halved, metres per second. */
  steerHalvingSpeedMps: 22,
  /** How fast the front wheels turn towards where they are steered, radians per second. */
  steerRateRadPerS: 5,
};

export type CarConfig = typeof CAR_CONFIG;
