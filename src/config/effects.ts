import type { Surface } from './surfaces';

/** One kind of particle thrown up by the wheels: how much of it each wheel makes, and its look. */
export interface WheelEffectSettings {
  /** The ground it comes from. */
  surface: Surface;
  /** Particles a second from one wheel rolling at `fullSpeedMps` or faster, without sliding. 0 for an effect that comes only from sliding. */
  rollRatePerS: number;
  /** Rolling makes none of it below this speed, metres per second. */
  startSpeedMps: number;
  /** Rolling makes the most of it from this speed, metres per second. */
  fullSpeedMps: number;
  /** Particles a second from one wheel sliding or spinning at `fullSlipMps` or more, on top of rolling. */
  slipRatePerS: number;
  /** Sliding makes none of it below this sliding speed, metres per second. */
  startSlipMps: number;
  /** Sliding makes the most of it from this sliding speed, metres per second. */
  fullSlipMps: number;
  /** Share of the car's speed a particle leaves with, 0 (stays where it was made) to 1 (keeps up with the car). */
  carryShare: number;
  /** Speed a particle is thrown backwards off the tyre at the most sliding, metres per second. */
  throwMps: number;
  /** Most speed a particle leaves with in a random direction, metres per second. */
  spreadMps: number;
  /** Most distance a particle starts from the tyre's centre, metres. */
  jitterM: number;
  /** Share of its starting speed a particle still has as it fades out, 0 to 1. */
  endSpeedShare: number;
  /** Shortest life, seconds. */
  lifeMinSeconds: number;
  /** Longest life, seconds. */
  lifeMaxSeconds: number;
  /** Width when made, metres. */
  startSizeM: number;
  /** Width as it fades out, metres. */
  endSizeM: number;
  /** Each particle's width is scaled by a random amount from 1 - this to 1 + this. */
  sizeSpread: number;
  /** Colour, red, green, blue, each 0 to 255. Each particle is somewhere between this and `colour2`. */
  colour: [number, number, number];
  /** The other end of the colour range, red, green, blue, each 0 to 255. */
  colour2: [number, number, number];
  /** Opacity when made, 0 to 1; it fades to nothing over its life. */
  alpha: number;
  /** How far above the ground it is drawn, metres: over the marks, under the car's body. */
  heightM: number;
  /** Most particles of this kind at once on a computer. */
  capacity: number;
  /** True for a soft round puff (dust, smoke), false for a small hard grain (stones, turf). */
  soft: boolean;
}

/** The kinds of effect, in the order they are drawn (later on top). */
export type EffectKind = 'dust' | 'smoke' | 'stones' | 'turf';
export const EFFECT_KINDS: readonly EffectKind[] = ['dust', 'smoke', 'stones', 'turf'];

/** Dust, gravel and tyre smoke thrown up by the player's car's wheels. */
export const EFFECTS_CONFIG = {
  /** Share of the particles made on a computer, 0 (none) to 1. */
  rateShare: 1,
  /** Share of the particles made on a phone or tablet, 0 (none) to 1. */
  phoneRateShare: 0.5,
  /** Share of each kind's most particles at once on a phone or tablet, 0 to 1. */
  phoneCapacityShare: 0.4,
  /** Size of the generated particle pictures, pixels a side. */
  textureSizePx: 64,
  kinds: {
    /** Dust off gravel: grows with speed and more with sliding and wheelspin, hangs behind the car. */
    dust: {
      surface: 'gravel',
      rollRatePerS: 14,
      startSpeedMps: 3,
      fullSpeedMps: 30,
      slipRatePerS: 30,
      startSlipMps: 0.5,
      fullSlipMps: 8,
      carryShare: 0.25,
      throwMps: 0,
      spreadMps: 1.2,
      jitterM: 0.25,
      endSpeedShare: 0.1,
      lifeMinSeconds: 0.8,
      lifeMaxSeconds: 1.6,
      startSizeM: 0.8,
      endSizeM: 3.2,
      sizeSpread: 0.3,
      colour: [230, 216, 186],
      colour2: [210, 192, 158],
      alpha: 0.4,
      heightM: 0.35,
      capacity: 400,
      soft: true,
    },
    /** Light smoke from tyres sliding on tarmac. */
    smoke: {
      surface: 'tarmac',
      rollRatePerS: 0,
      startSpeedMps: 0,
      fullSpeedMps: 1,
      slipRatePerS: 26,
      startSlipMps: 2,
      fullSlipMps: 9,
      carryShare: 0.15,
      throwMps: 0,
      spreadMps: 0.6,
      jitterM: 0.15,
      endSpeedShare: 0.1,
      lifeMinSeconds: 1.2,
      lifeMaxSeconds: 2.2,
      startSizeM: 0.5,
      endSizeM: 3,
      sizeSpread: 0.25,
      colour: [232, 232, 232],
      colour2: [205, 205, 210],
      alpha: 0.25,
      heightM: 0.36,
      capacity: 300,
      soft: true,
    },
    /** Small stones thrown back off gravel by a sliding or spinning tyre. */
    stones: {
      surface: 'gravel',
      rollRatePerS: 0,
      startSpeedMps: 0,
      fullSpeedMps: 1,
      slipRatePerS: 40,
      startSlipMps: 1.5,
      fullSlipMps: 8,
      carryShare: 0.5,
      throwMps: 7,
      spreadMps: 2.5,
      jitterM: 0.15,
      endSpeedShare: 0.2,
      lifeMinSeconds: 0.25,
      lifeMaxSeconds: 0.5,
      startSizeM: 0.24,
      endSizeM: 0.2,
      sizeSpread: 0.35,
      colour: [96, 88, 78],
      colour2: [66, 60, 54],
      alpha: 1,
      heightM: 0.37,
      capacity: 200,
      soft: false,
    },
    /** Flecks of turf thrown back off grass by a sliding or spinning tyre. */
    turf: {
      surface: 'grass',
      rollRatePerS: 0,
      startSpeedMps: 0,
      fullSpeedMps: 1,
      slipRatePerS: 18,
      startSlipMps: 1.5,
      fullSlipMps: 8,
      carryShare: 0.5,
      throwMps: 6,
      spreadMps: 2,
      jitterM: 0.15,
      endSpeedShare: 0.2,
      lifeMinSeconds: 0.3,
      lifeMaxSeconds: 0.6,
      startSizeM: 0.28,
      endSizeM: 0.22,
      sizeSpread: 0.35,
      colour: [44, 72, 24],
      colour2: [70, 48, 24],
      alpha: 1,
      heightM: 0.38,
      capacity: 120,
      soft: false,
    },
  } satisfies Record<EffectKind, WheelEffectSettings> as Record<EffectKind, WheelEffectSettings>,
};

export type EffectsConfig = typeof EFFECTS_CONFIG;
