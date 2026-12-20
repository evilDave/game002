import { describe, expect, it } from 'vitest';
import { parseTrack } from './parseTrack';

const small = `
.......
.A..b..
.::::C.
.......
`;

/** One row of a track, with a ring of grass all round it. */
function ring(row: string): string {
  const grass = '.'.repeat(row.length + 2);
  return [grass, `.${row}.`, grass].join('\n');
}

describe('parseTrack', () => {
  it('reads the grid size', () => {
    const layout = parseTrack(small);
    expect(layout.columns).toBe(7);
    expect(layout.rows).toBe(4);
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
.....
.:::.
.:b:.
.:::.
..A..
..C..
.....`);
    expect(layout.gravel[1]).toEqual([false, true, true, true, false]);
    expect(layout.gravel[2]).toEqual([false, true, true, true, false]);
    expect(layout.gravel[4]).toEqual([false, false, false, false, false]);
  });

  it('refuses rows of different lengths', () => {
    expect(() => parseTrack('.....\n.A...\n..B.\n.....')).toThrow(/row 3/);
  });

  it('refuses a gap in the letters', () => {
    expect(() => parseTrack(ring('A.C'))).toThrow(/b/);
  });

  it('refuses a repeated letter', () => {
    expect(() => parseTrack(ring('A.b.B'))).toThrow(/twice/);
  });

  it('refuses a finish that is not a gate', () => {
    expect(() => parseTrack(ring('A.b'))).toThrow(/finish/);
  });

  it('refuses unknown characters', () => {
    expect(() => parseTrack(ring('A.#.B'))).toThrow(/#/);
  });

  it('refuses a track whose outside edge is not all grass', () => {
    expect(() => parseTrack('.....\n.A.B.\n.....')).not.toThrow();
    expect(() => parseTrack('.....\n.A.B:\n.....')).toThrow(/edge.*row 2, column 5/);
    expect(() => parseTrack('.:...\n.A.B.\n.....')).toThrow(/edge.*row 1, column 2/);
    expect(() => parseTrack('.....\nA..B.\n.....')).toThrow(/edge.*row 2, column 1/);
    expect(() => parseTrack('.....\n.A.B.\n...:.')).toThrow(/edge.*row 3, column 4/);
  });
});
