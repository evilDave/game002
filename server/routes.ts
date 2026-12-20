import type { AdminAct } from '../shared/adminProtocol';
import type { LineOwner } from '../shared/protocol';

/** A request the server understands, with what it is about. */
export type Route =
  | { kind: 'health' }
  | { kind: 'player' }
  | { kind: 'rename' }
  | { kind: 'board'; track: string }
  | { kind: 'line'; track: string; whose: LineOwner }
  | { kind: 'run'; track: string; timeSeconds: number; splits: number[] | null }
  | { kind: 'marks'; track: string }
  | { kind: 'tiles'; track: string; since: number }
  | { kind: 'clear'; track: string }
  | { kind: 'here'; track: string }
  | { kind: 'log'; track: string }
  | { kind: 'crew' }
  | { kind: 'recent'; track: string }
  | { kind: 'adminSession'; action: 'ask' | 'signIn' | 'signOut' }
  | { kind: 'adminOverview' }
  | { kind: 'adminAct'; act: AdminAct };

/** A request refused before it reaches the records: the HTTP status to answer with. */
export interface RouteError {
  error: 400 | 404 | 405;
}

const TRACK_PATH =
  /^tracks\/([A-Za-z0-9]{1,32})\/(board|lines\/record|lines\/mine|runs|marks|tiles|clear|here|log|recent)$/;

/** A player as the admin names them: the start of their key's hash, in lowercase hex. */
const ADMIN_PLAYER = /^admin\/players\/([0-9a-f]{4,64})(?:\/(name|hide|unhide|ban|unban))?$/;
const ADMIN_JOIN = /^admin\/players\/([0-9a-f]{4,64})\/join$/;
const ADMIN_TRACK = /^admin\/tracks\/([A-Za-z0-9]{1,32})\/(?:marks|bests\/([0-9a-f]{4,64}))$/;

/** Works out which request this is from its method and address (under /api/). */
export function parseRoute(method: string, url: URL): Route | RouteError {
  const path = url.pathname.replace(/^\/api\//, '');
  const expect = (wanted: string, route: Route | RouteError): Route | RouteError =>
    method === wanted ? route : { error: 405 };

  if (path === 'health') return expect('GET', { kind: 'health' });
  if (path === 'player') return expect('GET', { kind: 'player' });
  if (path === 'player/name') return expect('PUT', { kind: 'rename' });
  if (path === 'crew') return expect('POST', { kind: 'crew' });
  if (path === 'admin/session') {
    const action = ({ GET: 'ask', POST: 'signIn', DELETE: 'signOut' } as const)[method];
    return action ? { kind: 'adminSession', action } : { error: 405 };
  }
  if (path === 'admin/overview') return expect('GET', { kind: 'adminOverview' });
  const join = ADMIN_JOIN.exec(path);
  if (join) {
    return expect('POST', { kind: 'adminAct', act: { action: 'joinPlayer', id: join[1] } });
  }
  const player = ADMIN_PLAYER.exec(path);
  if (player) {
    const [, id, action] = player;
    if (action === 'name')
      return expect('PUT', { kind: 'adminAct', act: { action: 'rename', id } });
    if (action) {
      const standing = action as 'hide' | 'unhide' | 'ban' | 'unban';
      return expect('POST', { kind: 'adminAct', act: { action: standing, id } });
    }
    return expect('DELETE', { kind: 'adminAct', act: { action: 'deletePlayer', id } });
  }
  const adminTrack = ADMIN_TRACK.exec(path);
  if (adminTrack) {
    const [, track, id] = adminTrack;
    return expect('DELETE', {
      kind: 'adminAct',
      act: id ? { action: 'removeBest', track, id } : { action: 'clearMarks', track },
    });
  }

  const match = TRACK_PATH.exec(path);
  if (!match) return { error: 404 };
  const [, track, action] = match;
  switch (action) {
    case 'board':
      return expect('GET', { kind: 'board', track });
    case 'lines/record':
      return expect('GET', { kind: 'line', track, whose: 'record' });
    case 'lines/mine':
      return expect('GET', { kind: 'line', track, whose: 'mine' });
    case 'runs': {
      if (method !== 'POST') return { error: 405 };
      const time = Number(url.searchParams.get('time') ?? Number.NaN);
      // The splits are checked against the track by the records service.
      const splits = url.searchParams.get('splits')?.split(',').map(Number) ?? null;
      return Number.isFinite(time)
        ? { kind: 'run', track, timeSeconds: time, splits }
        : { error: 400 };
    }
    case 'marks':
      return expect('POST', { kind: 'marks', track });
    case 'tiles': {
      if (method !== 'GET') return { error: 405 };
      const since = Number(url.searchParams.get('since') ?? 0);
      return Number.isInteger(since) && since >= 0
        ? { kind: 'tiles', track, since }
        : { error: 400 };
    }
    case 'here':
      return expect('POST', { kind: 'here', track });
    case 'log':
      return expect('POST', { kind: 'log', track });
    case 'recent':
      return expect('GET', { kind: 'recent', track });
    default:
      return expect('POST', { kind: 'clear', track });
  }
}
