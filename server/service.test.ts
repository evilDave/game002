import { beforeEach, describe, expect, it } from 'vitest';
import { gunzip } from '../shared/gzip';
import { MarkTiles } from '../shared/markRaster';
import { SurfaceMap } from '../shared/surfaceMap';
import { TRACK_CREW_CONFIG } from '../src/config/crew';
import { packSegments, unpackSegments } from '../shared/segmentCodec';
import { unpackTileBundle } from '../shared/tileBundle';
import { SURFACE_CONFIG } from '../src/config/surfaces';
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
  gates: 9,
  tiles: { widthM: 100, heightM: 50, pixelsPerMetre: 10, tileSizePx: 64, tyreWidthM: 0.24 },
};

/** The same track with the track crew: tarmac north of y = 40 m, grass south of it. */
const CREWED = 'test2';
const crewedTrack: TrackInfo = {
  ...track,
  key: CREWED,
  surfaces: new SurfaceMap(track.tiles, (_x, y) => ({ tarmac: y > 40 ? 1 : 0, gravel: 0 })),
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
  service = new RecordsService(
    storage,
    new Map([
      [TRACK, track],
      [CREWED, crewedTrack],
    ]),
    {
      now: () => clock++,
      random: () => 0.5,
      allowClear: false,
    },
  );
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
      top: [{ place: 1, name: 'Driver 5500', timeSeconds: 60, you: true, splits: null }],
      you: { place: 1, name: 'Driver 5500', timeSeconds: 60, you: true, splits: null },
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

  it('keeps the splits sent with a best, and gives them out on the board', () => {
    const splits = [5, 10, 15, 20, 25, 30, 35, 40, 60];
    service.run(TRACK, 'alice', 60, line(1), splits);
    service.run(TRACK, 'bob', 70, line(2));
    const board = service.board(TRACK, 'bob');
    expect(board.top[0].splits).toEqual(splits);
    expect(board.you?.splits).toBeNull();
  });

  it('replaces the splits with a faster best’s, and keeps them with a slower finish', () => {
    service.run(TRACK, 'alice', 60, line(1), [5, 10, 15, 20, 25, 30, 35, 40, 60]);
    service.run(TRACK, 'alice', 65, line(2), [4, 10, 15, 20, 25, 30, 35, 40, 65]);
    expect(service.board(TRACK, 'alice').you?.splits?.[0]).toBe(5);
    service.run(TRACK, 'alice', 55, line(3), [3, 10, 15, 20, 25, 30, 35, 40, 55]);
    expect(service.board(TRACK, 'alice').you?.splits?.[0]).toBe(3);
  });

  it('gives the splits of a player below the top of the board', () => {
    for (let i = 0; i < 11; i++) service.run(TRACK, `p${i}`, 50 + i, line(i));
    service.run(TRACK, 'slow', 70, line(1), [5, 10, 15, 20, 25, 30, 35, 40, 70]);
    expect(service.board(TRACK, 'slow').you?.splits?.[8]).toBe(70);
  });

  it('refuses splits that could not have been driven, keeping no best', async () => {
    expect(await refusal(() => service.run(TRACK, 'alice', 60, line(1), [5, 60]))).toBe(400);
    expect(
      await refusal(() =>
        service.run(TRACK, 'alice', 60, line(1), [5, 10, 15, 20, 25, 30, 35, 40, 61]),
      ),
    ).toBe(400);
    expect(service.board(TRACK, 'alice').you).toBeNull();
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

/** A wheel's trail of pieces heading east from (x, y). */
function trail(x: number, y: number, count = 10): MarkSegment[] {
  return Array.from({ length: count }, (_, i) => ({
    x1: x + i * 0.35,
    y1: y,
    x2: x + (i + 1) * 0.35,
    y2: y,
    alpha: 0.4,
    surface: 'grass' as const,
  }));
}

/** The tiles the server has changed since a version, unzipped, by index. */
async function tilesSince(since: number, key = TRACK) {
  const bundle = unpackTileBundle(await service.tilesSince(key, since));
  const tiles = new Map<number, Uint8Array>();
  for (const tile of bundle.tiles) tiles.set(tile.index, await gunzip(new Uint8Array(tile.data)));
  return { version: bundle.version, tiles };
}

describe('shared tyre marks', () => {
  // The test track is 1000 × 500 pixels in 64-pixel tiles: 16 columns, 8 rows.

  it('draws marks into the tiles exactly as the game draws them', async () => {
    const packed = packSegments(trail(2, 45));
    expect(await service.addMarks(TRACK, packed)).toEqual({ version: 1 });
    const { version, tiles } = await tilesSince(0);
    expect(version).toBe(1);
    expect([...tiles.keys()]).toEqual([0]);

    const game = new MarkTiles(track.tiles);
    for (const s of unpackSegments(packed)) {
      game.draw(s, SURFACE_CONFIG[s.surface].markColour, s.alpha);
    }
    expect(tiles.get(0)).toEqual(new Uint8Array(game.pixels(0)!.buffer));
  });

  it('lays new marks over the ones already there', async () => {
    await service.addMarks(TRACK, packSegments(trail(2, 45)));
    const once = (await tilesSince(0)).tiles.get(0)!;
    await service.addMarks(TRACK, packSegments(trail(2, 45)));
    const twice = (await tilesSince(0)).tiles.get(0)!;
    // Pixel under the trail, at x = 4 m, y = 45 m: column 40, row 50 (just below the line).
    const alpha = (pixels: Uint8Array) => pixels[(50 * 64 + 40) * 4 + 3];
    expect(alpha(once)).toBeGreaterThan(0);
    expect(alpha(twice)).toBeGreaterThan(alpha(once));
  });

  it('gives only the tiles changed since a version', async () => {
    await service.addMarks(TRACK, packSegments(trail(2, 45)));
    await service.addMarks(TRACK, packSegments(trail(66, 10)));
    const all = await tilesSince(0);
    expect(all.version).toBe(2);
    expect([...all.tiles.keys()].sort((a, b) => a - b)).toEqual([0, 6 * 16 + 10]);
    const later = await tilesSince(1);
    expect([...later.tiles.keys()]).toEqual([6 * 16 + 10]);
    expect((await tilesSince(2)).tiles.size).toBe(0);
  });

  it('loses no marks when two sends arrive together', async () => {
    const once = new RecordsService(new MemoryStorage(), new Map([[TRACK, track]]), {
      now: () => clock++,
      random: () => 0.5,
      allowClear: false,
    });
    await once.addMarks(TRACK, packSegments(trail(2, 45)));
    await once.addMarks(TRACK, packSegments(trail(2, 45)));
    const expected = unpackTileBundle(await once.tilesSince(TRACK, 0));

    await Promise.all([
      service.addMarks(TRACK, packSegments(trail(2, 45))),
      service.addMarks(TRACK, packSegments(trail(2, 45))),
    ]);
    const together = unpackTileBundle(await service.tilesSince(TRACK, 0));
    expect(together.version).toBe(2);
    expect(await gunzip(new Uint8Array(together.tiles[0].data))).toEqual(
      await gunzip(new Uint8Array(expected.tiles[0].data)),
    );
  });

  it('keeps the version when nothing was drawn', async () => {
    expect(await service.addMarks(TRACK, packSegments([]))).toEqual({ version: 0 });
  });

  it('keeps a single version count however many tiles change together', async () => {
    const across = trail(5, 45, 40); // 5 m to 19 m: crosses from tile 0 into tiles 1 and 2.
    expect(await service.addMarks(TRACK, packSegments(across))).toEqual({ version: 1 });
    expect((await tilesSince(0)).tiles.size).toBe(3);
  });

  it('refuses marks that are too big, broken or off the map', async () => {
    const huge = new Uint8Array(64 * 1024 + 1);
    expect(await refusal(() => service.addMarks(TRACK, huge))).toBe(413);
    expect(await refusal(() => service.addMarks(TRACK, new Uint8Array([1, 2, 3])))).toBe(400);
    expect(await refusal(() => service.addMarks(TRACK, packSegments(trail(500, 10))))).toBe(400);
    expect(await refusal(() => service.addMarks('nope', packSegments(trail(2, 45))))).toBe(404);
  });

  it('forgets the tiles when cleared', async () => {
    const local = new RecordsService(storage, new Map([[TRACK, track]]), {
      now: () => clock++,
      random: () => 0.5,
      allowClear: true,
    });
    await local.addMarks(TRACK, packSegments(trail(2, 45)));
    local.clear(TRACK);
    const bundle = unpackTileBundle(await local.tilesSince(TRACK, 0));
    expect(bundle).toEqual({ version: 0, tiles: [] });
  });
});

describe('a hidden player', () => {
  beforeEach(() => {
    service.run(TRACK, 'alice', 50, line(1));
    service.run(TRACK, 'bob', 60, line(2));
    service.run(TRACK, 'carol', 70, line(3));
    storage.saveStanding('alice', { hidden: true, banned: false });
  });

  it('is left off everyone else’s board, and is never the record', () => {
    const board = service.board(TRACK, 'bob');
    expect(board.top.map((e) => [e.place, e.timeSeconds])).toEqual([
      [1, 60],
      [2, 70],
    ]);
    expect(service.line(TRACK, 'record', 'carol')).toEqual(line(2));
  });

  it('still sees their own time, line and place among the others', () => {
    const board = service.board(TRACK, 'alice');
    expect(board.top.some((e) => e.you)).toBe(false);
    expect(board.you).toMatchObject({ place: 1, timeSeconds: 50, you: true });
    expect(service.line(TRACK, 'mine', 'alice')).toEqual(line(1));
    expect(service.board(TRACK, 'carol').you).toMatchObject({ place: 2 });
  });

  it('still has their runs kept', () => {
    expect(service.run(TRACK, 'alice', 45, line(1))).toEqual({ best: true });
    expect(storage.best(TRACK, 'alice')?.timeSeconds).toBe(45);
  });
});

describe('a banned player', () => {
  const from = { ip: '203.0.113.9', country: 'NZ', city: 'Napier' };

  it('is refused, and each refusal is counted with when and where from', () => {
    service.player('mallory');
    expect(service.refuses('mallory', from, { visit: true })).toBe(false);
    storage.saveStanding('mallory', { hidden: false, banned: true });
    expect(service.refuses('mallory', from, { visit: true })).toBe(true);
    expect(service.refuses('mallory', from, { visit: false })).toBe(true);
    expect(storage.players()[0]).toMatchObject({
      refused: 2,
      lastRefused: expect.any(Number),
      visits: 1,
      lastIp: from.ip,
      lastCity: 'Napier',
    });
  });

  it('is not made a player by being checked', () => {
    expect(service.refuses('nobody', from, { visit: true })).toBe(false);
    expect(storage.player('nobody')).toBeUndefined();
  });
});

describe('a picture cleared by the admin', () => {
  it('tells a game holding an older picture to wipe it', async () => {
    await service.addMarks(TRACK, packSegments(trail(10, 10)));
    await service.addMarks(TRACK, packSegments(trail(10, 20)));
    expect(service.mustWipe(TRACK, 2)).toBe(false);
    storage.clearMarks(TRACK);
    expect(storage.trackVersion(TRACK)).toBe(3);
    expect(service.mustWipe(TRACK, 0)).toBe(false);
    expect(service.mustWipe(TRACK, 2)).toBe(true);
    expect(service.mustWipe(TRACK, 3)).toBe(false);
    expect((await tilesSince(2)).tiles.size).toBe(0);
    await service.addMarks(TRACK, packSegments(trail(10, 10)));
    const after = await tilesSince(2);
    expect(after.version).toBe(4);
    expect(after.tiles).toEqual((await tilesSince(0)).tiles);
    expect(after.tiles.size).toBeGreaterThan(0);
  });
});

describe('the track crew', () => {
  /** A dark trail on the tarmac (north of 40 m) and one on the grass. */
  const tarmacTrail = () =>
    trail(2, 45).map((s) => ({ ...s, alpha: 0.9, surface: 'tarmac' as const }));
  const grassTrail = () => trail(2, 30).map((s) => ({ ...s, alpha: 0.9 }));
  // Under the tarmac trail at x = 4 m, y = 45 m: tile 0, column 40, row 50; under the grass one
  // at y = 30 m: row 200, tile 3 × 16 = 48, row 8 of it.
  const tarmacAlpha = (pixels: Uint8Array) => pixels[(50 * 64 + 40) * 4 + 3];
  const grassAlpha = (pixels: Uint8Array) => pixels[(8 * 64 + 40) * 4 + 3];
  const most = Math.round(TRACK_CREW_CONFIG.tarmacMostAlpha * 255);

  it('draws marks with the most, exactly as the game does', async () => {
    const packed = packSegments([...tarmacTrail(), ...tarmacTrail()]);
    await service.addMarks(CREWED, packed);
    const { tiles } = await tilesSince(0, CREWED);
    const game = new MarkTiles(track.tiles, {
      surfaces: crewedTrack.surfaces!,
      settings: TRACK_CREW_CONFIG,
    });
    for (const s of unpackSegments(packed)) {
      game.draw(s, SURFACE_CONFIG[s.surface].markColour, s.alpha);
    }
    expect(tiles.get(0)).toEqual(new Uint8Array(game.pixels(0)!.buffer));
    expect(tarmacAlpha(tiles.get(0)!)).toBe(most);
  });

  it('fades the tarmac on a visit, leaves the grass, and makes one new version', async () => {
    await service.addMarks(CREWED, packSegments([...tarmacTrail(), ...grassTrail()]));
    const before = await tilesSince(0, CREWED);
    await service.maintain({ force: false });
    const after = await tilesSince(before.version, CREWED);
    expect(after.version).toBe(before.version + 1);
    // Only the tile with tarmac in it changed.
    expect([...after.tiles.keys()]).toEqual([0]);
    expect(tarmacAlpha(after.tiles.get(0)!)).toBe(
      Math.floor(most * TRACK_CREW_CONFIG.tarmacKeepShare),
    );
    expect(grassAlpha((await tilesSince(0, CREWED)).tiles.get(48)!)).toBe(
      grassAlpha(before.tiles.get(48)!),
    );
  });

  it('leaves a track with no surfaces, all grass, as it is', async () => {
    await service.addMarks(TRACK, packSegments(trail(2, 45)));
    await service.maintain({ force: false });
    expect((await tilesSince(0)).version).toBe(1);
  });

  it('does not visit a track again before the next visit time unless forced', async () => {
    await service.addMarks(CREWED, packSegments(tarmacTrail()));
    await service.maintain({ force: false });
    const once = await tilesSince(0, CREWED);
    clock += 30 * 60 * 1000;
    await service.maintain({ force: false });
    expect((await tilesSince(0, CREWED)).version).toBe(once.version);
    await service.maintain({ force: true });
    expect((await tilesSince(0, CREWED)).version).toBe(once.version + 1);
    clock += 25 * 60 * 60 * 1000;
    await service.maintain({ force: false });
    expect((await tilesSince(0, CREWED)).version).toBe(once.version + 2);
  });

  it('waits for marks being added before it visits', async () => {
    const marks = service.addMarks(CREWED, packSegments(tarmacTrail()));
    const visit = service.maintain({ force: false });
    await Promise.all([marks, visit]);
    const { tiles, version } = await tilesSince(0, CREWED);
    expect(version).toBe(2);
    expect(tarmacAlpha(tiles.get(0)!)).toBe(Math.floor(most * TRACK_CREW_CONFIG.tarmacKeepShare));
  });

  it('first comes at once, then at the next visit time', async () => {
    const now = clock;
    expect(service.nextVisitAt()).toBe(now);
    await service.maintain({ force: false });
    const next = service.nextVisitAt();
    expect(next).toBeGreaterThan(clock);
    expect(next - clock).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
  });

  it('is refused from the dev menu unless clearing is allowed', async () => {
    expect(await refusal(() => service.runCrewNow())).toBe(403);
  });
});
