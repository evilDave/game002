import { beforeEach, describe, expect, it } from 'vitest';
import { packSegments } from '../shared/segmentCodec';
import type { RunEnding } from '../shared/protocol';
import { HttpError, RecordsService } from './service';
import { MemoryStorage } from './storage';
import type { TrackInfo } from './tracks';

const TRACK = 'test1';
const OTHER = 'test2';
const info = (key: string): TrackInfo => ({
  key,
  widthM: 100,
  heightM: 50,
  minTimeSeconds: 10,
  gates: 9,
  tiles: { widthM: 100, heightM: 50, pixelsPerMetre: 10, tileSizePx: 64, tyreWidthM: 0.24 },
});
const line = packSegments([{ x1: 10, y1: 10, x2: 10.35, y2: 10, alpha: 0.5, surface: 'tarmac' }]);

let clock: number;
let service: RecordsService;

beforeEach(() => {
  clock = 1_000_000;
  service = new RecordsService(
    new MemoryStorage(),
    new Map([
      [TRACK, info(TRACK)],
      [OTHER, info(OTHER)],
    ]),
    { now: () => clock, random: () => 0.5, allowClear: false },
  );
});

/** Logs a run a minute after the last, as the game does when it ends. */
function drive(
  ending: RunEnding,
  seconds: number,
  { who = 'alice', track = TRACK, gates = 9, tuned = false } = {},
): void {
  clock += 60_000;
  service.logRun(track, who, { ending, elapsedSeconds: seconds, gatesCleared: gates, tuned });
}

const recent = (who = 'alice') => service.recentRuns(TRACK, who).runs;

describe('recent runs', () => {
  it('gives the player’s own runs on the track, newest first, with the server’s time', () => {
    drive('finished', 70);
    drive('restarted', 12, { gates: 3 });
    expect(service.recentRuns(TRACK, 'alice')).toEqual({
      now: clock,
      runs: [
        {
          endedAt: clock,
          ending: 'restarted',
          timeSeconds: null,
          gatesCleared: 3,
          gatesTotal: 9,
          tuned: false,
          newBest: false,
        },
        {
          endedAt: clock - 60_000,
          ending: 'finished',
          timeSeconds: 70,
          gatesCleared: 9,
          gatesTotal: 9,
          tuned: false,
          newBest: true,
        },
      ],
    });
  });

  it('never gives another player’s runs, nor runs on another track', () => {
    drive('finished', 70, { who: 'bob' });
    drive('finished', 65, { track: OTHER });
    expect(recent()).toEqual([]);
    drive('left', 5, { gates: 0 });
    expect(recent()).toHaveLength(1);
    expect(recent('bob')).toHaveLength(1);
    expect(recent('bob')[0].timeSeconds).toBe(70);
  });

  it('gives the last five', () => {
    for (let i = 1; i <= 7; i++) drive('restarted', i, { gates: 0 });
    expect(recent().map((run) => run.endedAt)).toEqual(
      [0, 1, 2, 3, 4].map((i) => clock - i * 60_000),
    );
  });

  it('stars each finish faster than every earlier one', () => {
    drive('finished', 70);
    drive('finished', 72);
    drive('finished', 68);
    drive('finished', 68);
    expect(recent().map((run) => run.newBest)).toEqual([false, true, false, true]);
  });

  it('never stars a tuned run, nor counts it against later ones', () => {
    drive('finished', 70);
    drive('finished', 50, { tuned: true });
    drive('finished', 65);
    expect(recent().map((run) => run.newBest)).toEqual([true, false, true]);
  });

  it('does not star a finish when a best kept from before it started is as fast', () => {
    // A best kept before runs were logged: no finish in the log beats it.
    service.run(TRACK, 'alice', 60, line);
    drive('finished', 70);
    drive('finished', 58);
    expect(recent().map((run) => run.newBest)).toEqual([true, false]);
  });

  it('stars a finish whose best was kept after it ended', () => {
    // The game logs the finish, then sends it as the new best.
    drive('finished', 70);
    clock += 50;
    service.run(TRACK, 'alice', 70, line);
    expect(recent()[0].newBest).toBe(true);
  });

  it('refuses an unknown track', () => {
    expect(() => service.recentRuns('nope', 'alice')).toThrow(HttpError);
  });
});
