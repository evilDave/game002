import { describe, expect, it } from 'vitest';
import { formatTime } from './formatTime';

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
