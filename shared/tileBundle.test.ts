import { describe, expect, it } from 'vitest';
import { packTileBundle, unpackTileBundle } from './tileBundle';

describe('tile bundles', () => {
  it('gives back the version and every tile', () => {
    const tiles = [
      { index: 3, data: new Uint8Array([1, 2, 3]) },
      { index: 17, data: new Uint8Array([9]) },
      { index: 20, data: new Uint8Array([]) },
    ];
    expect(unpackTileBundle(packTileBundle(42, tiles))).toEqual({ version: 42, tiles });
  });

  it('holds just the version when nothing changed', () => {
    expect(unpackTileBundle(packTileBundle(5, []))).toEqual({ version: 5, tiles: [] });
  });

  it('refuses a bundle that is cut short', () => {
    const packed = packTileBundle(1, [{ index: 0, data: new Uint8Array([1, 2, 3]) }]);
    expect(() => unpackTileBundle(packed.subarray(0, packed.byteLength - 1))).toThrow();
  });
});
