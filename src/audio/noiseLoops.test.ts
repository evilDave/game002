import { describe, expect, it } from 'vitest';
import { createRandom } from '../random';
import { crunchSamples, jitterSamples, whiteNoiseSamples } from './noiseLoops';

describe('whiteNoiseSamples', () => {
  it('fills every sample between -1 and 1', () => {
    const samples = whiteNoiseSamples(1000, createRandom(1));
    expect(samples).toHaveLength(1000);
    expect(samples.every((x) => x >= -1 && x <= 1)).toBe(true);
    expect(samples.some((x) => x !== 0)).toBe(true);
  });
});

describe('crunchSamples', () => {
  const settings = { stonesPerSecond: 200, stoneSeconds: 0.004 };

  it('is the same for the same seed', () => {
    const a = crunchSamples(8000, 1, settings, createRandom(7));
    const b = crunchSamples(8000, 1, settings, createRandom(7));
    expect(a).toEqual(b);
  });

  it('is clicks with quiet between them, about as many as asked for', () => {
    const samples = crunchSamples(8000, 1, settings, createRandom(3));
    expect(samples.every((x) => x >= -1 && x <= 1)).toBe(true);
    const silent = samples.filter((x) => x === 0).length / samples.length;
    expect(silent).toBeGreaterThan(0.2);
    expect(silent).toBeLessThan(0.8);
  });
});

describe('jitterSamples', () => {
  it('wanders smoothly between -1 and 1, the same for the same seed', () => {
    const a = jitterSamples(8000, 1, 20, createRandom(5));
    expect(a).toEqual(jitterSamples(8000, 1, 20, createRandom(5)));
    expect(a.every((x) => x >= -1 && x <= 1)).toBe(true);
    // Smooth: neighbouring samples barely differ at 20 new points a second.
    const biggestStep = Math.max(...a.slice(1).map((x, i) => Math.abs(x - a[i])));
    expect(biggestStep).toBeLessThan(0.02);
    expect(Math.max(...a) - Math.min(...a)).toBeGreaterThan(0.5);
  });

  it('ends where it starts, so the loop has no jump', () => {
    const a = jitterSamples(8000, 1, 20, createRandom(9));
    expect(Math.abs(a[a.length - 1] - a[0])).toBeLessThan(0.02);
  });
});
