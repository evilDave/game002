import type { BotSettings } from './driver';

/** One frame timing a line is tried at: a steady or jittery frame rate. */
export interface FrameTiming {
  /** Frames per second. */
  fps: number;
  /** How much each frame's length varies either way, as a share of it, 0 to 1. */
  jitter: number;
  /** Seed for the jitter, so a timing always gives the same frames. */
  seed: number;
}

/** The racer's own settings: how it builds a line, searches for a better one and drives it. */
export const RACER_CONFIG = {
  /** Distance along the centre line between the line's knots, metres. */
  knotSpacingM: 12,
  /** How far the line runs on straight past the finish, so the bot steers across it, metres. */
  runOutM: 15,
  /** How many points either side of a point of the line its bend is measured over, points. */
  bendSpanPoints: 4,
  /** Gentlest bend allowed for in the speed plan, so a straight's speed stays finite, 1/metres. */
  minCurvaturePerM: 1e-4,
  /** Fastest speed the speed plan asks for, metres per second. */
  maxPlannedSpeedMps: 60,
  /** Gravity, for the speed a bend allows on a surface's grip, metres per second squared. */
  gravityMps2: 9.81,
  /** Lowest and highest speed scale a knot may have, share of the bend's grip speed. */
  speedScaleRange: [0.3, 2] as [number, number],
  /** Lowest and highest handbrake value a knot may have; the handbrake is on where it is above 0. */
  handbrakeRange: [-2, 2] as [number, number],
  /** How close to a gate's post the line may pass without a penalty, metres. */
  gateClearanceM: 1.8,
  /** Penalty added to a line's score for each metre it passes a gate beyond that, seconds. */
  gatePenaltySPerM: 2,
  /**
   * The frame timings a line is scored over. A line scores its worst time over them all, so it
   * holds up in a real browser, whose frames are never quite even.
   */
  timings: [
    { fps: 60, jitter: 0, seed: 1 },
    { fps: 60, jitter: 0.3, seed: 3 },
    { fps: 120, jitter: 0.3, seed: 5 },
    { fps: 144, jitter: 0.2, seed: 9 },
  ] as FrameTiming[],
  /** Longest run the offline copy drives before giving up, seconds. */
  maxRunSeconds: 120,
  /** The offline copy gives up on a run once the car is this far from the line, metres. */
  offLineM: 25,
  /** How long before the start signal the bot starts pressing keys, seconds. */
  keysBeforeStartS: 0.05,
  /** Score for a run that never finished, before taking off its progress, seconds. */
  unfinishedScoreS: 200,
  /** Taken off an unfinished run's score for each gate it passed, seconds. */
  unfinishedGateCreditS: 10,
  /** Taken off an unfinished run's score for its share of the line driven, seconds. */
  unfinishedProgressCreditS: 5,

  /** The bot's settings before any search has tuned them. */
  startingBot: {
    lookAheadM: 6,
    lookAheadPerMps: 0.35,
    brakeDecelMps2: 4,
    steerGain: 1.6,
    steerDeadband: 0.03,
    predictS: 0.12,
    crossTrackGain: 0.5,
  } as BotSettings,

  /** Starting lines, for a stage with no saved line: the road smoothed within a corridor. */
  startingLines: {
    /** One per search: how far either side of the centre line the line may go, metres, and how many points either side each point is pulled straight towards, points. */
    shapes: [
      // The plain centre line (no corridor) started best on the gravel second stage, where a
      // 4.5 m corridor did not finish at all (manager's run of the prototype, 2026-12-20).
      { corridorM: 0, spanPoints: 10 },
      { corridorM: 3, spanPoints: 10 },
      { corridorM: 2, spanPoints: 6 },
      { corridorM: 2.5, spanPoints: 8 },
      { corridorM: 3.5, spanPoints: 12 },
      { corridorM: 1, spanPoints: 8 },
    ],
    /** How many passes of smoothing, passes. */
    passes: 4000,
    /** How far each pass moves a point towards straight, share of the way. */
    pull: 0.5,
    /** Line points at the start that stay on the centre line, where the car sits, points. */
    heldStartPoints: 5,
    /** Line points either side of a gate held within the gate's limit, points. */
    gateHoldPoints: 3,
    /** Speed scales tried for a starting line, the fastest that finishes being kept. */
    speedScales: [0.75, 0.8, 0.85, 0.9, 0.95, 1],
  },

  /** The search for a faster line. */
  search: {
    /** Tries per search unless the command says otherwise, tries. */
    iterations: 3000,
    /** Searches run at once unless the command says otherwise; each takes a processor. */
    searches: 5,
    /** How often each search reports its progress, tries. */
    reportEvery: 50,
    /** How often the command prints the searches' progress, seconds. */
    printEverySeconds: 10,
    /** Share of tries that move the line sideways. */
    offsetShare: 0.45,
    /** Share of tries that change the speed scales. */
    speedShare: 0.4,
    /** Share of tries that change the handbrake; the rest change the bot's settings. */
    handbrakeShare: 0.07,
    /** Typical sideways move of a try at its centre, metres. */
    offsetStepM: 1,
    /** Typical change of a try's speed scale at its centre. */
    speedStep: 0.05,
    /** Typical change of a try's handbrake value at its centre. */
    handbrakeStep: 0.8,
    /** Typical change of one of the bot's settings, share of its value. */
    botStep: 0.1,
    /** Least any of the bot's settings may be. */
    botMinimum: 0.005,
    /** Widest a try's bump reaches either side of its centre, knots. */
    maxBumpKnots: 4,
  },

  /** The first port the racer's server tries, on this machine only; it takes the first free one from here. */
  serverFirstPort: 8770,

  /** The picture of a stage's best line (`npm run racer:picture`). */
  picture: {
    /** Pixels per metre. */
    pixelsPerM: 4,
    /** Ground colour by surface, red, green, blue each 0 to 255; a surface not listed is `otherGround`. */
    ground: {
      tarmac: [60, 60, 65],
      gravel: [170, 140, 100],
      grass: [70, 130, 60],
    } as Record<string, [number, number, number]>,
    otherGround: [128, 128, 128] as [number, number, number],
    gate: [255, 220, 0] as [number, number, number],
    finish: [255, 255, 255] as [number, number, number],
    /** The line the bot aims along. */
    line: [0, 200, 255] as [number, number, number],
    /** The driven path where the bot brakes, uses the handbrake, or neither brakes nor accelerates. */
    brake: [230, 0, 0] as [number, number, number],
    handbrake: [255, 0, 255] as [number, number, number],
    coast: [255, 150, 0] as [number, number, number],
    /** The driven path accelerating, from slow to fast. */
    slow: [40, 40, 40] as [number, number, number],
    fast: [255, 255, 255] as [number, number, number],
    /** Speed drawn as `fast`, metres per second. */
    fastMps: 40,
  },

  /** The driven path kept with a stage's best line. */
  path: {
    /** Distance between the path's points, metres. */
    spacingM: 1,
    /** Decimal places the path's numbers are kept to. */
    decimals: 2,
  },
};

export type RacerConfig = typeof RACER_CONFIG;
