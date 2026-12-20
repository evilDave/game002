/**
 * The yellow plastic bollards that mark each gate, and how they fly when the car hits them.
 * Colours are red, green, blue, each 0 to 1.
 */
export const BOLLARDS_CONFIG = {
  /** Diameter, metres. */
  diameterM: 0.9,
  /** Height, metres: about as high as the car. */
  heightM: 1.4,

  /** The plastic's yellow, round the side and in the middle of the top. */
  yellowColour: [1, 0.82, 0.1] as [number, number, number],
  /** The darker rim round the top. */
  rimColour: [0.72, 0.5, 0.04] as [number, number, number],
  /** Width of the darker rim round the top, metres. */
  rimWidthM: 0.09,
  /** The reflective band round the side. */
  bandColour: [0.97, 0.97, 0.97] as [number, number, number],
  /** Height of the reflective band, metres. */
  bandHeightM: 0.2,
  /** Height of the band's middle above the bollard's foot, as a share of its height. */
  bandAtShare: 0.68,
  /** How far each metre of height casts a shadow on the ground, metres east and north. */
  shadowOffsetPerMetreM: [0.3, -0.38] as [number, number],
  /** Darkness of a bollard's shadow, 0 to 1. */
  shadowAlpha: 0.3,

  /** Launch speed along the ground, as a share of the speed of the car where it hit. */
  launchSpeedShare: 1,
  /** Slowest launch along the ground, for a car nudging a bollard, metres per second. */
  minLaunchSpeedMps: 1.5,
  /** How far the throw turns away from the car's path, to the side the bollard was on, radians. */
  deflectRad: 0.35,
  /** Upward launch speed, as a share of the launch speed along the ground. */
  liftShare: 0.2,
  /** Slowest upward launch, metres per second. */
  minLiftMps: 1.5,
  /** Downward pull while in the air, metres per second squared. */
  gravityMps2: 9.81,
  /** How fast a bollard tumbles end over end in the air, about, radians per second. */
  tumbleRadPerS: 9,
  /** How much a bollard spins about the upright for each metre it travels, radians per metre. */
  spinRadPerM: 0.4,
  /** Sliding friction on the ground, as a share of gravity: the slowing, per 9.81 m/s². */
  slideFriction: 0.7,
  /** Below this speed along the ground a sliding bollard stops for good, metres per second. */
  restSpeedMps: 0.05,
};

export type BollardsConfig = typeof BOLLARDS_CONFIG;
