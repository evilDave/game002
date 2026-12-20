import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Heartbeat, type Page } from './heartbeat';

let visible: boolean;
let onChange: (() => void) | undefined;
const page: Page = {
  visible: () => visible,
  onVisibilityChange: (listener) => {
    onChange = listener;
  },
};
let beats: number;
let heartbeat: Heartbeat;

beforeEach(() => {
  vi.useFakeTimers();
  visible = true;
  beats = 0;
  heartbeat = new Heartbeat(() => beats++, 30_000, page);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Heartbeat', () => {
  it('beats at once on starting, then every 30 seconds', () => {
    heartbeat.start();
    expect(beats).toBe(1);
    vi.advanceTimersByTime(29_999);
    expect(beats).toBe(1);
    vi.advanceTimersByTime(1);
    expect(beats).toBe(2);
    vi.advanceTimersByTime(60_000);
    expect(beats).toBe(4);
  });

  it('starts only once', () => {
    heartbeat.start();
    heartbeat.start();
    vi.advanceTimersByTime(30_000);
    expect(beats).toBe(2);
  });

  it('does not beat while the page is hidden, and beats at once when it shows again', () => {
    heartbeat.start();
    visible = false;
    onChange?.();
    vi.advanceTimersByTime(90_000);
    expect(beats).toBe(1);
    visible = true;
    onChange?.();
    expect(beats).toBe(2);
    vi.advanceTimersByTime(30_000);
    expect(beats).toBe(3);
  });

  it('does not beat before it is started', () => {
    onChange?.();
    vi.advanceTimersByTime(60_000);
    expect(beats).toBe(0);
  });

  it('stops beating when stopped, even when the page shows again', () => {
    heartbeat.start();
    heartbeat.stop();
    vi.advanceTimersByTime(90_000);
    onChange?.();
    expect(beats).toBe(1);
  });
});
