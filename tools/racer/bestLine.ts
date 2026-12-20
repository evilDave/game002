// A stage's best line, kept in the repo as `tools/racer/lines/<track key>.json`, so a later search
// carries on from it and the game can draw it (#56). The format is set out in the README.

import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { RACER_CONFIG } from './config';
import { buildLine, type Solution } from './line';
import { predictedTime, type Score } from './search';
import { simulate, type TracePoint } from './sim';
import type { Stage } from './stage';

/** The version of the file's format; a file of another version is ignored. */
export const BEST_LINE_FORMAT = 1;

/** Where the stages' best lines are kept. */
export const LINES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'lines');

/**
 * The path the bot's car drove, as columns: the same index in each is one point. Flags are 1 for
 * on and 0 for off.
 */
export interface DrivenPath {
  /** Position of the car's centre, metres east and north (the track's own coordinates). */
  x: number[];
  y: number[];
  /** Seconds since the start signal. */
  timeS: number[];
  speedMps: number[];
  /** Whether the bot held the accelerator, the brake and the handbrake from this point. */
  accelerate: number[];
  brake: number[];
  handbrake: number[];
}

export interface BestLineFile {
  format: typeof BEST_LINE_FORMAT;
  /** The stage's `id` in the game's list of tracks. */
  stage: string;
  /** The track's key: the file is used only while the stage's key is still this. */
  trackKey: string;
  /** The predicted time: the worst over the frame timings, seconds. */
  timeS: number;
  /** The time at each of the racer's frame timings, seconds (null: did not finish). */
  timesS: (number | null)[];
  /** When this line was found, as an ISO date and time. */
  saved: string;
  /** Distance along the centre line between knots, metres. */
  knotSpacingM: number;
  /** The line's knots and the bot's settings, as the search tunes them (unrounded, so the line drives exactly as it was scored). */
  solution: Solution;
  /**
   * The path the bot's car drove in the offline copy (at the first frame timing, 60 frames a
   * second), from the start signal to the finish: a point every metre or so, and one wherever the
   * pedals or the handbrake change.
   */
  path: DrivenPath;
}

/** The file a stage's best line is kept in. */
export function bestLinePath(trackKey: string): string {
  return join(LINES_DIR, `${trackKey}.json`);
}

/** Why a saved file cannot be used for this stage, or null if it can. */
export function unusableBecause(file: BestLineFile, stage: Stage): string | null {
  if (file.format !== BEST_LINE_FORMAT)
    return `it is format ${file.format}, not ${BEST_LINE_FORMAT}`;
  if (file.trackKey !== stage.track.key) return `it is for track ${file.trackKey}`;
  if (file.knotSpacingM !== RACER_CONFIG.knotSpacingM) {
    return `its knots are ${file.knotSpacingM} m apart, not ${RACER_CONFIG.knotSpacingM} m`;
  }
  if (file.solution.offsetsM.length !== stage.knotCount) return 'its knots do not fit the stage';
  return null;
}

/** The stage's saved best line, or null with the reason when there is none it can use. */
export function readBestLine(
  stage: Stage,
): { file: BestLineFile; reason: null } | { file: null; reason: string } {
  const path = bestLinePath(stage.track.key);
  if (!existsSync(path)) return { file: null, reason: `there is no ${path}` };
  const file = JSON.parse(readFileSync(path, 'utf8')) as BestLineFile;
  const reason = unusableBecause(file, stage);
  return reason ? { file: null, reason } : { file, reason: null };
}

/** The best-line file for a solution, with the path its car drives. */
export function bestLineFile(
  stage: Stage,
  solution: Solution,
  score: Score,
  saved: Date,
): BestLineFile {
  const run = simulate(
    stage,
    buildLine(stage, solution),
    solution.bot,
    RACER_CONFIG.timings[0],
    true,
  );
  return {
    format: BEST_LINE_FORMAT,
    stage: stage.id,
    trackKey: stage.track.key,
    timeS: round(predictedTime(score) ?? Infinity, 3),
    timesS: score.timesS.map((t) => (t === null ? null : round(t, 3))),
    saved: saved.toISOString(),
    knotSpacingM: RACER_CONFIG.knotSpacingM,
    solution,
    path: drivenPath(run.trace),
  };
}

/**
 * The driven path from a run's trace: from the start signal, a point every `spacingM` and one
 * wherever the keys held change.
 */
export function drivenPath(trace: TracePoint[]): DrivenPath {
  const { spacingM, decimals } = RACER_CONFIG.path;
  const path: DrivenPath = {
    x: [],
    y: [],
    timeS: [],
    speedMps: [],
    accelerate: [],
    brake: [],
    handbrake: [],
  };
  const flags = (p: TracePoint) => [p.keys.accelerate, p.keys.brake, p.keys.handbrake].map(Number);
  let last: TracePoint | null = null;
  const driving = trace.filter((p) => p.timeS >= 0);
  driving.forEach((p, i) => {
    const keep =
      !last ||
      i === driving.length - 1 ||
      Math.hypot(p.x - last.x, p.y - last.y) >= spacingM ||
      flags(p).some((f, k) => f !== flags(last!)[k]);
    if (!keep) return;
    const [accelerate, brake, handbrake] = flags(p);
    path.x.push(round(p.x, decimals));
    path.y.push(round(p.y, decimals));
    path.timeS.push(round(p.timeS, 3));
    path.speedMps.push(round(p.speedMps, decimals));
    path.accelerate.push(accelerate);
    path.brake.push(brake);
    path.handbrake.push(handbrake);
    last = p;
  });
  return path;
}

/**
 * Saves a stage's best line, laid out as the repo's formatter lays it out, and removes any other
 * file for the same stage, kept under a key the stage no longer has.
 */
export async function writeBestLine(file: BestLineFile): Promise<string> {
  mkdirSync(LINES_DIR, { recursive: true });
  const path = bestLinePath(file.trackKey);
  const config = await resolveConfig(path);
  const text = await format(JSON.stringify(file), { ...config, parser: 'json', filepath: path });
  writeFileSync(path, text);
  for (const name of readdirSync(LINES_DIR)) {
    const other = join(LINES_DIR, name);
    if (other === path || !name.endsWith('.json')) continue;
    const old = JSON.parse(readFileSync(other, 'utf8')) as Partial<BestLineFile>;
    if (old.stage === file.stage) rmSync(other);
  }
  return path;
}

function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}
