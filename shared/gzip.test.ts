import { describe, expect, it } from 'vitest';
import { gunzip, gzip } from './gzip';

describe('gzip', () => {
  it('gives back what it was given', async () => {
    const bytes = new Uint8Array(10000).map((_, i) => (i % 7 === 0 ? i % 256 : 0));
    expect(await gunzip(await gzip(bytes))).toEqual(bytes);
  });

  it('makes a mostly empty tile small', async () => {
    const tile = new Uint8Array(512 * 512 * 4);
    tile.fill(200, 1000, 2000);
    expect((await gzip(tile)).byteLength).toBeLessThan(2000);
  });
});
