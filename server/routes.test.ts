import { describe, expect, it } from 'vitest';
import { parseRoute } from './routes';

const route = (method: string, path: string) =>
  parseRoute(method, new URL(`https://game002.example/api/${path}`));

describe('parseRoute', () => {
  it('knows the health check', () => {
    expect(route('GET', 'health')).toEqual({ kind: 'health' });
  });

  it('knows the player and renaming', () => {
    expect(route('GET', 'player')).toEqual({ kind: 'player' });
    expect(route('PUT', 'player/name')).toEqual({ kind: 'rename' });
  });

  it('knows the track requests', () => {
    expect(route('GET', 'tracks/abc123/board')).toEqual({ kind: 'board', track: 'abc123' });
    expect(route('GET', 'tracks/abc123/lines/record')).toEqual({
      kind: 'line',
      track: 'abc123',
      whose: 'record',
    });
    expect(route('GET', 'tracks/abc123/lines/mine')).toEqual({
      kind: 'line',
      track: 'abc123',
      whose: 'mine',
    });
    expect(route('POST', 'tracks/abc123/runs?time=62.5')).toEqual({
      kind: 'run',
      track: 'abc123',
      timeSeconds: 62.5,
    });
    expect(route('POST', 'tracks/abc123/marks')).toEqual({ kind: 'marks', track: 'abc123' });
    expect(route('GET', 'tracks/abc123/tiles?since=7')).toEqual({
      kind: 'tiles',
      track: 'abc123',
      since: 7,
    });
    expect(route('POST', 'tracks/abc123/clear')).toEqual({ kind: 'clear', track: 'abc123' });
  });

  it('starts from version 0 when no version is given for tiles', () => {
    expect(route('GET', 'tracks/abc123/tiles')).toEqual({
      kind: 'tiles',
      track: 'abc123',
      since: 0,
    });
  });

  it('refuses unknown paths', () => {
    expect(route('GET', 'nothing')).toEqual({ error: 404 });
    expect(route('GET', 'tracks/abc123/lines/theirs')).toEqual({ error: 404 });
    expect(route('GET', 'tracks/a/b/board')).toEqual({ error: 404 });
  });

  it('refuses the wrong method', () => {
    expect(route('POST', 'health')).toEqual({ error: 405 });
    expect(route('GET', 'tracks/abc123/marks')).toEqual({ error: 405 });
  });

  it('refuses a time or version that is not a number', () => {
    expect(route('POST', 'tracks/abc123/runs')).toEqual({ error: 400 });
    expect(route('POST', 'tracks/abc123/runs?time=fast')).toEqual({ error: 400 });
    expect(route('POST', 'tracks/abc123/runs?time=Infinity')).toEqual({ error: 400 });
    expect(route('GET', 'tracks/abc123/tiles?since=-1')).toEqual({ error: 400 });
    expect(route('GET', 'tracks/abc123/tiles?since=1.5')).toEqual({ error: 400 });
  });
});
