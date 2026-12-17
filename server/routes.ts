import type { LineOwner } from '../shared/protocol';

/** A request the server understands, with what it is about. */
export type Route =
  | { kind: 'health' }
  | { kind: 'player' }
  | { kind: 'rename' }
  | { kind: 'board'; track: string }
  | { kind: 'line'; track: string; whose: LineOwner }
  | { kind: 'run'; track: string; timeSeconds: number }
  | { kind: 'marks'; track: string }
  | { kind: 'tiles'; track: string; since: number }
  | { kind: 'clear'; track: string };

/** A request refused before it reaches the records: the HTTP status to answer with. */
export interface RouteError {
  error: 400 | 404 | 405;
}

const TRACK_PATH =
  /^tracks\/([A-Za-z0-9]{1,32})\/(board|lines\/record|lines\/mine|runs|marks|tiles|clear)$/;

/** Works out which request this is from its method and address (under /api/). */
export function parseRoute(method: string, url: URL): Route | RouteError {
  const path = url.pathname.replace(/^\/api\//, '');
  const expect = (wanted: string, route: Route | RouteError): Route | RouteError =>
    method === wanted ? route : { error: 405 };

  if (path === 'health') return expect('GET', { kind: 'health' });
  if (path === 'player') return expect('GET', { kind: 'player' });
  if (path === 'player/name') return expect('PUT', { kind: 'rename' });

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
      return Number.isFinite(time) ? { kind: 'run', track, timeSeconds: time } : { error: 400 };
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
    default:
      return expect('POST', { kind: 'clear', track });
  }
}
