import { describe, expect, it } from 'vitest';
import { PLAYER_KEY_PATTERN } from '../../shared/protocol';
import { playerKey } from './player';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

describe('playerKey', () => {
  it('makes a key the server accepts the first time', () => {
    expect(playerKey(memoryStorage())).toMatch(PLAYER_KEY_PATTERN);
  });

  it('keeps the same key for later visits', () => {
    const storage = memoryStorage();
    expect(playerKey(storage)).toBe(playerKey(storage));
  });

  it('makes a new key if the kept one is not a key', () => {
    const storage = memoryStorage();
    storage.setItem('game002.player', 'nope');
    expect(playerKey(storage)).toMatch(PLAYER_KEY_PATTERN);
  });
});
