import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_CONFIG, AdminService, Lockout, passwordMatches } from './admin';
import { MemoryStorage } from './storage';

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

describe('passwordMatches', () => {
  it('matches only the same password', async () => {
    expect(await passwordMatches('open sesame', 'open sesame')).toBe(true);
    expect(await passwordMatches('open sesam', 'open sesame')).toBe(false);
    expect(await passwordMatches('', 'open sesame')).toBe(false);
  });
});

describe('Lockout', () => {
  let clock: number;
  let lockout: Lockout;
  beforeEach(() => {
    clock = 0;
    lockout = new Lockout(() => clock);
  });

  it('locks an address out after five wrong tries within 15 minutes', () => {
    for (let i = 0; i < 4; i++) lockout.wrong('1.2.3.4');
    expect(lockout.locked('1.2.3.4')).toBe(false);
    lockout.wrong('1.2.3.4');
    expect(lockout.locked('1.2.3.4')).toBe(true);
    expect(lockout.locked('5.6.7.8')).toBe(false);
  });

  it('lets the address try again 15 minutes after its latest wrong try', () => {
    for (let i = 0; i < 5; i++) {
      lockout.wrong('1.2.3.4');
      clock += MINUTE;
    }
    // The latest wrong try was at 4 minutes; it is now 5.
    clock += 13 * MINUTE;
    expect(lockout.locked('1.2.3.4')).toBe(true);
    clock += MINUTE;
    expect(lockout.locked('1.2.3.4')).toBe(false);
  });

  it('forgets wrong tries older than 15 minutes', () => {
    for (let i = 0; i < 4; i++) lockout.wrong('1.2.3.4');
    clock += 15 * MINUTE + 1;
    lockout.wrong('1.2.3.4');
    expect(lockout.locked('1.2.3.4')).toBe(false);
  });
});

describe('AdminService', () => {
  let clock: number;
  let storage: MemoryStorage;
  let delays: number[];
  const make = (password: string | undefined) =>
    new AdminService(storage, new Map(), {
      password,
      now: () => clock,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });
  beforeEach(() => {
    clock = 1_000_000;
    storage = new MemoryStorage();
    delays = [];
  });

  it('gives a session for the right password', async () => {
    const admin = make('secret');
    const result = await admin.signIn({ password: 'secret' }, '1.2.3.4');
    expect(result.kind).toBe('signedIn');
    if (result.kind !== 'signedIn') return;
    expect(result.token).toMatch(/^[0-9a-f]{64}$/);
    expect(await admin.session(result.token)).toBe(true);
    expect(delays).toEqual([]);
  });

  it('keeps only the hash of a session’s token', async () => {
    const admin = make('secret');
    const result = await admin.signIn({ password: 'secret' }, '1.2.3.4');
    if (result.kind !== 'signedIn') throw new Error('not signed in');
    expect(storage.sessionExpiry(result.token)).toBeUndefined();
  });

  it('answers a wrong password after a delay', async () => {
    const admin = make('secret');
    expect((await admin.signIn({ password: 'guess' }, '1.2.3.4')).kind).toBe('wrong');
    expect(delays).toEqual([ADMIN_CONFIG.wrongPasswordDelayMs]);
  });

  it('refuses a locked-out address even with the right password', async () => {
    const admin = make('secret');
    for (let i = 0; i < 5; i++) await admin.signIn({ password: 'guess' }, '1.2.3.4');
    expect((await admin.signIn({ password: 'secret' }, '1.2.3.4')).kind).toBe('locked');
    expect((await admin.signIn({ password: 'secret' }, '5.6.7.8')).kind).toBe('signedIn');
  });

  it('refuses every sign-in when no password is set', async () => {
    expect((await make(undefined).signIn({ password: '' }, '1.2.3.4')).kind).toBe('notSetUp');
    expect((await make('').signIn({ password: '' }, '1.2.3.4')).kind).toBe('notSetUp');
  });

  it('refuses a sign-in it cannot read', async () => {
    expect((await make('secret').signIn('secret', '1.2.3.4')).kind).toBe('wrong');
  });

  it('keeps a session 30 days from its last use', async () => {
    const admin = make('secret');
    const result = await admin.signIn({ password: 'secret' }, '1.2.3.4');
    if (result.kind !== 'signedIn') throw new Error('not signed in');
    clock += 29 * DAY;
    expect(await admin.session(result.token)).toBe(true);
    clock += 29 * DAY;
    expect(await admin.session(result.token)).toBe(true);
    clock += 30 * DAY + 1;
    expect(await admin.session(result.token)).toBe(false);
    clock -= 30 * DAY;
    expect(await admin.session(result.token)).toBe(false);
  });

  it('ends a session on signing out', async () => {
    const admin = make('secret');
    const result = await admin.signIn({ password: 'secret' }, '1.2.3.4');
    if (result.kind !== 'signedIn') throw new Error('not signed in');
    await admin.signOut(result.token);
    expect(await admin.session(result.token)).toBe(false);
  });

  it('knows no session without a token', async () => {
    expect(await make('secret').session(undefined)).toBe(false);
    expect(await make('secret').session('made-up')).toBe(false);
  });
});

describe('overview', () => {
  const TRACK = 'test1';
  const HOME = { ip: '203.0.113.7', country: 'NZ', city: 'Wellington' };
  let clock: number;
  let storage: MemoryStorage;
  let admin: AdminService;
  // Noon, three days after 1970 began: "today" starts at 3 days.
  const NOON = 3 * DAY + 12 * 60 * MINUTE;

  beforeEach(() => {
    clock = NOON;
    storage = new MemoryStorage();
    const tracks = new Map([
      [
        TRACK,
        {
          key: TRACK,
          widthM: 100,
          heightM: 50,
          minTimeSeconds: 10,
          gates: 9,
          tiles: { widthM: 100, heightM: 50, pixelsPerMetre: 10, tileSizePx: 64, tyreWidthM: 0.24 },
        },
      ],
    ]);
    admin = new AdminService(storage, tracks, {
      password: 'secret',
      now: () => clock,
      sleep: async () => undefined,
    });
  });

  function player(keyHash: string, name: string, lastSeen: number | null): void {
    storage.savePlayer({ keyHash, name, chosenName: true });
    if (lastSeen !== null) storage.seePlayer(keyHash, { at: lastSeen, ...HOME, visit: true });
  }

  function run(keyHash: string, endedAt: number, ending: 'finished' | 'left'): void {
    storage.addRun({
      keyHash,
      track: TRACK,
      startedAt: endedAt - 60_000,
      endedAt,
      ending,
      timeSeconds: ending === 'finished' ? 60 : null,
      gatesCleared: 9,
      gatesTotal: 9,
      tuned: false,
    });
  }

  it('counts players by when they were last seen', () => {
    player('aaaaaaaaaaaa', 'Now', NOON - 30_000);
    player('bbbbbbbbbbbb', 'This morning', NOON - 6 * 60 * MINUTE);
    player('cccccccccccc', 'Two days ago', NOON - 2 * DAY);
    player('dddddddddddd', 'Last month', NOON - 30 * DAY);
    player('eeeeeeeeeeee', 'Never', null);
    const { counts, online } = admin.overview();
    expect(counts).toMatchObject({ players: 5, seenToday: 2, seenWeek: 3, online: 1 });
    expect(online.map((p) => p.name)).toEqual(['Now']);
  });

  it('counts runs and finishes, in all and today', () => {
    player('aaaaaaaaaaaa', 'A', NOON);
    run('aaaaaaaaaaaa', NOON - DAY, 'finished');
    run('aaaaaaaaaaaa', NOON - 1000, 'left');
    run('aaaaaaaaaaaa', NOON, 'finished');
    expect(admin.overview().counts).toMatchObject({
      runs: 3,
      finishes: 2,
      runsToday: 2,
      finishesToday: 1,
    });
  });

  it('shows players by a short id, never their whole key hash', () => {
    player('0123456789abcdef', 'A', NOON);
    run('0123456789abcdef', NOON, 'finished');
    const overview = admin.overview();
    expect(overview.players[0]).toMatchObject({ id: '01234567', name: 'A', ip: HOME.ip });
    expect(overview.runs[0]).toMatchObject({ id: '01234567', name: 'A' });
    expect(JSON.stringify(overview)).not.toContain('0123456789abcdef');
  });

  it('shows each track with its record and leaderboard', () => {
    player('aaaaaaaaaaaa', 'Fast', NOON);
    player('bbbbbbbbbbbb', 'Slow', NOON);
    const line = new Uint8Array(0);
    storage.saveBest(
      { track: TRACK, keyHash: 'bbbbbbbbbbbb', timeSeconds: 80, achievedAt: 1, splits: null },
      line,
    );
    storage.saveBest(
      { track: TRACK, keyHash: 'aaaaaaaaaaaa', timeSeconds: 70, achievedAt: 2, splits: null },
      line,
    );
    storage.saveTrackVersion(TRACK, 4);
    const { tracks, boards } = admin.overview();
    expect(tracks).toEqual([
      {
        track: TRACK,
        version: 4,
        bests: 2,
        tiles: 0,
        record: { name: 'Fast', id: 'aaaaaaaa', timeSeconds: 70 },
      },
    ]);
    expect(boards[0].entries.map((e) => [e.place, e.name])).toEqual([
      [1, 'Fast'],
      [2, 'Slow'],
    ]);
  });

  it('shows no record on a track nobody has finished', () => {
    expect(admin.overview().tracks[0].record).toBeNull();
  });
});

describe('actions', () => {
  const TRACK = 'test1';
  const ADMIN_AT = { ip: '198.51.100.1', country: 'NZ', city: 'Auckland' };
  const ALICE = 'a11ce000000000000000';
  const BOB = 'b0b00000000000000000';
  let clock: number;
  let storage: MemoryStorage;
  let admin: AdminService;
  const line = (n: number) => new Uint8Array([n, n, n]);

  beforeEach(() => {
    clock = 5 * DAY;
    storage = new MemoryStorage();
    const tracks = new Map([
      [
        TRACK,
        {
          key: TRACK,
          widthM: 100,
          heightM: 50,
          minTimeSeconds: 10,
          gates: 9,
          tiles: { widthM: 100, heightM: 50, pixelsPerMetre: 10, tileSizePx: 64, tyreWidthM: 0.24 },
        },
      ],
    ]);
    admin = new AdminService(storage, tracks, {
      password: 'secret',
      now: () => clock,
      sleep: async () => undefined,
    });
    storage.savePlayer({ keyHash: ALICE, name: 'Alice', chosenName: true });
    storage.savePlayer({ keyHash: BOB, name: 'Bob', chosenName: false });
    storage.saveBest(
      { track: TRACK, keyHash: ALICE, timeSeconds: 61.5, achievedAt: 1, splits: null },
      line(1),
    );
    storage.saveBest(
      { track: TRACK, keyHash: BOB, timeSeconds: 70, achievedAt: 2, splits: null },
      line(2),
    );
  });

  async function refusal(run: () => unknown): Promise<number> {
    try {
      await run();
    } catch (error) {
      return (error as { status: number }).status;
    }
    throw new Error('Expected a refusal');
  }

  it('removes a best, passing the record to the next, and keeps it aside in the log', () => {
    const entry = admin.act({ action: 'removeBest', track: TRACK, id: 'a11ce000' }, null, ADMIN_AT);
    expect(entry).toMatchObject({
      action: 'removeBest',
      track: TRACK,
      id: 'a11ce000',
      name: 'Alice',
      detail: '1:01.50',
      ip: ADMIN_AT.ip,
      at: clock,
    });
    expect(storage.best(TRACK, ALICE)).toBeUndefined();
    expect(admin.overview().tracks[0].record?.name).toBe('Bob');
    expect(storage.keptBests()).toEqual([
      {
        best: { track: TRACK, keyHash: ALICE, timeSeconds: 61.5, achievedAt: 1, splits: null },
        line: line(1),
      },
    ]);
  });

  it('refuses to remove a best that is not there', async () => {
    storage.savePlayer({ keyHash: 'c0000000000000000000', name: 'C', chosenName: false });
    expect(
      await refusal(() =>
        admin.act({ action: 'removeBest', track: TRACK, id: 'c0000000' }, null, ADMIN_AT),
      ),
    ).toBe(404);
    expect(
      await refusal(() =>
        admin.act({ action: 'removeBest', track: 'nope', id: 'a11ce000' }, null, ADMIN_AT),
      ),
    ).toBe(404);
  });

  it('renames a player with a cleaned name, saying the old one in the log', async () => {
    const entry = admin.act({ action: 'rename', id: 'b0b00000' }, { name: '  Robert ' }, ADMIN_AT);
    expect(entry).toMatchObject({ name: 'Bob', detail: 'to Robert' });
    expect(storage.player(BOB)).toMatchObject({ name: 'Robert', chosenName: true });
    expect(
      await refusal(() => admin.act({ action: 'rename', id: 'b0b00000' }, { name: '' }, ADMIN_AT)),
    ).toBe(400);
  });

  it('hides and unhides, bans and unbans a player', () => {
    admin.act({ action: 'hide', id: 'a11ce000' }, null, ADMIN_AT);
    expect(storage.standing(ALICE)).toEqual({ hidden: true, banned: false });
    const { tracks, boards, players } = admin.overview();
    expect(tracks[0].record?.name).toBe('Bob');
    expect(boards[0].entries.map((e) => [e.place, e.name, e.hidden])).toEqual([
      [null, 'Alice', true],
      [1, 'Bob', false],
    ]);
    expect(players.find((p) => p.name === 'Alice')).toMatchObject({ hidden: true, banned: false });
    admin.act({ action: 'ban', id: 'a11ce000' }, null, ADMIN_AT);
    expect(storage.standing(ALICE)).toEqual({ hidden: true, banned: true });
    admin.act({ action: 'unhide', id: 'a11ce000' }, null, ADMIN_AT);
    admin.act({ action: 'unban', id: 'a11ce000' }, null, ADMIN_AT);
    expect(storage.standing(ALICE)).toEqual({ hidden: false, banned: false });
    expect(admin.overview().log.map((e) => e.action)).toEqual(['unban', 'unhide', 'ban', 'hide']);
  });

  it('deletes a player and all about them, keeping their bests aside', () => {
    storage.addRun({
      keyHash: ALICE,
      track: TRACK,
      startedAt: 0,
      endedAt: 1,
      ending: 'finished',
      timeSeconds: 61.5,
      gatesCleared: 9,
      gatesTotal: 9,
      tuned: false,
    });
    const entry = admin.act({ action: 'deletePlayer', id: 'a11ce000' }, null, ADMIN_AT);
    expect(entry).toMatchObject({ name: 'Alice', detail: '1 best, 1 run' });
    expect(storage.player(ALICE)).toBeUndefined();
    expect(storage.best(TRACK, ALICE)).toBeUndefined();
    expect(storage.runs(10)).toEqual([]);
    expect(admin.overview().players.map((p) => p.name)).toEqual(['Bob']);
    expect(storage.keptBests()).toHaveLength(1);
  });

  it('clears a track’s tyre marks, keeping its bests', () => {
    storage.saveTile(TRACK, { index: 0, version: 1, pixels: new Uint8Array(1) });
    storage.saveTile(TRACK, { index: 1, version: 1, pixels: new Uint8Array(1) });
    storage.saveTrackVersion(TRACK, 1);
    const entry = admin.act({ action: 'clearMarks', track: TRACK }, null, ADMIN_AT);
    expect(entry).toMatchObject({ action: 'clearMarks', track: TRACK, detail: '2 tiles' });
    expect(storage.countTiles(TRACK)).toBe(0);
    expect(storage.clearedVersion(TRACK)).toBe(2);
    expect(storage.countBests(TRACK)).toBe(2);
  });

  it('refuses an id that matches nobody, or more than one player', async () => {
    storage.savePlayer({ keyHash: 'a11ce999999999999999', name: 'Alicia', chosenName: true });
    expect(await refusal(() => admin.act({ action: 'hide', id: 'ffffffff' }, null, ADMIN_AT))).toBe(
      404,
    );
    expect(await refusal(() => admin.act({ action: 'hide', id: 'a11ce' }, null, ADMIN_AT))).toBe(
      409,
    );
    expect(storage.standing(ALICE).hidden).toBe(false);
    expect(admin.overview().log).toEqual([]);
  });

  it('shows the log newest first, by short id, never the whole key hash', () => {
    admin.act({ action: 'hide', id: 'a11ce000' }, null, ADMIN_AT);
    clock += 1000;
    admin.act({ action: 'clearMarks', track: TRACK }, null, ADMIN_AT);
    const { log } = admin.overview();
    expect(log.map((e) => [e.action, e.id])).toEqual([
      ['clearMarks', ''],
      ['hide', 'a11ce000'],
    ]);
    expect(JSON.stringify(log)).not.toContain(ALICE);
  });
});
