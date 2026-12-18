import { beforeEach, describe, expect, it } from 'vitest';
import { HttpError, RecordsService } from './service';
import { MemoryStorage } from './storage';
import type { TrackInfo } from './tracks';
import type { Visitor } from './visitor';

const TRACK = 'test1';
const track: TrackInfo = {
  key: TRACK,
  widthM: 100,
  heightM: 50,
  minTimeSeconds: 10,
  gates: 9,
  tiles: { widthM: 100, heightM: 50, pixelsPerMetre: 10, tileSizePx: 64, tyreWidthM: 0.24 },
};
const HOME: Visitor = { ip: '203.0.113.7', country: 'NZ', city: 'Wellington' };
const AWAY: Visitor = { ip: '198.51.100.2', country: 'AU', city: 'Sydney' };

let clock: number;
let storage: MemoryStorage;
let service: RecordsService;

beforeEach(() => {
  clock = 1_000_000;
  storage = new MemoryStorage();
  service = new RecordsService(storage, new Map([[TRACK, track]]), {
    now: () => clock,
    random: () => 0.5,
    allowClear: false,
  });
});

function refusal(run: () => unknown): number {
  try {
    run();
  } catch (error) {
    if (error instanceof HttpError) return error.status;
    throw error;
  }
  throw new Error('Expected a refusal');
}

describe('seeing players', () => {
  it('keeps a new player with their first visit and where they came from', () => {
    service.see('alice', HOME, { visit: true });
    expect(storage.players()).toEqual([
      expect.objectContaining({
        keyHash: 'alice',
        name: 'Driver 5500',
        firstSeen: 1_000_000,
        lastSeen: 1_000_000,
        visits: 1,
        lastIp: HOME.ip,
        lastCountry: 'NZ',
        lastCity: 'Wellington',
        lastTrack: '',
        runs: 0,
        finishes: 0,
      }),
    ]);
  });

  it('counts only loads of the game as visits, and keeps the latest address', () => {
    service.see('alice', HOME, { visit: true });
    clock += 5000;
    service.see('alice', AWAY, { visit: false });
    clock += 5000;
    service.see('alice', AWAY, { visit: true });
    expect(storage.players()[0]).toMatchObject({
      firstSeen: 1_000_000,
      lastSeen: 1_010_000,
      visits: 2,
      lastIp: AWAY.ip,
      lastCountry: 'AU',
    });
  });

  it('keeps the track of the heartbeat', () => {
    service.here(TRACK, 'alice', HOME);
    expect(storage.players()[0]).toMatchObject({ lastTrack: TRACK, visits: 0 });
  });

  it('refuses a heartbeat for an unknown track', () => {
    expect(refusal(() => service.here('nope', 'alice', HOME))).toBe(404);
  });

  it('gives players kept before logging their first visit when they come back', () => {
    storage.savePlayer({ keyHash: 'old', name: 'Old', chosenName: true });
    expect(storage.players()[0]).toMatchObject({ firstSeen: null, lastSeen: null, visits: 0 });
    service.see('old', HOME, { visit: true });
    expect(storage.players()[0]).toMatchObject({ firstSeen: 1_000_000, visits: 1, name: 'Old' });
  });

  it('lists players last seen first', () => {
    service.see('alice', HOME, { visit: true });
    clock += 1000;
    service.see('bob', HOME, { visit: true });
    expect(storage.players().map((p) => p.keyHash)).toEqual(['bob', 'alice']);
  });
});

describe('run logs', () => {
  const log = (body: unknown) => service.logRun(TRACK, 'alice', body);

  it('keeps a finished run, started its time before it ended by the server’s clock', () => {
    log({ ending: 'finished', elapsedSeconds: 74.2, gatesCleared: 9, tuned: false });
    expect(storage.runs(10)).toEqual([
      {
        keyHash: 'alice',
        name: 'Driver 5500',
        track: TRACK,
        startedAt: 1_000_000 - 74_200,
        endedAt: 1_000_000,
        ending: 'finished',
        timeSeconds: 74.2,
        gatesCleared: 9,
        gatesTotal: 9,
        tuned: false,
      },
    ]);
  });

  it('keeps no finish time for a run that did not finish', () => {
    log({ ending: 'restarted', elapsedSeconds: 20, gatesCleared: 3, tuned: true });
    expect(storage.runs(10)[0]).toMatchObject({
      ending: 'restarted',
      timeSeconds: null,
      startedAt: 1_000_000 - 20_000,
      gatesCleared: 3,
      tuned: true,
    });
  });

  it('counts runs and finishes per player', () => {
    log({ ending: 'restarted', elapsedSeconds: 20, gatesCleared: 3, tuned: false });
    log({ ending: 'finished', elapsedSeconds: 70, gatesCleared: 9, tuned: false });
    expect(storage.players()[0]).toMatchObject({ runs: 2, finishes: 1 });
    expect(storage.countRuns(0)).toEqual({ runs: 2, finishes: 1 });
    expect(storage.countRuns(1_000_001)).toEqual({ runs: 0, finishes: 0 });
  });

  it('lists runs newest first, up to a limit', () => {
    for (let i = 0; i < 3; i++) {
      clock += 1000;
      log({ ending: 'left', elapsedSeconds: i, gatesCleared: 0, tuned: false });
    }
    expect(storage.runs(2).map((r) => r.endedAt)).toEqual([1_003_000, 1_002_000]);
  });

  it.each([
    ['an unknown ending', { ending: 'crashed', elapsedSeconds: 1, gatesCleared: 0, tuned: false }],
    ['a negative time', { ending: 'left', elapsedSeconds: -1, gatesCleared: 0, tuned: false }],
    [
      'a time over an hour',
      { ending: 'left', elapsedSeconds: 3601, gatesCleared: 0, tuned: false },
    ],
    ['too many gates', { ending: 'left', elapsedSeconds: 1, gatesCleared: 12, tuned: false }],
    ['part of a gate', { ending: 'left', elapsedSeconds: 1, gatesCleared: 1.5, tuned: false }],
    ['no tuned flag', { ending: 'left', elapsedSeconds: 1, gatesCleared: 0 }],
    ['not an object', 'finished'],
  ])('refuses %s', (_, body) => {
    expect(refusal(() => log(body))).toBe(400);
    expect(storage.runs(10)).toEqual([]);
  });

  it('refuses an unknown track', () => {
    expect(
      refusal(() =>
        service.logRun('nope', 'alice', {
          ending: 'left',
          elapsedSeconds: 1,
          gatesCleared: 0,
          tuned: false,
        }),
      ),
    ).toBe(404);
  });
});
