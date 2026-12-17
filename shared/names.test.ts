import { describe, expect, it } from 'vitest';
import { cleanName, MAX_NAME_LENGTH, suggestName } from './names';

describe('cleanName', () => {
  it('trims and collapses spaces', () => {
    expect(cleanName('  Fast   Dave ')).toBe('Fast Dave');
  });

  it('turns tabs and new lines into single spaces', () => {
    expect(cleanName('Fast\t\nDave')).toBe('Fast Dave');
  });

  it('refuses an empty name', () => {
    expect(cleanName('')).toBeUndefined();
    expect(cleanName('   ')).toBeUndefined();
  });

  it('allows up to 20 characters, counting an emoji as one', () => {
    expect(MAX_NAME_LENGTH).toBe(20);
    expect(cleanName('a'.repeat(20))).toBe('a'.repeat(20));
    expect(cleanName('a'.repeat(21))).toBeUndefined();
    expect(cleanName('🏎'.repeat(20))).toBe('🏎'.repeat(20));
  });

  it('refuses control characters', () => {
    expect(cleanName('Dave\u0000')).toBeUndefined();
    expect(cleanName('Dave\u202e')).toBeUndefined();
  });

  it('refuses anything that is not text', () => {
    expect(cleanName(42)).toBeUndefined();
    expect(cleanName(null)).toBeUndefined();
  });
});

describe('suggestName', () => {
  it('suggests "Driver" and four digits', () => {
    expect(suggestName(() => 0)).toBe('Driver 1000');
    expect(suggestName(() => 0.99999)).toBe('Driver 9999');
    expect(cleanName(suggestName(Math.random))).toMatch(/^Driver \d{4}$/);
  });
});
