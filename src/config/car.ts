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
  /** Traction control: the most of an axle's grip the engine may use while cornering at the limit, leaving the rest for cornering, 0 to 1. */
  tractionGripShare: 0.65,
  /** Traction control: the most of an axle's grip the engine may use going straight, 0 to 1 (the share falls towards `tractionGripShare` as cornering uses the grip). */
  straightTractionGripShare: 0.95,
  /** The most of an axle's grip the engine may use in a full slide: the wheels spin and push the car, and swing its tail, 0 to 1. */
  slideTractionGripShare: 1,
  /** How far past its grip an axle is asked to go sideways before it counts as a full slide, as a multiple of its grip (traction control rises to `slideTractionGripShare` by then). */
  fullSlideGripAsked: 15,
  /** In a slide, the most sideways force the tyres are asked for, as a multiple of their grip, before it shares the grip with the drive and brakes. Lower leaves the pedals more effect in a slide. */
  slideSideForceCap: 1,
  /** Pulling force in reverse, newtons. */
  reverseForceN: 5500,
  /** Fastest speed in reverse, metres per second. */
  maxReverseSpeedMps: 14,

  /** Total force of the foot brake, newtons. */
  brakeForceN: 15000,
  /** Share of foot-brake force on the front wheels, 0 to 1. */
  frontBrakeShare: 0.6,
  /** Anti-lock brakes: the most of an axle's grip the foot brake may use, leaving the rest for steering, 0 to 1. */
  absGripShare: 0.75,
  /** Engine braking with the accelerator released, newtons. */
  engineBrakingN: 1400,
  /** Force of the handbrake on the rear wheels, newtons. */
  handbrakeForceN: 6000,
  /** Rear grip while the handbrake is on, as a share of normal grip. */
  handbrakeRearGripFactor: 0.45,
  /** Below this speed the car counts as stopped, metres per second. */
  stopSpeedMps: 0.5,
  /** How long the brake must be held with the car stopped before it drives backwards, seconds. */
  reverseDelaySeconds: 0.1,

  /** Front tyres' sideways force per radian of slip angle, newtons per radian. */
  frontCorneringStiffnessNPerRad: 90000,
  /** Rear tyres' sideways force per radian of slip angle, newtons per radian. */
  rearCorneringStiffnessNPerRad: 100000,
  /** Lowest forward speed used when working out slip angles, so they stay sane near a standstill, metres per second. */
  slipAngleMinSpeedMps: 3,
  /** Extra turning force from the steering while sliding, so a sliding car can still be steered, newton metres at full lock. */
  slideSteerTorqueNm: 4500,
  /** Speed up to which the steering's turning force while sliding fades in from nothing, metres per second. */
  slideSteerFadeSpeedMps: 5,
  /** Resistance to spinning while sliding, so a slide settles and the steering sets the rotation, newton metres per (radian per second). */
  slideYawDampingNmPerRadPerS: 1600,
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
