/** What the frame-rate readout shows of the frames lately. */
export interface FrameSummary {
  /** Frames per second over the last second. */
  fps: number;
  /** The longest gap between two frames in the window, milliseconds. */
  slowestMs: number;
  /** Average time spent preparing a frame over the last second, milliseconds. */
  workMs: number;
  /** The longest time spent preparing one frame in the window, milliseconds. */
  slowestWorkMs: number;
}

interface Frame {
  atMs: number;
  intervalMs: number;
  workMs: number;
}

const SECOND_MS = 1000;

/**
 * Keeps the frames of the last few seconds: when each was drawn, the gap since the one before,
 * and how long it took to prepare. Plain TypeScript, so it can be tested without a browser.
 */
export class FrameStats {
  private frames: Frame[] = [];

  /** `windowSeconds`: how far back the slowest frames are looked for. */
  constructor(private readonly windowSeconds: number) {}

  add(atMs: number, intervalMs: number, workMs: number): void {
    this.frames.push({ atMs, intervalMs, workMs });
    const oldest = atMs - Math.max(this.windowSeconds * SECOND_MS, SECOND_MS);
    let drop = 0;
    while (drop < this.frames.length && this.frames[drop].atMs <= oldest) drop++;
    if (drop > 0) this.frames = this.frames.slice(drop);
  }

  summary(): FrameSummary | null {
    const last = this.frames.at(-1);
    if (!last) return null;
    const windowStart = last.atMs - this.windowSeconds * SECOND_MS;
    const secondStart = last.atMs - SECOND_MS;
    let slowestMs = 0;
    let slowestWorkMs = 0;
    let secondFrames = 0;
    let secondIntervals = 0;
    let secondWork = 0;
    for (const frame of this.frames) {
      if (frame.atMs > windowStart) {
        slowestMs = Math.max(slowestMs, frame.intervalMs);
        slowestWorkMs = Math.max(slowestWorkMs, frame.workMs);
      }
      if (frame.atMs > secondStart) {
        secondFrames++;
        secondIntervals += frame.intervalMs;
        secondWork += frame.workMs;
      }
    }
    return {
      fps: secondIntervals > 0 ? (secondFrames * SECOND_MS) / secondIntervals : 0,
      slowestMs,
      workMs: secondWork / secondFrames,
      slowestWorkMs,
    };
  }
}
