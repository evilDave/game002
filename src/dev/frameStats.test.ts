import { describe, expect, it } from 'vitest';
import { FrameStats } from './frameStats';

/** Adds `count` frames `intervalMs` apart, each taking `workMs`, from `startMs` on. */
function addFrames(
  stats: FrameStats,
  startMs: number,
  count: number,
  intervalMs: number,
  workMs = 1,
): number {
  let at = startMs;
  for (let i = 0; i < count; i++) {
    at += intervalMs;
    stats.add(at, intervalMs, workMs);
  }
  return at;
}

describe('FrameStats', () => {
  it('has no numbers before any frame', () => {
    expect(new FrameStats(5).summary()).toBeNull();
  });

  it('gives the frame rate over the last second', () => {
    const stats = new FrameStats(5);
    addFrames(stats, 0, 120, 1000 / 60);
    expect(stats.summary()!.fps).toBeCloseTo(60, 5);
  });

  it('follows a change of rate within a second', () => {
    const stats = new FrameStats(5);
    const at = addFrames(stats, 0, 120, 1000 / 60);
    addFrames(stats, at, 40, 1000 / 30);
    expect(stats.summary()!.fps).toBeCloseTo(30, 5);
  });

  it('gives the slowest frame in the window, and forgets it once the window has passed', () => {
    const stats = new FrameStats(5);
    let at = addFrames(stats, 0, 10, 16);
    at += 100;
    stats.add(at, 100, 3);
    at = addFrames(stats, at, 60, 16);
    expect(stats.summary()!.slowestMs).toBe(100);
    addFrames(stats, at, 6 * 60, 16);
    expect(stats.summary()!.slowestMs).toBe(16);
  });

  it('gives the average work per frame over the last second, and the most in the window', () => {
    const stats = new FrameStats(5);
    let at = addFrames(stats, 0, 10, 16, 2);
    at += 16;
    stats.add(at, 16, 12);
    addFrames(stats, at, 100, 16, 4);
    const summary = stats.summary()!;
    expect(summary.workMs).toBeCloseTo(4, 5);
    expect(summary.slowestWorkMs).toBe(12);
  });
});
