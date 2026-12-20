import { beforeAll, describe, expect, it } from 'vitest';
import { hashPagesPassword, type PagesPasswordHash } from './pagesPassword';
import { pagesSession } from './session';

/** Storage kept in memory, as the browser's `localStorage` keeps it across visits. */
function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

describe('signing in on the GitHub Pages copy', () => {
  let kept: PagesPasswordHash;
  beforeAll(async () => {
    kept = await hashPagesPassword('open sesame', 1000);
  });

  it('starts signed out, and refuses a wrong password', async () => {
    const session = pagesSession(kept, memoryStorage());
    expect(await session.signedIn()).toBe(false);
    expect(await session.signIn('guess')).toBe('Wrong password');
    expect(await session.signedIn()).toBe(false);
  });

  it('stays signed in across visits until signing out', async () => {
    const storage = memoryStorage();
    expect(await pagesSession(kept, storage).signIn('open sesame')).toBeNull();
    // A later visit: the same browser's storage, a new page.
    const later = pagesSession(kept, storage);
    expect(await later.signedIn()).toBe(true);
    await later.signOut();
    expect(await pagesSession(kept, storage).signedIn()).toBe(false);
  });

  it('signs everyone out when the password changes', async () => {
    const storage = memoryStorage();
    await pagesSession(kept, storage).signIn('open sesame');
    const changed = await hashPagesPassword('open sesame', 1000);
    expect(await pagesSession(changed, storage).signedIn()).toBe(false);
  });

  it('never signs in where the build has no password', async () => {
    const storage = memoryStorage();
    const session = pagesSession(null, storage);
    expect(await session.signIn('')).toBe('Admin is not set up');
    expect(await session.signIn('open sesame')).toBe('Admin is not set up');
    storage.setItem('game002.admin', '');
    expect(await session.signedIn()).toBe(false);
  });
});
