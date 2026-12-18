import { beforeEach, describe, expect, it } from 'vitest';
import type { AdminOverview } from '../shared/adminProtocol';
import { PLAYER_KEY_HEADER, type BoardAnswer } from '../shared/protocol';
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
    expect(board.top).toEqual([{ place: 1, name: 'Driver 5500', timeSeconds: 60, you: false }]);
    const record = await request('GET', `tracks/${TRACK}/lines/record`, BOB);
    expect(record.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(new Uint8Array(await record.arrayBuffer())).toEqual(line);
    expect((await request('GET', `tracks/${TRACK}/lines/mine`, BOB)).status).toBe(404);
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
});
