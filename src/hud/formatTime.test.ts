import { describe, expect, it } from 'vitest';
import { formatSplit, formatTime } from './formatTime';

describe('formatTime', () => {
  it('shows minutes, seconds and hundredths', () => {
    expect(formatTime(62.351)).toBe('1:02.35');
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(9.999)).toBe('0:09.99');
    expect(formatTime(600)).toBe('10:00.00');
  });

  it('truncates rather than rounding up, like a stopwatch', () => {
    expect(formatTime(59.999)).toBe('0:59.99');
  });
});

describe('formatSplit', () => {
  it('shows seconds and hundredths, minus when ahead and plus when behind', () => {
    expect(formatSplit(-0.84)).toBe('-0.84');
    expect(formatSplit(1.2)).toBe('+1.20');
    expect(formatSplit(12.345)).toBe('+12.35');
  });

  it('shows no sign when level to the hundredth', () => {
    expect(formatSplit(0)).toBe('0.00');
    expect(formatSplit(-0.004)).toBe('0.00');
  });

  it('shows minutes beyond a minute', () => {
    expect(formatSplit(62.3)).toBe('+1:02.30');
    expect(formatSplit(-75)).toBe('-1:15.00');
  });
});
