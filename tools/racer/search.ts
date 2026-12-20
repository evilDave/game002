import { createRandom, type Random } from '../../src/random';
import { RACER_CONFIG } from './config';
import type { BotSettings } from './driver';
import { buildLine, centreSolution, gateExcessM, smoothedOffsets, type Solution } from './line';
import { simulate } from './sim';
import type { Stage } from './stage';

/** How good a solution is: lower is better. */
export interface Score {
  /** The worst time over the frame timings, plus any gate penalty, seconds. */
  score: number;
  /** The time at each frame timing, in `RACER_CONFIG.timings`' order: null where it did not finish. */
  timesS: (number | null)[];
}

/**
 * Scores a solution by driving it offline at every frame timing. A run that does not finish scores
 * far worse than any that does, less the further it got.
 */
export function scoreSolution(stage: Stage, solution: Solution): Score {
  const c = RACER_CONFIG;
  const line = buildLine(stage, solution);
  const runs = c.timings.map((timing) => simulate(stage, line, solution.bot, timing));
  const worst = Math.max(
    ...runs.map((r) =>
      r.timeS !== null
        ? r.timeS
        : c.unfinishedScoreS -
          c.unfinishedGateCreditS * r.gates -
          c.unfinishedProgressCreditS * r.progress,
    ),
  );
  return {
    score: worst + c.gatePenaltySPerM * gateExcessM(stage, solution.offsetsM),
    timesS: runs.map((r) => r.timeS),
  };
}

/** The time a solution is expected to drive in a browser: its worst over the frame timings, seconds; null if any did not finish. */
export function predictedTime(score: Score): number | null {
  return score.timesS.some((t) => t === null) ? null : Math.max(...(score.timesS as number[]));
}

/** The best of the starting line's speed scales, for a line with these offsets. */
export function startingSolution(stage: Stage, corridorM: number, spanPoints: number): Solution {
  const offsetsM = smoothedOffsets(stage, corridorM, spanPoints);
  let best: { solution: Solution; score: number } | null = null;
  for (const scale of RACER_CONFIG.startingLines.speedScales) {
    const solution = { ...centreSolution(stage, scale), offsetsM };
    const { score } = scoreSolution(stage, solution);
    if (!best || score < best.score) best = { solution, score };
  }
  return best!.solution;
}

const BOT_KEYS: (keyof BotSettings)[] = [
  'lookAheadM',
  'lookAheadPerMps',
  'brakeDecelMps2',
  'steerGain',
  'steerDeadband',
  'predictS',
  'crossTrackGain',
];

/** A copy of the solution with one random change: a smooth bump to part of the line, or one bot setting. */
export function mutate(solution: Solution, random: Random): Solution {
  const s = RACER_CONFIG.search;
  const next: Solution = structuredClone(solution);
  const n = next.offsetsM.length;
  const centre = Math.floor(random() * n);
  const bump = (values: number[], width: number, size: number, range?: [number, number]) => {
    for (let k = 0; k < n; k++) {
      const v = values[k] + size * Math.exp(-(((k - centre) / width) ** 2));
      values[k] = range ? Math.max(range[0], Math.min(range[1], v)) : v;
    }
  };
  const roll = random();
  const steppedWidth = () => 1 + Math.floor(random() * s.maxBumpKnots);
  if (roll < s.offsetShare) {
    bump(next.offsetsM, steppedWidth(), gauss(random) * s.offsetStepM);
  } else if (roll < s.offsetShare + s.speedShare) {
    bump(
      next.speedScales,
      steppedWidth(),
      gauss(random) * s.speedStep,
      RACER_CONFIG.speedScaleRange,
    );
  } else if (roll < s.offsetShare + s.speedShare + s.handbrakeShare) {
    const width = 0.5 + random() * 1.5;
    bump(next.handbrake, width, gauss(random) * s.handbrakeStep, RACER_CONFIG.handbrakeRange);
  } else {
    const key = BOT_KEYS[Math.floor(random() * BOT_KEYS.length)];
    next.bot[key] = Math.max(s.botMinimum, next.bot[key] * (1 + gauss(random) * s.botStep));
  }
  return next;
}

export interface SearchProgress {
  /** Tries made so far. */
  iteration: number;
  best: Solution;
  score: Score;
  /** Whether the best changed since the last report. */
  improved: boolean;
}

/**
 * Looks for a faster solution, one random change at a time, keeping each change that does no
 * worse (a (1+1) search). Reports every `reportEvery` tries and at the end.
 */
export function search(
  stage: Stage,
  start: Solution,
  options: { iterations: number; seed: number; reportEvery: number },
  report: (progress: SearchProgress) => void,
): { best: Solution; score: Score } {
  const random = createRandom(options.seed);
  let best = start;
  let score = scoreSolution(stage, start);
  let improved = true;
  for (let i = 1; i <= options.iterations; i++) {
    const candidate = mutate(best, random);
    const candidateScore = scoreSolution(stage, candidate);
    if (candidateScore.score <= score.score) {
      improved ||= candidateScore.score < score.score;
      best = candidate;
      score = candidateScore;
    }
    if (i % options.reportEvery === 0 || i === options.iterations) {
      report({ iteration: i, best, score, improved });
      improved = false;
    }
  }
  return { best, score };
}

/** A normally distributed number, mean 0 and spread 1 (Box–Muller). */
function gauss(random: Random): number {
  return Math.sqrt(-2 * Math.log(random() + 1e-12)) * Math.cos(2 * Math.PI * random());
}
