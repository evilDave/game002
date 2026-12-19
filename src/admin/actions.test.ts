import { describe, expect, it } from 'vitest';
import type { AdminLogEntry } from '../../shared/adminProtocol';
import { actRequest, confirmation, logWords } from './actions';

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
  });
});
