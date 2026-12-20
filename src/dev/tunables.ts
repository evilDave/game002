import { AUDIO_CONFIG } from '../config/audio';
import { CAMERA_CONFIG, FOYER_CAMERA_CONFIG } from '../config/camera';
import { CAR_CONFIG } from '../config/car';
import { CONTROLS_CONFIG } from '../config/controls';
import { TRACK_CREW_CONFIG } from '../config/crew';
import { GROUND_CONFIG } from '../config/ground';
import { EFFECTS_CONFIG, type EffectKind } from '../config/effects';
import { MARKS_CONFIG } from '../config/marks';
import { SLIDE_TEST_CONFIG } from '../config/slideTest';
import { SPLITS_CONFIG } from '../config/splits';
import { SURFACE_CONFIG } from '../config/surfaces';
import type { LineStyle } from '../rules/lines';

/** A value the dev menu can change. */
export interface Tunable {
  id: string;
  section: string;
  label: string;
  units: string;
  min: number;
  max: number;
  step: number;
  target: Record<string, unknown>;
  key: string;
}

const t = (
  section: string,
  target: Record<string, unknown>,
  key: string,
  label: string,
  units: string,
  min: number,
  max: number,
  step: number,
): Tunable => ({ id: `${section}.${label}`, section, label, units, min, max, step, target, key });

/** The dev menu's section for the highlighted lines, which are drawn again when tuned. */
export const LINES_SECTION = 'Lines';

/** Tunables for one highlighted line's colour, one channel each, and its two opacities. */
const lineTunables = (name: string, style: LineStyle): Tunable[] => [
  ...(['red', 'green', 'blue'] as const).map((channel, i) =>
    t(
      LINES_SECTION,
      style.colour as unknown as Record<string, unknown>,
      String(i),
      `${name} ${channel}`,
      '0–255',
      0,
      255,
      1,
    ),
  ),
  t(
    LINES_SECTION,
    style as unknown as Record<string, unknown>,
    'baseAlpha',
    `${name} opacity rolling`,
    '0–1',
    0,
    1,
    0.05,
  ),
  t(
    LINES_SECTION,
    style as unknown as Record<string, unknown>,
    'maxAlpha',
    `${name} opacity sliding`,
    '0–1',
    0,
    1,
    0.05,
  ),
];

/** The dev menu's Splits section: how long a split shows, and its ahead and behind colours. */
function splitTunables(): Tunable[] {
  const S = 'Splits';
  const config = SPLITS_CONFIG as unknown as Record<string, unknown>;
  const colour = (name: string, rgb: number[]) =>
    (['red', 'green', 'blue'] as const).map((channel, i) =>
      t(
        S,
        rgb as unknown as Record<string, unknown>,
        String(i),
        `${name} ${channel}`,
        '0–255',
        0,
        255,
        1,
      ),
    );
  return [
    t(S, config, 'showSeconds', 'Shows for', 's', 0.2, 10, 0.1),
    t(S, config, 'fadeSeconds', 'Fades over', 's', 0, 3, 0.1),
    ...colour('Ahead', SPLITS_CONFIG.aheadColour),
    ...colour('Behind', SPLITS_CONFIG.behindColour),
  ];
}

/**
 * The dev menu's section for the track crew and the kerbs at the road's corners. The mosts and shares kept
 * apply to marks drawn in this browser (the server keeps its config); the kerbs are drawn again
 * when tuned.
 */
export const CREW_SECTION = 'Track crew';

function crewTunables(): Tunable[] {
  const C = CREW_SECTION;
  const crew = TRACK_CREW_CONFIG as unknown as Record<string, unknown>;
  const kerb = GROUND_CONFIG.kerb as unknown as Record<string, unknown>;
  return [
    t(C, crew, 'tarmacMostAlpha', 'Tarmac marks at most', '0–1', 0, 1, 0.01),
    t(C, crew, 'gravelMostAlpha', 'Gravel marks at most', '0–1', 0, 1, 0.01),
    t(C, crew, 'tarmacKeepShare', 'Tarmac marks kept by a visit', 'share', 0, 1, 0.05),
    t(C, crew, 'gravelKeepShare', 'Gravel marks kept by a visit', 'share', 0, 1, 0.05),
    t(C, kerb, 'opacity', 'Kerb opacity', '0–1', 0, 1, 0.05),
    t(C, kerb, 'widthM', 'Kerb width', 'm', 0.1, 1.5, 0.05),
    t(C, kerb, 'stripeLengthM', 'Kerb stripe length', 'm', 1, 5, 1),
    t(C, kerb, 'maxRadiusM', 'Kerbs on bends this tight', 'm radius', 5, 150, 5),
    t(C, kerb, 'extendM', 'Kerbs run on past the bend', 'm', 0, 15, 1),
  ];
}

/** The dev menu's Sound section: loudness, pitch and character of the engine and tyres. */
function soundTunables(): Tunable[] {
  const S = 'Sound';
  const a = AUDIO_CONFIG as unknown as Record<string, unknown>;
  const engine = AUDIO_CONFIG.engine as unknown as Record<string, unknown>;
  const squeal = AUDIO_CONFIG.squeal as unknown as Record<string, unknown>;
  const gravel = AUDIO_CONFIG.gravel as unknown as Record<string, unknown>;
  const grass = AUDIO_CONFIG.grass as unknown as Record<string, unknown>;
  const spin = AUDIO_CONFIG.pullAwaySpin as unknown as Record<string, unknown>;
  return [
    t(S, a, 'masterVolume', 'Overall volume', '0–1', 0, 1, 0.05),
    t(S, a, 'beepVolume', 'Countdown beeps volume', '0–1', 0, 1, 0.01),
    t(S, engine, 'volume', 'Engine volume', '0–1', 0, 1, 0.01),
    t(S, engine, 'idleVolumeShare', 'Engine volume at idle', 'share', 0, 1, 0.05),
    t(S, engine, 'offThrottleVolumeShare', 'Engine volume off throttle', 'share', 0, 1, 0.05),
    t(S, engine, 'idleRpm', 'Engine idle', 'rpm', 400, 2000, 50),
    t(S, engine, 'redlineRpm', 'Engine red line', 'rpm', 4000, 10000, 100),
    t(S, engine, 'freeRevRpm', 'Engine revs, no gear in', 'rpm', 1000, 10000, 100),
    t(S, engine, 'pullAwayRpm', 'Engine over-rev pulling away', 'rpm', 0, 7000, 100),
    t(S, engine, 'pullAwayEndMps', 'Engine over-rev gone by', 'm/s', 1, 40, 0.5),
    ...AUDIO_CONFIG.engine.gearTopSpeedsMps.map((_, i) =>
      t(
        S,
        AUDIO_CONFIG.engine.gearTopSpeedsMps as unknown as Record<string, unknown>,
        String(i),
        `Gear ${i + 1} speed at red line`,
        'm/s',
        3,
        100,
        0.5,
      ),
    ),
    t(S, engine, 'shiftUpRpm', 'Change up at', 'rpm', 3000, 10000, 100),
    t(S, engine, 'shiftDownRpm', 'Change down at', 'rpm', 1000, 6000, 100),
    t(S, engine, 'riseRpmPerS', 'Engine rev rise', 'rpm/s', 1000, 40000, 500),
    t(S, engine, 'fallRpmPerS', 'Engine rev fall in gear', 'rpm/s', 1000, 40000, 500),
    t(S, engine, 'neutralFallRpmPerS', 'Engine rev fall, no gear in', 'rpm/s', 500, 20000, 500),
    t(S, engine, 'pulsesPerRev', 'Engine pitch per rev', 'pulses', 0.5, 6, 0.1),
    t(S, engine, 'filterIdleHz', 'Engine brightness at idle', 'Hz', 50, 2000, 10),
    t(S, engine, 'filterRedlineHz', 'Engine brightness at red line', 'Hz', 300, 8000, 50),
    t(S, engine, 'offThrottleFilterShare', 'Engine brightness off throttle', 'share', 0.1, 1, 0.05),
    t(S, engine, 'filterQ', 'Engine ring', 'Q', 0.1, 20, 0.1),
    t(S, engine, 'detuneRatio', 'Engine second note', 'pitch ratio', 1, 1.05, 0.001),
    t(S, engine, 'secondNoteShare', 'Engine second note volume', 'share', 0, 2, 0.05),
    t(S, engine, 'fundamentalShare', 'Engine pure low note', 'share', 0, 3, 0.05),
    t(S, engine, 'subOctaveShare', 'Engine octave below', 'share', 0, 3, 0.05),
    t(S, squeal, 'volume', 'Squeal volume', '0–1', 0, 1, 0.01),
    t(S, squeal, 'startSlipMps', 'Squeal starts at slip', 'm/s', 0, 10, 0.1),
    t(S, squeal, 'fullSlipMps', 'Squeal loudest at slip', 'm/s', 0.5, 20, 0.1),
    t(S, squeal, 'startHz', 'Squeal pitch, starting', 'Hz', 200, 4000, 10),
    t(S, squeal, 'fullHz', 'Squeal pitch, loudest', 'Hz', 200, 4000, 10),
    t(S, squeal, 'noiseShare', 'Squeal noise', 'share', 0, 10, 0.1),
    t(S, squeal, 'noiseQ', 'Squeal noise band narrowness', 'Q', 0.5, 40, 0.5),
    t(S, squeal, 'toneShare', 'Squeal note', 'share', 0, 2, 0.05),
    t(S, squeal, 'secondToneRatio', 'Squeal second note pitch', 'ratio', 1, 3, 0.01),
    t(S, squeal, 'secondToneShare', 'Squeal second note', 'share', 0, 2, 0.05),
    t(S, squeal, 'jitterShare', 'Squeal pitch shake', 'share of pitch', 0, 0.2, 0.005),
    t(S, squeal, 'roughness', 'Squeal rasp', '0–1', 0, 1, 0.05),
    t(S, squeal, 'roughnessHz', 'Squeal rasp speed', 'Hz', 1, 200, 1),
    t(S, spin, 'slipMps', 'Pull-away chirp', 'm/s slide', 0, 10, 0.1),
    t(S, spin, 'startMps', 'Pull-away chirp starts at', 'm/s', 0, 3, 0.1),
    t(S, spin, 'endMps', 'Pull-away chirp gone by', 'm/s', 0.5, 15, 0.5),
    t(S, gravel, 'rollVolume', 'Gravel volume rolling', '0–1', 0, 1, 0.01),
    t(S, gravel, 'slideVolume', 'Gravel volume sliding', '0–1', 0, 1, 0.01),
    t(S, gravel, 'fullSpeedMps', 'Gravel loudest at speed', 'm/s', 1, 60, 1),
    t(S, gravel, 'fullSlipMps', 'Gravel loudest at slip', 'm/s', 0.5, 20, 0.5),
    t(S, gravel, 'baseRate', 'Gravel crunch speed, standing', 'share', 0.1, 3, 0.05),
    t(S, gravel, 'ratePerMps', 'Gravel crunch speed per m/s', 'share per m/s', 0, 0.2, 0.005),
    t(S, gravel, 'bandHz', 'Gravel pitch', 'Hz', 200, 8000, 50),
    t(S, gravel, 'bandQ', 'Gravel band narrowness', 'Q', 0.1, 10, 0.1),
    t(S, grass, 'rollVolume', 'Grass volume rolling', '0–1', 0, 1, 0.01),
    t(S, grass, 'slideVolume', 'Grass volume sliding', '0–1', 0, 1, 0.01),
    t(S, grass, 'fullSpeedMps', 'Grass loudest at speed', 'm/s', 1, 60, 1),
    t(S, grass, 'fullSlipMps', 'Grass loudest at slip', 'm/s', 0.5, 20, 0.5),
    t(S, grass, 'filterHz', 'Grass brightness, standing', 'Hz', 50, 4000, 10),
    t(S, grass, 'filterHzPerMps', 'Grass brightness per m/s', 'Hz per m/s', 0, 200, 1),
  ];
}

/** The dev menu's sections for the wheels' effects: how many particles, and one per kind. */
function effectTunables(): Tunable[] {
  const shares = EFFECTS_CONFIG as unknown as Record<string, unknown>;
  const names: Record<EffectKind, string> = {
    dust: 'Dust',
    smoke: 'Tyre smoke',
    stones: 'Stones',
    turf: 'Turf',
  };
  const kind = (k: EffectKind): Tunable[] => {
    const S = names[k];
    const x = EFFECTS_CONFIG.kinds[k] as unknown as Record<string, unknown>;
    const colour = (which: 'colour' | 'colour2', label: string) =>
      (['red', 'green', 'blue'] as const).map((channel, i) =>
        t(
          S,
          EFFECTS_CONFIG.kinds[k][which] as unknown as Record<string, unknown>,
          String(i),
          `${label} ${channel}`,
          '0–255',
          0,
          255,
          1,
        ),
      );
    return [
      t(S, x, 'rollRatePerS', 'Rolling, per wheel', 'per s', 0, 100, 1),
      t(S, x, 'startSpeedMps', 'Rolling makes some from', 'm/s', 0, 30, 0.5),
      t(S, x, 'fullSpeedMps', 'Rolling makes the most from', 'm/s', 1, 60, 1),
      t(S, x, 'slipRatePerS', 'Sliding, per wheel', 'per s', 0, 150, 1),
      t(S, x, 'startSlipMps', 'Sliding makes some from', 'm/s', 0, 10, 0.1),
      t(S, x, 'fullSlipMps', 'Sliding makes the most from', 'm/s', 0.5, 20, 0.5),
      t(S, x, 'carryShare', 'Carried along with the car', 'share of speed', 0, 1, 0.05),
      t(S, x, 'throwMps', 'Thrown back off the tyre', 'm/s', 0, 20, 0.5),
      t(S, x, 'spreadMps', 'Random speed', 'm/s', 0, 10, 0.1),
      t(S, x, 'jitterM', 'Starts this far from the tyre', 'm', 0, 1, 0.05),
      t(S, x, 'endSpeedShare', 'Speed left at the end', 'share', 0, 1, 0.05),
      t(S, x, 'lifeMinSeconds', 'Shortest life', 's', 0.05, 5, 0.05),
      t(S, x, 'lifeMaxSeconds', 'Longest life', 's', 0.05, 5, 0.05),
      t(S, x, 'startSizeM', 'Size when made', 'm', 0.02, 5, 0.02),
      t(S, x, 'endSizeM', 'Size at the end', 'm', 0.02, 8, 0.02),
      t(S, x, 'sizeSpread', 'Size varies by', '± share', 0, 0.9, 0.05),
      t(S, x, 'alpha', 'Opacity', '0–1', 0, 1, 0.01),
      ...colour('colour', 'Colour'),
      ...colour('colour2', 'Second colour'),
      t(S, x, 'capacity', 'Most at once', 'particles', 10, 2000, 10),
    ];
  };
  return [
    t('Effects', shares, 'rateShare', 'Share made on a computer', '0–1', 0, 1, 0.05),
    t('Effects', shares, 'phoneRateShare', 'Share made on a phone or tablet', '0–1', 0, 1, 0.05),
    t(
      'Effects',
      shares,
      'phoneCapacityShare',
      'Share of most at once on a phone or tablet',
      '0–1',
      0.05,
      1,
      0.05,
    ),
    ...kind('dust'),
    ...kind('smoke'),
    ...kind('stones'),
    ...kind('turf'),
  ];
}

const surface = (name: keyof typeof SURFACE_CONFIG) =>
  SURFACE_CONFIG[name] as unknown as Record<string, unknown>;

export const TUNABLES: Tunable[] = [
  t('Try a slide', SLIDE_TEST_CONFIG, 'speedMps', 'Speed', 'm/s', 0, 45, 1),
  t('Try a slide', SLIDE_TEST_CONFIG, 'slideAngleDeg', 'Slide angle', '° nose left', -180, 180, 5),
  t(
    'Controls',
    CONTROLS_CONFIG,
    'keySteerRatePerS',
    'Arrow-key steer speed',
    'lock per s',
    0.5,
    10,
    0.1,
  ),
  t(
    'Controls',
    CONTROLS_CONFIG,
    'keyReturnRatePerS',
    'Arrow-key return speed',
    'lock per s',
    0.5,
    15,
    0.1,
  ),
  t(
    'Controls',
    CONTROLS_CONFIG,
    'touchSteerRangePx',
    'Touch steering drag',
    'px for full lock',
    20,
    200,
    5,
  ),
  t('Car', CAR_CONFIG, 'maxSteerAngleRad', 'Steering lock', 'rad', 0.2, 1, 0.01),
  t('Car', CAR_CONFIG, 'steerHalvingSpeedMps', 'Steering halves at', 'm/s', 5, 80, 1),
  t('Car', CAR_CONFIG, 'steerRateRadPerS', 'Steering rate', 'rad/s', 1, 20, 0.5),
  t('Car', CAR_CONFIG, 'enginePowerW', 'Engine power', 'W', 50000, 400000, 5000),
  t('Car', CAR_CONFIG, 'maxDriveForceN', 'Max drive force', 'N', 2000, 20000, 250),
  t('Car', CAR_CONFIG, 'frontDriveShare', 'Front drive share', '0–1', 0, 1, 0.05),
  t('Car', CAR_CONFIG, 'reverseForceN', 'Reverse force', 'N', 1000, 10000, 250),
  t('Car', CAR_CONFIG, 'maxReverseSpeedMps', 'Top speed in reverse', 'm/s', 2, 30, 0.5),
  t('Car', CAR_CONFIG, 'reverseDelaySeconds', 'Wait before reversing', 's', 0, 1, 0.05),
  t('Car', CAR_CONFIG, 'brakeForceN', 'Brake force', 'N', 3000, 30000, 500),
  t('Car', CAR_CONFIG, 'absGripShare', 'Anti-lock brakes grip share', '0–1', 0.2, 1, 0.05),
  t(
    'Car',
    CAR_CONFIG,
    'tractionGripShare',
    'Traction control grip share, cornering',
    '0–1',
    0.2,
    1,
    0.05,
  ),
  t(
    'Car',
    CAR_CONFIG,
    'straightTractionGripShare',
    'Traction control grip share, straight',
    '0–1',
    0.2,
    1,
    0.05,
  ),
  t(
    'Car',
    CAR_CONFIG,
    'slideTractionGripShare',
    'Traction control grip share, full slide',
    '0–1',
    0.2,
    1,
    0.05,
  ),
  t(
    'Car',
    CAR_CONFIG,
    'fullSlideGripAsked',
    'Full slide from',
    '× grip asked sideways',
    1.5,
    40,
    0.5,
  ),
  t(
    'Car',
    CAR_CONFIG,
    'slideSideForceCap',
    'Sideways force in a full slide',
    '× grip',
    0.2,
    5,
    0.1,
  ),
  t('Car', CAR_CONFIG, 'engineBrakingN', 'Engine braking', 'N', 0, 5000, 100),
  t('Car', CAR_CONFIG, 'slideSteerTorqueNm', 'Steering while sliding', 'N m', 0, 10000, 100),
  t(
    'Car',
    CAR_CONFIG,
    'slideSteerFadeSpeedMps',
    'Steering while sliding fades in to',
    'm/s',
    0.5,
    20,
    0.5,
  ),
  t(
    'Car',
    CAR_CONFIG,
    'slideYawDampingNmPerRadPerS',
    'Slide rotation damping',
    'N m per rad/s',
    0,
    6000,
    100,
  ),
  t('Car', CAR_CONFIG, 'handbrakeRearGripFactor', 'Handbrake rear grip', 'share', 0.1, 1, 0.05),
  t(
    'Car',
    CAR_CONFIG,
    'frontCorneringStiffnessNPerRad',
    'Front cornering stiffness',
    'N/rad',
    20000,
    200000,
    5000,
  ),
  t(
    'Car',
    CAR_CONFIG,
    'rearCorneringStiffnessNPerRad',
    'Rear cornering stiffness',
    'N/rad',
    20000,
    200000,
    5000,
  ),
  t('Car', CAR_CONFIG, 'yawInertiaKgM2', 'Yaw inertia', 'kg m²', 500, 4000, 50),
  t('Surfaces', surface('tarmac'), 'grip', 'Tarmac grip', 'μ', 0.2, 2, 0.05),
  t('Surfaces', surface('gravel'), 'grip', 'Gravel grip', 'μ', 0.2, 2, 0.05),
  t('Surfaces', surface('grass'), 'grip', 'Grass grip', 'μ', 0.1, 2, 0.05),
  t('Surfaces', surface('gravel'), 'dragNPerMps', 'Gravel drag', 'N per m/s', 0, 1000, 10),
  t('Surfaces', surface('grass'), 'dragNPerMps', 'Grass drag', 'N per m/s', 0, 1000, 10),
  t(
    'Surfaces',
    surface('gravel'),
    'sidewaysDragNPerMps',
    'Gravel sideways drag',
    'N per m/s',
    0,
    2000,
    10,
  ),
  t(
    'Surfaces',
    surface('grass'),
    'sidewaysDragNPerMps',
    'Grass sideways drag',
    'N per m/s',
    0,
    2000,
    10,
  ),
  t(
    'Surfaces',
    surface('gravel'),
    'rollingResistance',
    'Gravel rolling resistance',
    'share of weight',
    0,
    0.3,
    0.005,
  ),
  t(
    'Surfaces',
    surface('grass'),
    'rollingResistance',
    'Grass rolling resistance',
    'share of weight',
    0,
    0.3,
    0.005,
  ),
  t('Camera', CAMERA_CONFIG, 'viewShortSideM', 'View size', 'm', 20, 150, 1),
  t('Camera', CAMERA_CONFIG, 'zoomOutPerMps', 'Zoom out with speed', 'm per m/s', 0, 2, 0.05),
  t('Camera', CAMERA_CONFIG, 'maxViewShortSideM', 'Max view size', 'm', 20, 200, 1),
  t('Camera', CAMERA_CONFIG, 'lookAheadShare', 'Look ahead', 'share', 0, 0.9, 0.05),
  t('Camera', CAMERA_CONFIG, 'turnSmoothingSeconds', 'Turn smoothing', 's', 0.01, 1, 0.01),
  t('Foyer camera', FOYER_CAMERA_CONFIG, 'stageMarginM', 'Margin past the stage', 'm', 0, 100, 1),
  t(
    'Foyer camera',
    FOYER_CAMERA_CONFIG,
    'keyPanSharePerS',
    'Arrow keys pan',
    'view per s',
    0.1,
    3,
    0.05,
  ),
  t(
    'Foyer camera',
    FOYER_CAMERA_CONFIG,
    'keyZoomFactorPerS',
    '+ and − zoom',
    '× per s',
    1.1,
    10,
    0.1,
  ),
  t(
    'Foyer camera',
    FOYER_CAMERA_CONFIG,
    'wheelZoomPerPx',
    'Wheel zoom',
    'share per px',
    0.0002,
    0.01,
    0.0002,
  ),
  ...effectTunables(),
  ...lineTunables('Record line', MARKS_CONFIG.recordLine),
  ...lineTunables('Own best line', MARKS_CONFIG.bestLine),
  ...splitTunables(),
  ...crewTunables(),
  ...soundTunables(),
];

/** Each tunable's standard value, read before any saved changes are applied. */
export const STANDARD_VALUES = new Map(TUNABLES.map((x) => [x.id, x.target[x.key] as number]));

/** The sections whose settings change what the car can do, rather than how it is steered or seen. */
const CAR_SECTIONS: ReadonlySet<string> = new Set(['Car', 'Surfaces']);

/**
 * Whether any car or surface setting differs from its config value. A tuned car's finish is not
 * a best, so a dev's tuned laps never reach the leaderboard.
 */
export function isCarTuned(): boolean {
  return TUNABLES.some(
    (x) => CAR_SECTIONS.has(x.section) && x.target[x.key] !== STANDARD_VALUES.get(x.id),
  );
}
