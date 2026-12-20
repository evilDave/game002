import { describe, expect, it } from 'vitest';
import type { AdminLogEntry, AdminPlayer } from '../../shared/adminProtocol';
import {
  actRequest,
  confirmation,
  joinCandidates,
  joinConfirmation,
  joinedBests,
  logWords,
} from './actions';

const ALICE = { name: 'Alice', id: '0123abcd' };

describe('actRequest', () => {
  it('asks the server with the right method and path', () => {
    expect(actRequest({ action: 'rename', id: '0123abcd' })).toEqual({
      method: 'PUT',
      path: 'admin/players/0123abcd/name',
    });
    expect(actRequest({ action: 'ban', id: '0123abcd' })).toEqual({
      method: 'POST',
      path: 'admin/players/0123abcd/ban',
    });
    expect(actRequest({ action: 'deletePlayer', id: '0123abcd' })).toEqual({
      method: 'DELETE',
      path: 'admin/players/0123abcd',
    });
    expect(actRequest({ action: 'removeBest', track: 'first', id: '0123abcd' })).toEqual({
      method: 'DELETE',
      path: 'admin/tracks/first/bests/0123abcd',
    });
    expect(actRequest({ action: 'clearMarks', track: 'first' })).toEqual({
      method: 'DELETE',
      path: 'admin/tracks/first/marks',
    });
    expect(actRequest({ action: 'joinPlayer', id: '0123abcd' })).toEqual({
      method: 'POST',
      path: 'admin/players/0123abcd/join',
    });
  });
});

describe('confirmation', () => {
  it('names the player, the track and the time of a best to remove', () => {
    const asked = confirmation(
      { action: 'removeBest', track: 'first', id: '0123abcd' },
      { ...ALICE, extra: '1:01.50' },
    );
    expect(asked.title).toBe('Remove Alice (0123abcd)’s best on first, 1:01.50?');
    expect(asked.button).toBe('Remove');
    expect(asked.asksName).toBe(false);
  });

  it('asks for a new name only when renaming', () => {
    expect(confirmation({ action: 'rename', id: '0123abcd' }, ALICE).asksName).toBe(true);
    expect(confirmation({ action: 'hide', id: '0123abcd' }, ALICE).asksName).toBe(false);
  });

  it('says how many tiles a clear removes', () => {
    const asked = confirmation(
      { action: 'clearMarks', track: 'first' },
      {
        name: '',
        id: '',
        extra: '12 tiles',
      },
    );
    expect(asked.title).toBe('Clear every tyre mark on first?');
    expect(asked.text).toMatch(/^12 tiles go\./);
  });
});

describe('logWords', () => {
  const entry = (over: Partial<AdminLogEntry>): AdminLogEntry => ({
    at: 0,
    ip: '',
    city: '',
    country: '',
    action: 'hide',
    track: '',
    id: '0123abcd',
    name: 'Alice',
    detail: '',
    ...over,
  });

  it('says what was done, to whom and where', () => {
    expect(logWords(entry({}))).toBe('Hid Alice (0123abcd)');
    expect(logWords(entry({ action: 'rename', detail: 'to Polite' }))).toBe(
      'Renamed Alice (0123abcd) to Polite',
    );
    expect(logWords(entry({ action: 'removeBest', track: 'first', detail: '1:01.50' }))).toBe(
      'Removed the best of Alice (0123abcd) on first: 1:01.50',
    );
    expect(
      logWords(
        entry({ action: 'clearMarks', id: '', name: '', track: 'first', detail: '3 tiles' }),
      ),
    ).toBe('Cleared the tyre marks on first: 3 tiles');
    expect(logWords(entry({ action: 'deletePlayer', detail: '1 best, 4 runs' }))).toBe(
      'Deleted Alice (0123abcd): 1 best, 4 runs',
    );
    expect(
      logWords(
        entry({
          action: 'joinPlayer',
          detail: 'Bob (4567ef01), with 4 runs, 1 best moved and 0 set aside',
        }),
      ),
    ).toBe('Joined to Alice (0123abcd): Bob (4567ef01), with 4 runs, 1 best moved and 0 set aside');
  });
});

const player = (over: Partial<AdminPlayer>): AdminPlayer => ({
  id: '0123abcd',
  name: 'DKC',
  chosenName: true,
  firstSeen: 0,
  lastSeen: 0,
  visits: 30,
  ip: '',
  country: '',
  city: '',
  track: '',
  runs: 12,
  finishes: 5,
  hidden: false,
  banned: false,
  refused: 0,
  lastRefused: null,
  bests: [],
  ...over,
});
const best = (track: string, timeSeconds: number, achievedAt = 0) => ({
  track,
  timeSeconds,
  achievedAt,
});
const MAIN = player({ id: '4567ef01', name: 'Dave', runs: 4, visits: 2 });

describe('joinConfirmation', () => {
  it('names the players, and says the duplicates go and their runs and visits join', () => {
    const asked = joinConfirmation(MAIN, [player({})]);
    expect(asked.title).toBe('Join DKC (0123abcd) to Dave (4567ef01)?');
    expect(asked.button).toBe('Join');
    expect(asked.points).toEqual([
      'DKC’s 12 runs and 30 visits join Dave’s.',
      'DKC leaves the players list, and a browser with its id plays as Dave from now on, under ' +
        'the name Dave.',
    ]);
    expect(asked.text).toMatch(/cannot be undone/);
  });

  it('names several duplicates', () => {
    const asked = joinConfirmation(MAIN, [
      player({}),
      player({ id: '89abcdef', name: 'Dee', runs: 1, visits: 1 }),
    ]);
    expect(asked.title).toBe('Join DKC (0123abcd) and Dee (89abcdef) to Dave (4567ef01)?');
    expect(asked.points).toEqual([
      'DKC’s 12 runs and 30 visits join Dave’s.',
      'Dee’s 1 run and 1 visit join Dave’s.',
      'DKC and Dee leave the players list, and a browser with any of their ids plays as Dave ' +
        'from now on, under the name Dave.',
    ]);
  });

  it('says the main player keeps its own standing when a duplicate was hidden or banned', () => {
    const asked = joinConfirmation(player({ ...MAIN, hidden: true }), [
      player({ hidden: true, banned: true }),
    ]);
    expect(asked.points[2]).toBe('DKC is hidden and banned; Dave stays hidden, as it is now.');
    const shown = joinConfirmation(MAIN, [player({ banned: true })]);
    expect(shown.points[2]).toBe('DKC is banned; Dave stays shown, as it is now.');
  });

  it('tells apart players of one name, or names differing only in case, by their ids', () => {
    const asked = joinConfirmation(player({ ...MAIN, name: 'DKC' }), [player({})]);
    expect(asked.points[0]).toBe('DKC (0123abcd)’s 12 runs and 30 visits join DKC (4567ef01)’s.');
    const cased = joinConfirmation(player({ ...MAIN, name: 'dkc' }), [player({})]);
    expect(cased.points[0]).toBe('DKC (0123abcd)’s 12 runs and 30 visits join dkc (4567ef01)’s.');
  });
});

describe('joinedBests', () => {
  const entry = (id: string, name: string, timeSeconds: number, place: number | null) => ({
    place,
    name,
    id,
    timeSeconds,
    achievedAt: 0,
    hidden: place === null,
    banned: false,
  });
  const boards = [
    {
      track: 'first',
      entries: [
        entry('aaaaaaaa', 'Ann', 60, 1),
        entry('89abcdef', 'Dee', 61.5, 2),
        entry('bbbbbbbb', 'Hid', 62, null),
        entry('0123abcd', 'DKC', 65, 3),
        entry('cccccccc', 'Cy', 68, 4),
        entry('4567ef01', 'dkc', 70, 5),
      ],
    },
    { track: 'second', entries: [entry('4567ef01', 'dkc', 41.2, 1)] },
    { track: 'third', entries: [] },
  ];

  it('gives the joined player’s line on each stage: the fastest time, its place, and what is set aside', () => {
    const rows = joinedBests(
      player({ ...MAIN, bests: [best('first', 70, 3), best('second', 41.2)] }),
      [
        player({ bests: [best('first', 65)] }),
        player({ id: '89abcdef', name: 'Dee', bests: [best('first', 61.5, 7)] }),
      ],
      boards,
    );
    expect(rows).toEqual([
      {
        track: 'first',
        place: 2,
        timeSeconds: 61.5,
        achievedAt: 7,
        from: 'Dee',
        setAside: ['Dave’s 1:10.00', 'DKC’s 1:05.00'],
      },
      {
        track: 'second',
        place: 1,
        timeSeconds: 41.2,
        achievedAt: 0,
        from: 'Dave',
        setAside: [],
      },
    ]);
  });

  it('keeps the earlier of two equal times', () => {
    const rows = joinedBests(
      player({ ...MAIN, bests: [best('second', 41.2, 9)] }),
      [player({ bests: [best('second', 41.2, 5)] })],
      boards,
    );
    expect(rows[0]).toMatchObject({ from: 'DKC', achievedAt: 5, setAside: ['Dave’s 0:41.20'] });
  });

  it('gives no place to a hidden or banned main player', () => {
    const rows = joinedBests(
      player({ ...MAIN, banned: true, bests: [best('second', 41.2)] }),
      [],
      boards,
    );
    expect(rows[0].place).toBeNull();
  });
});

describe('joinCandidates', () => {
  const p = (id: string, name: string) => ({ id, name });

  it('lists the other players, those of the main player’s name first, keeping their order', () => {
    const players = [p('1', 'Ann'), p('2', 'dkc'), p('3', 'Bob'), p('4', 'DKC'), p('5', ' Dkc')];
    expect(joinCandidates(players[1], players).map((x) => x.id)).toEqual(['4', '5', '1', '3']);
  });
});
