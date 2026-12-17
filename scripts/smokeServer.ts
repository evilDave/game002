/**
 * Plays two players against a running records server and checks every request, then times one
 * full-size marks send. For the local server only: it clears the first track's records.
 *
 *   npm start                                   (in one terminal)
 *   npx tsx scripts/smokeServer.ts [address]    (default http://localhost:5173)
 */
import {
  API_BASE,
  PATHS,
  PLAYER_KEY_HEADER,
  type BoardAnswer,
  type PlayerAnswer,
} from '../shared/protocol';
import { packSegments } from '../shared/segmentCodec';
import { unpackTileBundle } from '../shared/tileBundle';
import { TRACK_CONFIG } from '../src/config/track';
import { parseTrack } from '../src/level/parseTrack';
import { TRACKS } from '../src/level/tracks';
import type { MarkSegment } from '../src/rules/marks';
import { buildTrack } from '../src/rules/track';

const base = `${process.argv[2] ?? 'http://localhost:5173'}/${API_BASE}`;
const track = buildTrack(parseTrack(TRACKS[0].text), TRACK_CONFIG);
const alice = `smoke-alice-${crypto.randomUUID()}`;
const bob = `smoke-bob-${crypto.randomUUID()}`;

async function call(method: string, path: string, key?: string, body?: BodyInit) {
  const headers: Record<string, string> = key ? { [PLAYER_KEY_HEADER]: key } : {};
  const response = await fetch(base + path, { method, headers, body });
  if (!response.ok)
    throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response;
}

function check(what: string, ok: boolean) {
  if (!ok) throw new Error(`Failed: ${what}`);
  console.log(`ok   ${what}`);
}

/**
 * Marks from four wheels driving the road from the start in 0.33 m pieces, lap after lap (each a
 * little further across), until they pack to about `bytes`.
 */
function drive(bytes: number, offsetM = 0): MarkSegment[] {
  const segments: MarkSegment[] = [];
  for (let lap = 0; segments.length * 5 < bytes; lap++) {
    const last: (MarkSegment | null)[] = [null, null, null, null];
    const wheels = [-0.8, -0.3, 0.3, 0.8].map((side) => side + offsetM + lap * 0.5);
    for (let i = 1; i < track.centreline.length && segments.length * 5 < bytes; i++) {
      const a = track.centreline[i - 1];
      const b = track.centreline[i];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / length;
      const ny = (b.x - a.x) / length;
      for (let step = 1; step <= 3; step++) {
        const t = step / 3;
        wheels.forEach((side, w) => {
          const previous = last[w];
          const segment: MarkSegment = {
            x1: previous?.x2 ?? a.x + nx * side,
            y1: previous?.y2 ?? a.y + ny * side,
            x2: a.x + (b.x - a.x) * t + nx * side,
            y2: a.y + (b.y - a.y) * t + ny * side,
            alpha: 0.3,
            surface: 'tarmac',
          };
          segments.push(segment);
          last[w] = segment;
        });
      }
    }
  }
  return segments;
}

async function main() {
  await call('POST', PATHS.clear(track.key));
  check('the local server lets the track be cleared', true);

  const named = (await (await call('GET', PATHS.player, alice)).json()) as PlayerAnswer;
  check(
    'a new player gets a suggested name',
    /^Driver \d{4}$/.test(named.name) && !named.chosenName,
  );
  await call('PUT', PATHS.playerName, alice, JSON.stringify({ name: 'Smoke Alice' }));
  await call('PUT', PATHS.playerName, bob, JSON.stringify({ name: 'Smoke Bob' }));

  const aliceLine = packSegments(drive(3000));
  const bobLine = packSegments(drive(3000, 1));
  await call('POST', PATHS.runs(track.key, 70), alice, aliceLine);
  await call('POST', PATHS.runs(track.key, 65), bob, bobLine);
  const slower = (await (await call('POST', PATHS.runs(track.key, 80), alice, bobLine)).json()) as {
    best: boolean;
  };
  check('a slower run does not replace the best', !slower.best);

  const board = (await (await call('GET', PATHS.board(track.key), alice)).json()) as BoardAnswer;
  check(
    'the board ranks Bob then Alice, marking Alice as you',
    board.top.map((e) => `${e.place} ${e.name} ${e.timeSeconds} ${e.you}`).join(', ') ===
      '1 Smoke Bob 65 false, 2 Smoke Alice 70 true',
  );
  const record = new Uint8Array(
    await (await call('GET', PATHS.line(track.key, 'record'), alice)).arrayBuffer(),
  );
  check('the record line is Bob’s', record.join() === bobLine.join());
  const mine = new Uint8Array(
    await (await call('GET', PATHS.line(track.key, 'mine'), alice)).arrayBuffer(),
  );
  check('Alice’s own line is hers', mine.join() === aliceLine.join());

  const full = packSegments(drive(48 * 1024));
  const started = performance.now();
  const first = (await (await call('POST', PATHS.marks(track.key), alice, full)).json()) as {
    version: number;
  };
  const took = performance.now() - started;
  check(
    `a ${(full.byteLength / 1024).toFixed(0)} KB marks send is kept (${took.toFixed(0)} ms)`,
    first.version === 1,
  );

  const all = unpackTileBundle(
    new Uint8Array(await (await call('GET', PATHS.tiles(track.key, 0))).arrayBuffer()),
  );
  const size = all.tiles.reduce((total, t) => total + t.data.byteLength, 0);
  check(
    `the shared picture has ${all.tiles.length} tiles, ${(size / 1024).toFixed(0)} KB zipped`,
    all.version === 1 && all.tiles.length > 0,
  );

  await call('POST', PATHS.marks(track.key), bob, packSegments(drive(2000).slice(0, 40)));
  const later = unpackTileBundle(
    new Uint8Array(await (await call('GET', PATHS.tiles(track.key, 1))).arrayBuffer()),
  );
  check(
    'only the tiles changed since are sent again',
    later.version === 2 && later.tiles.length < all.tiles.length,
  );

  await call('POST', PATHS.clear(track.key));
  const cleared = (await (await call('GET', PATHS.board(track.key), alice)).json()) as BoardAnswer;
  check('clearing empties the board', cleared.top.length === 0);
  console.log('All passed.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
