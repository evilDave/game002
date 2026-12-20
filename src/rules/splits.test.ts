import { describe, expect, it } from 'vitest';
import { addSplit, checkSplits, compareSplit, splitOpacity, splitsForGates } from './splits';

describe('recording splits', () => {
  it('keeps the time at each gate, in order', () => {
    let splits: number[] = [];
    splits = addSplit(splits, 0, 4.2);
    splits = addSplit(splits, 1, 9.75);
    expect(splits).toEqual([4.2, 9.75]);
  });

  it('ignores a gate that is not the next one', () => {
    expect(addSplit([4.2], 0, 5)).toEqual([4.2]);
    expect(addSplit([4.2], 2, 12)).toEqual([4.2]);
  });

  it('leaves the splits it was given as they were', () => {
    const before = [4.2];
    addSplit(before, 1, 9);
    expect(before).toEqual([4.2]);
  });
});

describe('comparing a split', () => {
  const best = [5, 10, 15];
  const record = [4, 9, 14];

  it('is negative when ahead and positive when behind', () => {
    const shown = compareSplit(1, 9.5, { best, record, holdsRecord: false });
    expect(shown).toEqual([
      { against: 'best', delta: -0.5 },
      { against: 'record', delta: 0.5 },
    ]);
  });

  it('compares with the player’s own best alone, as the record, when they hold it', () => {
    expect(compareSplit(0, 6, { best, record: null, holdsRecord: true })).toEqual([
      { against: 'record', delta: 1 },
    ]);
  });

  it('compares with the best alone when there is no record (records kept in the browser)', () => {
    expect(compareSplit(2, 14, { best, record: null, holdsRecord: false })).toEqual([
      { against: 'best', delta: -1 },
    ]);
  });

  it('shows nothing against a run with no splits kept, or too few', () => {
    expect(compareSplit(0, 6, { best: null, record: null, holdsRecord: false })).toEqual([]);
    expect(compareSplit(3, 20, { best, record, holdsRecord: false })).toEqual([]);
    expect(compareSplit(1, 9, { best: null, record, holdsRecord: false })).toEqual([
      { against: 'record', delta: 0 },
    ]);
  });
});

describe('splits kept for a stage whose gates have since moved', () => {
  it('are used while they have one time per gate', () => {
    expect(splitsForGates([5, 10, 15], 3)).toEqual([5, 10, 15]);
  });

  it('are none once the stage has a different number of gates, or none were kept', () => {
    expect(splitsForGates([5, 10, 15], 4)).toBeNull();
    expect(splitsForGates(null, 3)).toBeNull();
  });
});

describe('a split’s flash', () => {
  const timing = { showSeconds: 2, fadeSeconds: 0.5 };

  it('shows fully, then fades away', () => {
    expect(splitOpacity(0, timing)).toBe(1);
    expect(splitOpacity(2, timing)).toBe(1);
    expect(splitOpacity(2.25, timing)).toBeCloseTo(0.5);
    expect(splitOpacity(2.5, timing)).toBe(0);
    expect(splitOpacity(10, timing)).toBe(0);
  });

  it('goes at once with no fade', () => {
    expect(splitOpacity(2.01, { showSeconds: 2, fadeSeconds: 0 })).toBe(0);
  });
});

describe('checking splits sent with a best', () => {
  it('takes one time per gate, rising, ending at the finish time', () => {
    expect(checkSplits([4, 9, 14.5], 3, 14.5)).toBe(true);
  });

  it('refuses splits that could not have been driven', () => {
    expect(checkSplits([4, 9], 3, 14.5)).toBe(false);
    expect(checkSplits([4, 9, 14.5, 20], 3, 14.5)).toBe(false);
    expect(checkSplits([9, 4, 14.5], 3, 14.5)).toBe(false);
    expect(checkSplits([4, 4, 14.5], 3, 14.5)).toBe(false);
    expect(checkSplits([0, 9, 14.5], 3, 14.5)).toBe(false);
    expect(checkSplits([4, 9, 14], 3, 14.5)).toBe(false);
    expect(checkSplits([4, Number.NaN, 14.5], 3, 14.5)).toBe(false);
    expect(checkSplits('4,9,14.5', 3, 14.5)).toBe(false);
  });
});
