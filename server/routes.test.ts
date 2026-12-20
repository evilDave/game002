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
      splits: null,
    });
    expect(route('POST', 'tracks/abc123/runs?time=62.5&splits=20.25,41,62.5')).toEqual({
      kind: 'run',
      track: 'abc123',
      timeSeconds: 62.5,
      splits: [20.25, 41, 62.5],
    });
    expect(route('POST', 'tracks/abc123/marks')).toEqual({ kind: 'marks', track: 'abc123' });
    expect(route('GET', 'tracks/abc123/tiles?since=7')).toEqual({
      kind: 'tiles',
      track: 'abc123',
      since: 7,
    });
    expect(route('POST', 'tracks/abc123/clear')).toEqual({ kind: 'clear', track: 'abc123' });
  });

  it('knows the heartbeat and run logs', () => {
    expect(route('POST', 'tracks/abc123/here')).toEqual({ kind: 'here', track: 'abc123' });
    expect(route('POST', 'tracks/abc123/log')).toEqual({ kind: 'log', track: 'abc123' });
    expect(route('GET', 'tracks/abc123/here')).toEqual({ error: 405 });
    expect(route('GET', 'tracks/abc123/log')).toEqual({ error: 405 });
  });

  it('knows running the track crew now', () => {
    expect(route('POST', 'crew')).toEqual({ kind: 'crew' });
    expect(route('GET', 'crew')).toEqual({ error: 405 });
  });

  it('knows the player’s recent runs', () => {
    expect(route('GET', 'tracks/abc123/recent')).toEqual({ kind: 'recent', track: 'abc123' });
    expect(route('POST', 'tracks/abc123/recent')).toEqual({ error: 405 });
  });

  it('knows the admin requests', () => {
    expect(route('GET', 'admin/session')).toEqual({ kind: 'adminSession', action: 'ask' });
    expect(route('POST', 'admin/session')).toEqual({ kind: 'adminSession', action: 'signIn' });
    expect(route('DELETE', 'admin/session')).toEqual({ kind: 'adminSession', action: 'signOut' });
    expect(route('PUT', 'admin/session')).toEqual({ error: 405 });
    expect(route('GET', 'admin/overview')).toEqual({ kind: 'adminOverview' });
    expect(route('POST', 'admin/overview')).toEqual({ error: 405 });
    expect(route('GET', 'admin/other')).toEqual({ error: 404 });
  });

  it('knows the admin actions', () => {
    const act = (method: string, path: string) => route(method, `admin/${path}`);
    expect(act('PUT', 'players/0123abcd/name')).toEqual({
      kind: 'adminAct',
      act: { action: 'rename', id: '0123abcd' },
    });
    for (const action of ['hide', 'unhide', 'ban', 'unban'] as const) {
      expect(act('POST', `players/0123abcd/${action}`)).toEqual({
        kind: 'adminAct',
        act: { action, id: '0123abcd' },
      });
    }
    expect(act('DELETE', 'players/0123abcd')).toEqual({
      kind: 'adminAct',
      act: { action: 'deletePlayer', id: '0123abcd' },
    });
    expect(act('DELETE', 'tracks/abc123/bests/0123abcd')).toEqual({
      kind: 'adminAct',
      act: { action: 'removeBest', track: 'abc123', id: '0123abcd' },
    });
    expect(act('DELETE', 'tracks/abc123/marks')).toEqual({
      kind: 'adminAct',
      act: { action: 'clearMarks', track: 'abc123' },
    });
    expect(act('POST', 'players/0123abcd/join')).toEqual({
      kind: 'adminAct',
      act: { action: 'joinPlayer', id: '0123abcd' },
    });
    expect(act('PUT', 'players/0123abcd/join')).toEqual({ error: 405 });
    expect(act('GET', 'players/0123abcd')).toEqual({ error: 405 });
    expect(act('POST', 'players/0123abcd/name')).toEqual({ error: 405 });
    expect(act('POST', 'players/0123abcd/explode')).toEqual({ error: 404 });
    expect(act('DELETE', 'players/NOT-HEX')).toEqual({ error: 404 });
    expect(act('DELETE', 'players/abc')).toEqual({ error: 404 });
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
