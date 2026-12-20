import { describe, expect, it } from 'vitest';
import { RACER_CONFIG } from './config';
import { buildLine, centreSolution } from './line';
import { predictedTime, scoreSolution } from './search';
import { simulate } from './sim';
import { loadStage } from './stage';

const stage = loadStage('test-straight');
const solution = centreSolution(stage);
const line = buildLine(stage, solution);
const steady = RACER_CONFIG.timings[0];

describe('the offline copy of the game', () => {
  it('drives the test bend to the finish, through every gate', () => {
    const run = simulate(stage, line, solution.bot, steady, true);
    expect(run.timeS).not.toBeNull();
    expect(run.gates).toBe(stage.track.gates.length);
    // The car waits through the countdown, then moves off.
    const start = run.trace.find((p) => p.timeS >= 0)!;
    expect(run.trace[0].timeS).toBeCloseTo(-stage.settings.countdownSeconds, 1);
    expect(run.trace.at(-1)!.speedMps).toBeGreaterThan(start.speedMps);
  });

  it('gives the same time for the same line and frame timing', () => {
    const jittery = RACER_CONFIG.timings[1];
    expect(simulate(stage, line, solution.bot, jittery).timeS).toBe(
      simulate(stage, line, solution.bot, jittery).timeS,
    );
  });

  it('scores a line by its worst time over the frame timings', () => {
    const score = scoreSolution(stage, solution);
    expect(score.timesS).toHaveLength(RACER_CONFIG.timings.length);
    expect(score.score).toBe(predictedTime(score));
  });

  it('scores a line that leaves the road far worse than one that finishes', () => {
    const wild = { ...solution, offsetsM: solution.offsetsM.map((_, k) => (k % 2 ? 40 : -40)) };
    expect(scoreSolution(stage, wild).score).toBeGreaterThan(
      scoreSolution(stage, solution).score + 50,
    );
  });
});
