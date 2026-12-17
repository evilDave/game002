import { beforeEach, describe, expect, it } from 'vitest';
import { PLAYER_KEY_HEADER, type BoardAnswer } from '../shared/protocol';
import { packSegments } from '../shared/segmentCodec';
import { unpackTileBundle } from '../shared/tileBundle';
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
  tiles: { widthM: 100, heightM: 50, pixelsPerMetre: 10, tileSizePx: 64, tyreWidthM: 0.24 },
};
const ALICE = 'alice-key-0000000000';
const BOB = 'bob-key-000000000000';
const line = packSegments([
  { x1: 10, y1: 10, x2: 10.35, y2: 10, alpha: 0.5, surface: 'tarmac' },
  { x1: 10.35, y1: 10, x2: 10.7, y2: 10, alpha: 0.5, surface: 'tarmac' },
]);

let service: RecordsService;
beforeEach(() => {
  let clock = 0;
  service = new RecordsService(new MemoryStorage(), new Map([[TRACK, track]]), {
    now: () => clock++,
    random: () => 0.5,
    allowClear: false,
  });
});

function request(method: string, path: string, key?: string, body?: BodyInit) {
  const headers = new Headers();
  if (key) headers.set(PLAYER_KEY_HEADER, key);
  return handle(
    new Request(`https://game002.example/api/${path}`, { method, headers, body }),
    service,
  );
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
});
