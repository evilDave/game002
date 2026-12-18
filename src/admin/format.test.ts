import { describe, expect, it } from 'vitest';
import { ago, place } from './format';

const S = 1000;
const MIN = 60 * S;
const H = 60 * MIN;
const DAY = 24 * H;

describe('ago', () => {
  it('says how long ago, in the largest whole unit', () => {
    const now = 100 * DAY;
    expect(ago(now - 5 * S, now)).toBe('5 s ago');
    expect(ago(now - 90 * S, now)).toBe('1 min ago');
    expect(ago(now - 3 * H - 5 * MIN, now)).toBe('3 h ago');
    expect(ago(now - 1 * DAY, now)).toBe('1 day ago');
    expect(ago(now - 12 * DAY, now)).toBe('12 days ago');
  });

  it('says "now" for no time at all, or a time ahead of the server', () => {
    expect(ago(1000, 1000)).toBe('now');
    expect(ago(2000, 1000)).toBe('now');
  });
});

describe('place', () => {
  it('gives the city and country, or what is known', () => {
    expect(place('Wellington', 'NZ')).toBe('Wellington, NZ');
    expect(place('', 'NZ')).toBe('NZ');
    expect(place('', '')).toBe('—');
  });
});
