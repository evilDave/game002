import { PLAYER_KEY_PATTERN } from '../../shared/protocol';

const STORAGE_KEY = 'game002.player';

/**
 * The player's secret key, made the first time the game runs in this browser and kept for later
 * visits. It is sent with every record; the server keeps only a hash of it.
 */
export function playerKey(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): string {
  const kept = storage.getItem(STORAGE_KEY);
  if (kept && PLAYER_KEY_PATTERN.test(kept)) return kept;
  const key = crypto.randomUUID();
  storage.setItem(STORAGE_KEY, key);
  return key;
}
