import { describe, expect, it } from 'vitest';
import { unpackSegments } from '../../shared/segmentCodec';
import type { MarkSegment } from '../rules/marks';
import { MarksOutbox } from './marksOutbox';

/** `count` joined pieces of one wheel's trail, starting at x. */
function trail(count: number, x = 0): MarkSegment[] {
  return Array.from({ length: count }, (_, i) => ({
    x1: x + i * 0.35,
    y1: 5,
    x2: x + (i + 1) * 0.35,
    y2: 5,
    alpha: 0.5,
    surface: 'tarmac' as const,
  }));
}

/** An outbox whose sends are recorded, and succeed unless told otherwise. */
function outbox(limitBytes = 1000) {
  const sent: MarkSegment[][] = [];
  const state = { failing: false };
  const box = new MarksOutbox(
    async (packed) => {
      if (state.failing) return false;
      sent.push(unpackSegments(packed));
      return true;
    },
    { sendBytes: limitBytes, maxHeldSends: 3 },
  );
  return { box, sent, state };
}

describe('MarksOutbox', () => {
  it('holds a run’s marks until the run ends, then sends them at once', async () => {
    const { box, sent } = outbox();
    box.add(trail(50));
    expect(sent).toHaveLength(0);
    await box.endRun();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveLength(50);
  });

  it('sends nothing when a run laid no marks', async () => {
    const { box, sent } = outbox();
    await box.endRun();
    expect(sent).toHaveLength(0);
  });

  it('sends during a long run once the marks reach the size limit', async () => {
    const { box, sent } = outbox(1000);
    // 1000 bytes is about 198 pieces of one chain.
    for (let i = 0; i < 10; i++) box.add(trail(30, i * 30 * 0.35));
    await box.settled();
    expect(sent).toHaveLength(1);
    expect(sent[0].length).toBeGreaterThan(190);
    await box.endRun();
    expect(sent.flat()).toHaveLength(300);
  });

  it('keeps a failed send and sends it with the next one, in order', async () => {
    const { box, sent, state } = outbox();
    state.failing = true;
    box.add(trail(10));
    await box.endRun();
    expect(sent).toHaveLength(0);
    state.failing = false;
    box.add(trail(5, 100));
    await box.endRun();
    expect(sent.map((s) => s.length)).toEqual([10, 5]);
  });

  it('drops the oldest failed sends beyond the most it holds', async () => {
    const { box, sent, state } = outbox();
    state.failing = true;
    for (let i = 1; i <= 5; i++) {
      box.add(trail(i));
      await box.endRun();
    }
    state.failing = false;
    await box.endRun();
    expect(sent.map((s) => s.length)).toEqual([3, 4, 5]);
  });

  it('sends one at a time', async () => {
    let inFlight = 0;
    let most = 0;
    const box = new MarksOutbox(
      async () => {
        inFlight++;
        most = Math.max(most, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight--;
        return true;
      },
      { sendBytes: 1000, maxHeldSends: 3 },
    );
    box.add(trail(10));
    const first = box.endRun();
    box.add(trail(10, 50));
    await Promise.all([first, box.endRun()]);
    expect(most).toBe(1);
  });

  it('gives what is unsent for the page closing, small enough to go with it', () => {
    const { box } = outbox(48 * 1024);
    box.add(trail(2000));
    const last = box.takeUnsent();
    expect(last).not.toBeNull();
    expect(last!.byteLength).toBeLessThanOrEqual(64 * 1024);
    expect(unpackSegments(last!)).toHaveLength(2000);
    expect(box.takeUnsent()).toBeNull();
  });
});
