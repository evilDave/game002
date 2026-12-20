import { describe, expect, it } from 'vitest';
import { hashPagesPassword, pagesPasswordMatches } from './pagesPassword';

/** Few rounds, so the tests are quick; the build uses `PAGES_PASSWORD_CONFIG.iterations`. */
const QUICK = 1000;

describe('the Pages copy’s password', () => {
  it('is kept as a salted hash that the right password matches', async () => {
    const kept = await hashPagesPassword('open sesame', QUICK);
    expect(JSON.stringify(kept)).not.toContain('open sesame');
    expect(kept.iterations).toBe(QUICK);
    expect(kept.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(kept.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await pagesPasswordMatches('open sesame', kept)).toBe(true);
  });

  it('refuses any other password', async () => {
    const kept = await hashPagesPassword('open sesame', QUICK);
    for (const wrong of ['', 'open sesam', 'Open sesame', 'open sesame ']) {
      expect(await pagesPasswordMatches(wrong, kept)).toBe(false);
    }
  });

  it('is salted afresh each build, so the same password never hashes the same', async () => {
    const [a, b] = await Promise.all([
      hashPagesPassword('open sesame', QUICK),
      hashPagesPassword('open sesame', QUICK),
    ]);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });
});
