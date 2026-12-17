import { describe, expect, it } from 'vitest';
import { parseTrack } from './parseTrack';

const small = `
.......
.A..b..
.::::C.
`;

describe('parseTrack', () => {
  it('reads the grid size', () => {
    const layout = parseTrack(small);
    expect(layout.columns).toBe(7);
    expect(layout.rows).toBe(3);
  });

  it('lists control points in letter order, with uppercase ones as gates', () => {
    const layout = parseTrack(small);
    expect(layout.controlPoints).toEqual([
      { letter: 'a', column: 1, row: 1, gate: true },
      { letter: 'b', column: 4, row: 1, gate: false },
      { letter: 'c', column: 5, row: 2, gate: true },
    ]);
  });

  it('marks gravel cells, and a letter surrounded mostly by gravel as gravel too', () => {
    const layout = parseTrack(`
:::
:b:
:::
.A.
.C.`);
    expect(layout.gravel[0]).toEqual([true, true, true]);
    expect(layout.gravel[1]).toEqual([true, true, true]);
    expect(layout.gravel[3]).toEqual([false, false, false]);
  });

  it('refuses rows of different lengths', () => {
    expect(() => parseTrack('A..\n.B')).toThrow(/row 2/);
  });

  it('refuses a gap in the letters', () => {
    expect(() => parseTrack('A.C')).toThrow(/b/);
  });

  it('refuses a repeated letter', () => {
    expect(() => parseTrack('A.b.B')).toThrow(/twice/);
  });

  it('refuses a finish that is not a gate', () => {
    expect(() => parseTrack('A.b')).toThrow(/finish/);
  });

  it('refuses unknown characters', () => {
    expect(() => parseTrack('A.#.B')).toThrow(/#/);
  });
});
