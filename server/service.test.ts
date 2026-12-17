import { beforeEach, describe, expect, it } from 'vitest';
import { packSegments } from '../shared/segmentCodec';
import type { MarkSegment } from '../src/rules/marks';
import { HttpError, RecordsService } from './service';
import { MemoryStorage } from './storage';
import type { TrackInfo } from './tracks';

const TRACK = 'test1';
const track: TrackInfo = {
  key: TRACK,
  widthM: 100,
  heightM: 50,
  minTimeSeconds: 10,
  tiles: { widthM: 100, heightM: 50, pixelsPerMetre: 10, tileSizePx: 64, tyreWidthM: 0.24 },
};

/** A short line along y, at x, so lines can be told apart. */
function line(x: number): Uint8Array<ArrayBuffer> {
  const segments: MarkSegment[] = [0, 1, 2].map((i) => ({
    x1: x,
    y1: 10 + i * 0.35,
    x2: x,
    y2: 10 + (i + 1) * 0.35,
    alpha: 0.5,
    surface: 'tarmac',
  }));
  return packSegments(segments);
}

let clock: number;
let storage: MemoryStorage;
let service: RecordsService;

beforeEach(() => {
  clock = 1_000_000;
  storage = new MemoryStorage();
  service = new RecordsService(storage, new Map([[TRACK, track]]), {
    now: () => clock++,
    random: () => 0.5,
    allowClear: false,
  });
});

/** Runs a function expected to refuse, and gives the HTTP status it refused with. */
async function refusal(run: () => unknown): Promise<number> {
  try {
    await run();
  } catch (error) {
    if (error instanceof HttpError) return error.status;
    throw error;
  }
  throw new Error('Expected a refusal');
}

describe('players', () => {
  it('gives a new player a suggested name they have not chosen', () => {
    expect(service.player('alice')).toEqual({ name: 'Driver 5500', chosenName: false });
    expect(storage.player('alice')).toMatchObject({ name: 'Driver 5500', chosenName: false });
  });

  it('keeps a player the same on later visits', () => {
    service.player('alice');
    service.rename('alice', { name: 'Alice' });
    expect(service.player('alice')).toEqual({ name: 'Alice', chosenName: true });
  });

  it('renames a player with the cleaned name', () => {
    expect(service.rename('alice', { name: '  Fast   Alice ' })).toEqual({
      name: 'Fast Alice',
      chosenName: true,
    });
  });

  it('refuses a name it cannot keep, leaving the name as it was', async () => {
    service.player('alice');
    expect(await refusal(() => service.rename('alice', { name: '' }))).toBe(400);
    expect(await refusal(() => service.rename('alice', { name: 'x'.repeat(21) }))).toBe(400);
    expect(await refusal(() => service.rename('alice', 'Alice'))).toBe(400);
    expect(service.player('alice').name).toBe('Driver 5500');
  });
});

describe('runs and the leaderboard', () => {
  it('keeps a first finish as the player best', () => {
    expect(service.run(TRACK, 'alice', 60, line(1))).toEqual({ best: true });
    expect(service.board(TRACK, 'alice')).toEqual({
      top: [{ place: 1, name: 'Driver 5500', timeSeconds: 60, you: true }],
      you: { place: 1, name: 'Driver 5500', timeSeconds: 60, you: true },
    });
  });

  it('keeps a faster finish and its line, but not a slower one', () => {
    service.run(TRACK, 'alice', 60, line(1));
    expect(service.run(TRACK, 'alice', 65, line(2))).toEqual({ best: false });
    expect(service.line(TRACK, 'mine', 'alice')).toEqual(line(1));
    expect(service.run(TRACK, 'alice', 55, line(3))).toEqual({ best: true });
    expect(service.line(TRACK, 'mine', 'alice')).toEqual(line(3));
    expect(service.board(TRACK, 'alice').you?.timeSeconds).toBe(55);
  });

  it('ranks fastest first, and equal times by who set them first', () => {
    service.run(TRACK, 'carol', 70, line(1));
    service.run(TRACK, 'alice', 60, line(2));
    service.run(TRACK, 'bob', 60, line(3));
    service.rename('bob', { name: 'Bob' });
    const board = service.board(TRACK, 'bob');
    expect(board.top.map((e) => [e.place, e.timeSeconds, e.you])).toEqual([
      [1, 60, false],
      [2, 60, true],
      [3, 70, false],
    ]);
    expect(board.top[1].name).toBe('Bob');
  });

  it('shows the top 10, and the player own place below them', () => {
    for (let i = 0; i < 12; i++) service.run(TRACK, `p${i}`, 50 + i, line(i));
    const board = service.board(TRACK, 'p11');
    expect(board.top).toHaveLength(10);
    expect(board.top.every((e) => !e.you)).toBe(true);
    expect(board.you).toMatchObject({ place: 12, timeSeconds: 61, you: true });
  });

  it('has no entry for a player without a time', () => {
    service.run(TRACK, 'alice', 60, line(1));
    expect(service.board(TRACK, 'bob').you).toBeNull();
  });

  it('shows a rename on every entry of the player', () => {
    service.run(TRACK, 'alice', 60, line(1));
    service.rename('alice', { name: 'Alice' });
    expect(service.board(TRACK, 'bob').top[0].name).toBe('Alice');
  });

  it('gives the record holder line', () => {
    service.run(TRACK, 'alice', 60, line(1));
    service.run(TRACK, 'bob', 55, line(2));
    expect(service.line(TRACK, 'record', 'alice')).toEqual(line(2));
    expect(service.line(TRACK, 'mine', 'carol')).toBeUndefined();
  });

  it('refuses unknown tracks', async () => {
    expect(await refusal(() => service.run('nope', 'alice', 60, line(1)))).toBe(404);
    expect(await refusal(() => service.board('nope', 'alice'))).toBe(404);
  });

  it('refuses unbelievable times, leaving the board as it was', async () => {
    expect(await refusal(() => service.run(TRACK, 'alice', 9, line(1)))).toBe(400);
    expect(await refusal(() => service.run(TRACK, 'alice', 4000, line(1)))).toBe(400);
    expect(service.board(TRACK, 'alice').top).toEqual([]);
  });

  it('refuses lines that are too big, broken or off the map', async () => {
    const huge = new Uint8Array(1024 * 1024 + 1);
    expect(await refusal(() => service.run(TRACK, 'alice', 60, huge))).toBe(413);
    expect(await refusal(() => service.run(TRACK, 'alice', 60, line(1).subarray(0, 7)))).toBe(400);
    expect(await refusal(() => service.run(TRACK, 'alice', 60, line(500)))).toBe(400);
  });
});

describe('clearing', () => {
  it('is refused unless allowed', async () => {
    service.run(TRACK, 'alice', 60, line(1));
    expect(await refusal(() => service.clear(TRACK))).toBe(403);
    expect(service.board(TRACK, 'alice').top).toHaveLength(1);
  });

  it('forgets the track records when allowed, keeping the players', () => {
    const local = new RecordsService(storage, new Map([[TRACK, track]]), {
      now: () => clock++,
      random: () => 0.5,
      allowClear: true,
    });
    local.run(TRACK, 'alice', 60, line(1));
    local.rename('alice', { name: 'Alice' });
    local.clear(TRACK);
    expect(local.board(TRACK, 'alice').top).toEqual([]);
    expect(local.player('alice').name).toBe('Alice');
  });
});
