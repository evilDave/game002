import {
  PLAYER_KEY_HEADER,
  PLAYER_KEY_PATTERN,
  PROTOCOL_VERSION,
  type ErrorAnswer,
} from '../shared/protocol';
import { parseRoute, type Route } from './routes';
import { HttpError, type RecordsService } from './service';

/** Requests that are about a player, and so need their key. */
const NEEDS_PLAYER: ReadonlySet<Route['kind']> = new Set(['player', 'rename', 'run', 'line']);

/** Answers one request under /api/ from the records. */
export async function handle(request: Request, service: RecordsService): Promise<Response> {
  const route = parseRoute(request.method, new URL(request.url));
  if ('error' in route) return refuse(route.error, 'Not a request this server knows');
  try {
    const key = request.headers.get(PLAYER_KEY_HEADER);
    const validKey = key !== null && PLAYER_KEY_PATTERN.test(key);
    if (NEEDS_PLAYER.has(route.kind) && !validKey) {
      throw new HttpError(401, 'A player key is needed');
    }
    const keyHash = validKey ? await sha256(key) : '';
    switch (route.kind) {
      case 'health':
        return Response.json({ ok: true, protocol: PROTOCOL_VERSION });
      case 'player':
        return Response.json(service.player(keyHash));
      case 'rename':
        return Response.json(service.rename(keyHash, await readJson(request)));
      case 'board':
        return Response.json(service.board(route.track, keyHash));
      case 'line': {
        const line = service.line(route.track, route.whose, keyHash);
        return line ? binary(line) : refuse(404, 'No line yet');
      }
      case 'run':
        return Response.json(
          service.run(route.track, keyHash, route.timeSeconds, await readBytes(request)),
        );
      case 'marks':
        return Response.json(await service.addMarks(route.track, await readBytes(request)));
      case 'tiles':
        return binary(await service.tilesSince(route.track, route.since));
      case 'clear':
        service.clear(route.track);
        return Response.json({ ok: true });
    }
  } catch (error) {
    if (error instanceof HttpError) return refuse(error.status, error.message);
    throw error;
  }
}

function refuse(status: number, reason: string): Response {
  const body: ErrorAnswer = { error: reason };
  return Response.json(body, { status });
}

function binary(bytes: Uint8Array<ArrayBuffer>): Response {
  return new Response(bytes, {
    headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' },
  });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, 'Expected JSON');
  }
}

async function readBytes(request: Request): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await request.arrayBuffer());
}

/** The SHA-256 of a text, as hex. Players are kept by the hash of their key, never the key. */
async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
