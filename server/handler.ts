import {
  PLAYER_KEY_HEADER,
  PLAYER_KEY_PATTERN,
  PROTOCOL_VERSION,
  TILES_WIPE_HEADER,
  type ErrorAnswer,
} from '../shared/protocol';
import type { AdminSessionAnswer } from '../shared/adminProtocol';
import { ADMIN_CONFIG, type AdminCookie, type AdminService } from './admin';
import { parseRoute, type Route } from './routes';
import { HttpError, type RecordsService } from './service';
import { readVisitor } from './visitor';

/** Requests that are about a player, and so need their key. */
const NEEDS_PLAYER: ReadonlySet<Route['kind']> = new Set([
  'player',
  'rename',
  'run',
  'line',
  'here',
  'log',
  'recent',
]);

type AdminRoute = Extract<Route, { kind: 'adminSession' | 'adminOverview' | 'adminAct' }>;

/** Answers one request under /api/ from the records. */
export async function handle(
  request: Request,
  service: RecordsService,
  admin: AdminService,
): Promise<Response> {
  const route = parseRoute(request.method, new URL(request.url));
  if ('error' in route) return refuse(route.error, 'Not a request this server knows');
  try {
    if (
      route.kind === 'adminSession' ||
      route.kind === 'adminOverview' ||
      route.kind === 'adminAct'
    ) {
      return await handleAdmin(route, request, admin);
    }
    const key = request.headers.get(PLAYER_KEY_HEADER);
    const validKey = key !== null && PLAYER_KEY_PATTERN.test(key);
    if (NEEDS_PLAYER.has(route.kind) && !validKey) {
      throw new HttpError(401, 'A player key is needed');
    }
    const keyHash = validKey ? service.mainKey(await sha256(key)) : '';
    const visitor = readVisitor(request.headers);
    // A banned player is refused everything that carries their key.
    if (validKey && service.refuses(keyHash, visitor, { visit: route.kind === 'player' })) {
      throw new HttpError(403, 'This player is refused');
    }
    // Every request from a player says they are here; the heartbeat says where, below.
    if (validKey && route.kind !== 'here') {
      service.see(keyHash, visitor, { visit: route.kind === 'player' });
    }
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
          service.run(
            route.track,
            keyHash,
            route.timeSeconds,
            await readBytes(request),
            route.splits,
          ),
        );
      case 'marks':
        return Response.json(await service.addMarks(route.track, await readBytes(request)));
      case 'tiles': {
        const wipe = service.mustWipe(route.track, route.since);
        const response = binary(await service.tilesSince(route.track, route.since));
        if (wipe) response.headers.set(TILES_WIPE_HEADER, '1');
        return response;
      }
      case 'clear':
        service.clear(route.track);
        return Response.json({ ok: true });
      case 'here':
        service.here(route.track, keyHash, visitor);
        return Response.json({ ok: true });
      case 'log':
        service.logRun(route.track, keyHash, await readJson(request));
        return Response.json({ ok: true });
      case 'crew':
        await service.runCrewNow();
        return Response.json({ ok: true });
      case 'recent':
        return Response.json(service.recentRuns(route.track, keyHash), {
          headers: { 'Cache-Control': 'no-store' },
        });
    }
  } catch (error) {
    if (error instanceof HttpError) return refuse(error.status, error.message);
    throw error;
  }
}

/**
 * Signing in and out, asking whether signed in, and the overview and actions, which need a
 * session.
 */
async function handleAdmin(
  route: AdminRoute,
  request: Request,
  admin: AdminService,
): Promise<Response> {
  const cookie = admin.cookie;
  const token = readCookie(request.headers.get('Cookie'), cookie.name);
  if (route.kind === 'adminSession' && route.action === 'signIn') {
    const result = await admin.signIn(await readJson(request), readVisitor(request.headers).ip);
    switch (result.kind) {
      case 'signedIn':
        return adminAnswer({ signedIn: true } satisfies AdminSessionAnswer, cookie, result.token);
      case 'wrong':
        return refuse(403, 'Wrong password');
      case 'locked':
        return refuse(429, 'Too many wrong passwords: try again later');
      case 'notSetUp':
        return refuse(503, 'Admin is not set up');
    }
  }
  if (route.kind === 'adminSession' && route.action === 'signOut') {
    await admin.signOut(token);
    return adminAnswer({ signedIn: false } satisfies AdminSessionAnswer, cookie, '');
  }
  const live = await admin.session(token);
  if (route.kind === 'adminSession') {
    return adminAnswer(
      { signedIn: live } satisfies AdminSessionAnswer,
      cookie,
      live ? token : undefined,
    );
  }
  if (!live) return refuse(401, 'Sign in first');
  if (route.kind === 'adminAct') {
    const body =
      route.act.action === 'rename' || route.act.action === 'joinPlayer'
        ? await readJson(request)
        : null;
    return adminAnswer(admin.act(route.act, body, readVisitor(request.headers)), cookie, token);
  }
  return adminAnswer(admin.overview(), cookie, token);
}

/**
 * An admin answer, never cached. With a token it (re)sets the session cookie for another 30
 * days; with an empty one it clears the cookie.
 */
function adminAnswer(body: unknown, cookie: AdminCookie, token: string | undefined): Response {
  const response = Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
  if (token !== undefined) {
    const maxAge = token ? ADMIN_CONFIG.sessionMs / 1000 : 0;
    response.headers.set(
      'Set-Cookie',
      `${cookie.name}=${token}; HttpOnly; ${cookie.secure ? 'Secure; ' : ''}SameSite=Strict; ` +
        `Path=${ADMIN_CONFIG.cookiePath}; Max-Age=${maxAge}`,
    );
  }
  return response;
}

/** A cookie's value from a `Cookie` header. */
function readCookie(header: string | null, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return undefined;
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
