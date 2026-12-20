import { beforeEach, describe, expect, it } from 'vitest';
import type { AdminOverview } from '../shared/adminProtocol';
import {
  PLAYER_KEY_HEADER,
  TILES_WIPE_HEADER,
  type BoardAnswer,
  type RecentRunsAnswer,
} from '../shared/protocol';
import { packSegments } from '../shared/segmentCodec';
import { unpackTileBundle } from '../shared/tileBundle';
import { AdminService } from './admin';
import { handle } from './handler';
import { RecordsService } from './service';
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
const ALICE = 'alice-key-0000000000';
const BOB = 'bob-key-000000000000';
const line = packSegments([
  { x1: 10, y1: 10, x2: 10.35, y2: 10, alpha: 0.5, surface: 'tarmac' },
  { x1: 10.35, y1: 10, x2: 10.7, y2: 10, alpha: 0.5, surface: 'tarmac' },
]);

let service: RecordsService;
let admin: AdminService;
let storage: MemoryStorage;
let password: string | undefined;
beforeEach(() => {
  let clock = 0;
  password = 'secret';
  storage = new MemoryStorage();
  const tracks = new Map([[TRACK, track]]);
  service = new RecordsService(storage, tracks, {
    now: () => clock++,
    random: () => 0.5,
    allowClear: false,
  });
  admin = new AdminService(storage, tracks, {
    get password() {
      return password;
    },
    now: () => clock++,
    sleep: async () => undefined,
  });
});

function request(
  method: string,
  path: string,
  key?: string,
  body?: BodyInit,
  extra: Record<string, string> = {},
) {
  const headers = new Headers(extra);
  if (key) headers.set(PLAYER_KEY_HEADER, key);
  return handle(
    new Request(`https://game002.example/api/${path}`, { method, headers, body }),
    service,
    admin,
  );
}

/** The session cookie a response sets, as a browser would send it back. */
function cookieFrom(response: Response): string {
  const set = response.headers.get('Set-Cookie') ?? '';
  return set.split(';')[0];
}

async function signIn(given = 'secret'): Promise<Response> {
  return request('POST', 'admin/session', undefined, JSON.stringify({ password: given }), {
    'X-Visitor-Ip': '203.0.113.7',
  });
}

describe('handle', () => {
  it('runs the track crew now where clearing is allowed', async () => {
    let clock = 0;
    service = new RecordsService(storage, new Map([[TRACK, track]]), {
      now: () => clock++,
      random: () => 0.5,
      allowClear: true,
    });
    const answer = await request('POST', 'crew', ALICE);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ ok: true });
    expect(storage.crewVisit(TRACK)).toBeDefined();
  });

  it('answers the player, and renames them', async () => {
    const player = await request('GET', 'player', ALICE);
    expect(player.status).toBe(200);
    expect(await player.json()).toEqual({ name: 'Driver 5500', chosenName: false });
    const renamed = await request('PUT', 'player/name', ALICE, JSON.stringify({ name: 'Alice' }));
    expect(await renamed.json()).toEqual({ name: 'Alice', chosenName: true });
  });

  it('needs a player key for anything about a player', async () => {
    expect((await request('GET', 'player')).status).toBe(401);
    expect((await request('GET', 'player', 'short')).status).toBe(401);
    expect((await request('POST', `tracks/${TRACK}/runs?time=60`, undefined, line)).status).toBe(
      401,
    );
  });

  it('does not need a key to look at the board or the shared picture', async () => {
    expect((await request('GET', `tracks/${TRACK}/board`)).status).toBe(200);
    expect((await request('GET', `tracks/${TRACK}/tiles?since=0`)).status).toBe(200);
  });

  it('takes a run, and shows it on the board and as a line', async () => {
    const run = await request('POST', `tracks/${TRACK}/runs?time=60`, ALICE, line);
    expect(await run.json()).toEqual({ best: true });
    const board = (await (
      await request('GET', `tracks/${TRACK}/board`, BOB)
    ).json()) as BoardAnswer;
    expect(board.top).toEqual([
      { place: 1, name: 'Driver 5500', timeSeconds: 60, you: false, splits: null },
    ]);
    const record = await request('GET', `tracks/${TRACK}/lines/record`, BOB);
    expect(record.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(new Uint8Array(await record.arrayBuffer())).toEqual(line);
    expect((await request('GET', `tracks/${TRACK}/lines/mine`, BOB)).status).toBe(404);
  });

  it('keeps the splits sent with a run, and gives them out on the board', async () => {
    const splits = '6.5,12,18,24,30,36,42,48,60';
    await request('POST', `tracks/${TRACK}/runs?time=60&splits=${splits}`, ALICE, line);
    const board = (await (
      await request('GET', `tracks/${TRACK}/board`, BOB)
    ).json()) as BoardAnswer;
    expect(board.top[0].splits).toEqual([6.5, 12, 18, 24, 30, 36, 42, 48, 60]);
  });

  it('takes marks and gives back the changed tiles', async () => {
    const marks = await request('POST', `tracks/${TRACK}/marks`, ALICE, line);
    expect(await marks.json()).toEqual({ version: 1 });
    const tiles = await request('GET', `tracks/${TRACK}/tiles?since=0`);
    const bundle = unpackTileBundle(new Uint8Array(await tiles.arrayBuffer()));
    expect(bundle.version).toBe(1);
    expect(bundle.tiles).toHaveLength(1);
  });

  it('answers refusals with their status and a reason', async () => {
    const refused = await request('POST', `tracks/${TRACK}/runs?time=1`, ALICE, line);
    expect(refused.status).toBe(400);
    expect(await refused.json()).toHaveProperty('error');
    expect((await request('GET', 'tracks/nope/board')).status).toBe(404);
    expect((await request('POST', 'health')).status).toBe(405);
    expect((await request('POST', `tracks/${TRACK}/clear`, ALICE)).status).toBe(403);
    expect((await request('POST', 'crew', ALICE)).status).toBe(403);
    expect((await request('PUT', 'player/name', ALICE, 'not json')).status).toBe(400);
  });

  it('keeps who a keyed request came from, and counts a load of the game as a visit', async () => {
    const from = { 'X-Visitor-Ip': '203.0.113.7', 'X-Visitor-Country': 'NZ' };
    await request('GET', 'player', ALICE, undefined, from);
    await request('GET', `tracks/${TRACK}/board`, ALICE, undefined, from);
    expect(storage.players()[0]).toMatchObject({
      visits: 1,
      lastIp: '203.0.113.7',
      lastCountry: 'NZ',
    });
  });

  it('takes the heartbeat and run logs from a player', async () => {
    expect((await request('POST', `tracks/${TRACK}/here`, ALICE)).status).toBe(200);
    const log = JSON.stringify({
      ending: 'finished',
      elapsedSeconds: 61,
      gatesCleared: 9,
      tuned: false,
    });
    expect((await request('POST', `tracks/${TRACK}/log`, ALICE, log)).status).toBe(200);
    expect(storage.players()[0]).toMatchObject({ lastTrack: TRACK, runs: 1, finishes: 1 });
    expect((await request('POST', `tracks/${TRACK}/here`)).status).toBe(401);
    expect((await request('POST', `tracks/${TRACK}/log`, undefined, log)).status).toBe(401);
    expect((await request('POST', `tracks/${TRACK}/log`, ALICE, '{}')).status).toBe(400);
  });
});

describe('recent runs', () => {
  const log = (key: string, ending: string) =>
    request(
      'POST',
      `tracks/${TRACK}/log`,
      key,
      JSON.stringify({ ending, elapsedSeconds: 61, gatesCleared: 4, tuned: false }),
    );

  it('answers only the asking player’s own runs', async () => {
    await log(ALICE, 'restarted');
    await log(BOB, 'left');
    await log(BOB, 'left');
    const response = await request('GET', `tracks/${TRACK}/recent`, ALICE);
    expect(response.status).toBe(200);
    const answer = (await response.json()) as RecentRunsAnswer;
    expect(answer.runs.map((run) => run.ending)).toEqual(['restarted']);
  });

  it('needs a player key', async () => {
    expect((await request('GET', `tracks/${TRACK}/recent`)).status).toBe(401);
  });

  it('refuses an unknown track', async () => {
    expect((await request('GET', 'tracks/nope/recent', ALICE)).status).toBe(404);
  });
});

describe('admin', () => {
  it('signs in with the right password, setting a secure cookie for the server only', async () => {
    const response = await signIn();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ signedIn: true });
    const cookie = response.headers.get('Set-Cookie') ?? '';
    expect(cookie).toMatch(/^game002_admin=[0-9a-f]{64};/);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/', 'Max-Age=2592000'])
      expect(cookie).toContain(part);
  });

  it('refuses a wrong password, too many tries, and a server with no password', async () => {
    expect((await signIn('guess')).status).toBe(403);
    for (let i = 0; i < 4; i++) await signIn('guess');
    expect((await signIn()).status).toBe(429);
    password = undefined;
    expect((await signIn()).status).toBe(503);
  });

  it('says whether signed in, renewing the cookie', async () => {
    const cookie = cookieFrom(await signIn());
    const asked = await request('GET', 'admin/session', undefined, undefined, { Cookie: cookie });
    expect(await asked.json()).toEqual({ signedIn: true });
    expect(asked.headers.get('Set-Cookie')).toContain('Max-Age=2592000');
    const without = await request('GET', 'admin/session');
    expect(without.status).toBe(200);
    expect(await without.json()).toEqual({ signedIn: false });
  });

  it('shows the overview only with a session', async () => {
    expect((await request('GET', 'admin/overview')).status).toBe(401);
    const made = { Cookie: 'game002_admin=' + 'a'.repeat(64) };
    expect((await request('GET', 'admin/overview', undefined, undefined, made)).status).toBe(401);
    await request('GET', 'player', ALICE);
    const cookie = cookieFrom(await signIn());
    const overview = await request('GET', 'admin/overview', undefined, undefined, {
      Cookie: `other=1; ${cookie}`,
    });
    expect(overview.status).toBe(200);
    expect(overview.headers.get('Cache-Control')).toBe('no-store');
    expect(((await overview.json()) as AdminOverview).counts.players).toBe(1);
  });

  it('signs out, ending the session and clearing the cookie', async () => {
    const cookie = cookieFrom(await signIn());
    const out = await request('DELETE', 'admin/session', undefined, undefined, { Cookie: cookie });
    expect(out.headers.get('Set-Cookie')).toContain('Max-Age=0');
    const after = await request('GET', 'admin/overview', undefined, undefined, { Cookie: cookie });
    expect(after.status).toBe(401);
  });

  it('locally, names the cookie for this server and lets plain http keep it', async () => {
    admin = new AdminService(storage, new Map([[TRACK, track]]), {
      password: 'secret',
      now: () => 0,
      sleep: async () => undefined,
      localCookie: 'game002_admin_8790',
    });
    const response = await signIn();
    const set = response.headers.get('Set-Cookie') ?? '';
    expect(set).toMatch(/^game002_admin_8790=[0-9a-f]{64};/);
    expect(set).not.toContain('Secure');
    for (const part of ['HttpOnly', 'SameSite=Strict', 'Path=/api/', 'Max-Age=2592000'])
      expect(set).toContain(part);
    const cookie = cookieFrom(response);
    const asked = await request('GET', 'admin/session', undefined, undefined, { Cookie: cookie });
    expect(await asked.json()).toEqual({ signedIn: true });
    // Another checkout's cookie, under the usual name, is not this server's session.
    const other = { Cookie: cookie.replace('game002_admin_8790', 'game002_admin') };
    const elsewhere = await request('GET', 'admin/session', undefined, undefined, other);
    expect(await elsewhere.json()).toEqual({ signedIn: false });
  });
});

describe('admin actions', () => {
  /** Alice's short id, as the admin page shows it. */
  async function aliceId(): Promise<string> {
    return idOf(ALICE);
  }

  async function idOf(key: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 8);
  }

  const ACTIONS: [method: string, path: (id: string) => string, body?: string][] = [
    ['PUT', (id) => `admin/players/${id}/name`, JSON.stringify({ name: 'Polite' })],
    ['POST', (id) => `admin/players/${id}/hide`],
    ['POST', (id) => `admin/players/${id}/unhide`],
    ['POST', (id) => `admin/players/${id}/ban`],
    ['POST', (id) => `admin/players/${id}/unban`],
    ['DELETE', (id) => `admin/tracks/${TRACK}/bests/${id}`],
    ['DELETE', () => `admin/tracks/${TRACK}/marks`],
    ['DELETE', (id) => `admin/players/${id}`],
  ];

  it('refuses every action without a session, changing nothing', async () => {
    await request('POST', `tracks/${TRACK}/runs?time=60`, ALICE, line);
    await request('POST', `tracks/${TRACK}/marks`, ALICE, line);
    const id = await aliceId();
    const made = { Cookie: 'game002_admin=' + 'a'.repeat(64) };
    for (const [method, path, body] of ACTIONS) {
      expect((await request(method, path(id), undefined, body)).status).toBe(401);
      expect((await request(method, path(id), undefined, body, made)).status).toBe(401);
    }
    expect(storage.player(storage.keysStartingWith(id)[0])?.name).toBe('Driver 5500');
    expect(storage.standing(storage.keysStartingWith(id)[0])).toEqual({
      hidden: false,
      banned: false,
    });
    expect(storage.countBests(TRACK)).toBe(1);
    expect(storage.countTiles(TRACK)).toBe(1);
    expect(storage.adminLog(10)).toEqual([]);
  });

  it('does each action with a session, answering what was logged', async () => {
    await request('POST', `tracks/${TRACK}/runs?time=60`, ALICE, line);
    const id = await aliceId();
    const cookie = cookieFrom(await signIn());
    for (const [method, path, body] of ACTIONS) {
      const response = await request(method, path(id), undefined, body, {
        Cookie: cookie,
        'X-Visitor-Ip': '198.51.100.1',
      });
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.json()).toMatchObject({ ip: '198.51.100.1' });
    }
    const overview = (await (
      await request('GET', 'admin/overview', undefined, undefined, { Cookie: cookie })
    ).json()) as AdminOverview;
    expect(overview.log.map((e) => e.action)).toEqual([
      'deletePlayer',
      'clearMarks',
      'removeBest',
      'unban',
      'ban',
      'unhide',
      'hide',
      'rename',
    ]);
    expect(overview.players).toEqual([]);
  });

  it('answers a refused action with its status', async () => {
    await request('GET', 'player', ALICE);
    const cookie = cookieFrom(await signIn());
    const as = { Cookie: cookie };
    const id = await aliceId();
    const bad = JSON.stringify({ name: '' });
    expect((await request('PUT', `admin/players/${id}/name`, undefined, bad, as)).status).toBe(400);
    expect(
      (await request('POST', 'admin/players/ffffffff/hide', undefined, undefined, as)).status,
    ).toBe(404);
    expect(
      (await request('DELETE', 'admin/tracks/nope/marks', undefined, undefined, as)).status,
    ).toBe(404);
  });

  it('refuses a banned player everything, counting each try, and serves them again once unbanned', async () => {
    await request('POST', `tracks/${TRACK}/runs?time=60`, ALICE, line);
    const cookie = cookieFrom(await signIn());
    const id = await aliceId();
    await request('POST', `admin/players/${id}/ban`, undefined, undefined, { Cookie: cookie });
    expect((await request('GET', 'player', ALICE)).status).toBe(403);
    expect((await request('GET', `tracks/${TRACK}/board`, ALICE)).status).toBe(403);
    expect((await request('POST', `tracks/${TRACK}/marks`, ALICE, line)).status).toBe(403);
    expect((await request('GET', `tracks/${TRACK}/board`)).status).toBe(200);
    expect(storage.players()[0]).toMatchObject({ banned: true, refused: 3, visits: 1 });
    const board = (await (
      await request('GET', `tracks/${TRACK}/board`, BOB)
    ).json()) as BoardAnswer;
    expect(board.top).toEqual([]);
    await request('POST', `admin/players/${id}/unban`, undefined, undefined, { Cookie: cookie });
    expect((await request('GET', 'player', ALICE)).status).toBe(200);
  });

  it('takes a request with a joined player’s key as from the main player', async () => {
    await request('POST', `tracks/${TRACK}/runs?time=60`, ALICE, line);
    await request('PUT', 'player/name', BOB, JSON.stringify({ name: 'dkc' }));
    await request('POST', `tracks/${TRACK}/runs?time=70`, BOB, line);
    const cookie = cookieFrom(await signIn());
    const joined = await request(
      'POST',
      `admin/players/${await idOf(BOB)}/join`,
      undefined,
      JSON.stringify({ ids: [await idOf(ALICE)] }),
      { Cookie: cookie },
    );
    expect(joined.status).toBe(200);
    expect(await (await request('GET', 'player', ALICE)).json()).toEqual({
      name: 'dkc',
      chosenName: true,
    });
    for (const key of [ALICE, BOB]) {
      const board = (await (
        await request('GET', `tracks/${TRACK}/board`, key)
      ).json()) as BoardAnswer;
      expect(board.top).toEqual([
        { place: 1, name: 'dkc', timeSeconds: 60, you: true, splits: null },
      ]);
    }
    expect(
      await (await request('POST', `tracks/${TRACK}/runs?time=50`, ALICE, line)).json(),
    ).toEqual({ best: true });
    await request(
      'POST',
      `tracks/${TRACK}/log`,
      ALICE,
      JSON.stringify({ ending: 'finished', elapsedSeconds: 50, gatesCleared: 9, tuned: false }),
    );
    const recent = (await (
      await request('GET', `tracks/${TRACK}/recent`, BOB)
    ).json()) as RecentRunsAnswer;
    expect(recent.runs.map((r) => r.timeSeconds)).toEqual([50]);
    await request('PUT', 'player/name', ALICE, JSON.stringify({ name: 'Dave' }));
    expect(storage.players().map((p) => [p.name, p.visits])).toEqual([['Dave', 1]]);
    expect(storage.best(TRACK, storage.players()[0].keyHash)?.timeSeconds).toBe(50);
  });

  it('tells a game holding a picture from before a clear to wipe it', async () => {
    await request('POST', `tracks/${TRACK}/marks`, ALICE, line);
    const cookie = cookieFrom(await signIn());
    await request('DELETE', `admin/tracks/${TRACK}/marks`, undefined, undefined, {
      Cookie: cookie,
    });
    const before = await request('GET', `tracks/${TRACK}/tiles?since=1`);
    expect(before.headers.get(TILES_WIPE_HEADER)).toBe('1');
    const fresh = await request('GET', `tracks/${TRACK}/tiles?since=0`);
    expect(fresh.headers.get(TILES_WIPE_HEADER)).toBeNull();
  });
});
