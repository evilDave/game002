import { describe, expect, it } from 'vitest';
import type { BoardEntry } from '../../shared/protocol';
import { recordSplits } from './sharedRecords';

const entry = (you: boolean, splits: number[] | null): BoardEntry => ({
  place: 1,
  name: 'Ann',
  timeSeconds: 30,
  you,
  splits,
});

describe('the record’s splits', () => {
  it('are the record’s when someone else holds it', () => {
    expect(recordSplits({ top: [entry(false, [10, 30])], you: null })).toEqual([10, 30]);
  });

  it('are none when the player holds the record, or there is none', () => {
    const mine = entry(true, [10, 30]);
    expect(recordSplits({ top: [mine], you: mine })).toBeNull();
    expect(recordSplits({ top: [], you: null })).toBeNull();
  });
});
