import { describe, expect, it } from 'vitest';
import type { RecentRun } from '../../shared/protocol';
import { addRecentRun, onLocalClock, recentRunsHtml, runResult, timeAgo } from './recentRuns';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const run = (fields: Partial<RecentRun> = {}): RecentRun => ({
  endedAt: 0,
  ending: 'finished',
  timeSeconds: 70.25,
  gatesCleared: 9,
  gatesTotal: 9,
  tuned: false,
  newBest: false,
  ...fields,
});

/** The text of each row as the player reads it: its cells joined by " | ". */
function rows(html: string): string[] {
  return (html.match(/<tr[^>]*>.*?<\/tr>/gs) ?? []).map((row) =>
    [...row.matchAll(/<td[^>]*>(.*?)<\/td>/gs)]
      .map(([, cell]) => cell.replace(/<[^>]*>/g, ''))
      .join(' | '),
  );
}

describe('timeAgo', () => {
  it.each([
    [0, 'just now'],
    [59_000, 'just now'],
    [MINUTE, '1 min ago'],
    [59 * MINUTE + 59_000, '59 min ago'],
    [HOUR, '1 hour ago'],
    [5 * HOUR + 30 * MINUTE, '5 hours ago'],
    [DAY, '1 day ago'],
    [12 * DAY, '12 days ago'],
  ])('says %i ms is %s', (ms, text) => {
    expect(timeAgo(ms)).toBe(text);
  });

  it('says a time a little ahead (clocks differ) is just now', () => {
    expect(timeAgo(-5000)).toBe('just now');
  });
});

describe('runResult', () => {
  it('gives a finish’s time', () => {
    expect(runResult(run())).toBe('1:10.25');
  });

  it('gives how a run that did not finish ended, and how far it got', () => {
    expect(runResult(run({ ending: 'restarted', timeSeconds: null, gatesCleared: 3 }))).toBe(
      'Restarted at 3 / 9 gates',
    );
    expect(runResult(run({ ending: 'left', timeSeconds: null, gatesCleared: 0 }))).toBe(
      'Left at 0 / 9 gates',
    );
  });
});

describe('recentRunsHtml', () => {
  it('lists the runs as given, with how long ago, the result and a mark', () => {
    const now = 10 * HOUR;
    const html = recentRunsHtml(
      [
        run({ endedAt: now - 30_000, newBest: true, timeSeconds: 68.5 }),
        run({ endedAt: now - 3 * MINUTE, ending: 'restarted', timeSeconds: null, gatesCleared: 4 }),
        run({ endedAt: now - 2 * HOUR, tuned: true }),
      ],
      now,
    );
    expect(rows(html)).toEqual([
      'just now | 1:08.50 | ★',
      '3 min ago | Restarted at 4 / 9 gates | ',
      '2 hours ago | 1:10.25 | tuned',
    ]);
  });

  it('marks a new best’s row, so it shows in the best line’s colour', () => {
    expect(recentRunsHtml([run({ newBest: true })], 0)).toContain('<tr class="best">');
  });

  it('says so when there are no runs yet', () => {
    expect(recentRunsHtml([], 0)).toBe('<p class="recent-empty">No runs yet</p>');
  });
});

describe('addRecentRun', () => {
  it('puts the new run first and keeps no more than the limit', () => {
    const runs = [1, 2, 3].map((i) => run({ endedAt: i }));
    expect(addRecentRun(runs, run({ endedAt: 4 }), 3).map((r) => r.endedAt)).toEqual([4, 1, 2]);
  });
});

describe('onLocalClock', () => {
  it('moves the server’s times onto this device’s clock', () => {
    const answer = { now: 1000 * MINUTE, runs: [run({ endedAt: 990 * MINUTE })] };
    expect(onLocalClock(answer, 1003 * MINUTE)).toEqual([run({ endedAt: 993 * MINUTE })]);
  });
});
