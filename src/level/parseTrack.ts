/**
 * A track's text grid, one character per cell; row 0 is the north edge.
 *
 * Legend:
 *   .      grass
 *   :      gravel ground
 *   a–z    a point the road passes through, in letter order
 *   A–Z    the same, with a gate a designer insists on there
 *
 * The road runs smoothly through the points from the first letter (the start) to the last (the
 * finish, which must be uppercase, as it is a gate). The game places the other gates by rule
 * (placeGates in src/rules/gates.ts). The first letter's case does not matter:
 * the start is a line on the road, not a gate. A letter's own cell counts as gravel when most of
 * the cells around it are gravel.
 *
 * Every cell on the grid's outside edge must be grass: the fence runs along that edge, and the
 * grass generated beyond it matches the grass inside.
 */
export interface TrackLayout {
  columns: number;
  rows: number;
  controlPoints: ControlPoint[];
  /** gravel[row][column]: true where the ground is gravel. */
  gravel: boolean[][];
}

export interface ControlPoint {
  /** Lowercase letter giving the point's place in the order. */
  letter: string;
  column: number;
  row: number;
  /** True if a designer insists on a gate here. */
  gate: boolean;
}

export function parseTrack(text: string): TrackLayout {
  const lines = text.split('\n').map((line) => line.trimEnd());
  while (lines.length > 0 && lines[0].trim() === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length === 0) throw new Error('The track is empty');

  const columns = lines[0].length;
  const rows = lines.length;
  const cells: string[][] = lines.map((line, row) => {
    if (line.length !== columns) {
      throw new Error(`Track row ${row + 1} has ${line.length} cells, expected ${columns}`);
    }
    return [...line];
  });

  cells.forEach((rowCells, row) =>
    rowCells.forEach((ch, column) => {
      const onEdge = row === 0 || row === rows - 1 || column === 0 || column === columns - 1;
      if (onEdge && ch !== '.') {
        throw new Error(
          `The track's outside edge must be all grass, but row ${row + 1}, column ${column + 1} is "${ch}"`,
        );
      }
    }),
  );

  const found = new Map<string, ControlPoint>();
  cells.forEach((rowCells, row) =>
    rowCells.forEach((ch, column) => {
      if (ch === '.' || ch === ':') return;
      if (!/^[a-zA-Z]$/.test(ch)) {
        throw new Error(`Unknown character "${ch}" at row ${row + 1}, column ${column + 1}`);
      }
      const letter = ch.toLowerCase();
      if (found.has(letter)) throw new Error(`The letter "${letter}" appears twice`);
      found.set(letter, { letter, column, row, gate: ch !== letter });
    }),
  );

  const controlPoints: ControlPoint[] = [];
  for (let i = 0; i < found.size; i++) {
    const letter = String.fromCharCode(97 + i);
    const point = found.get(letter);
    if (!point) throw new Error(`The letters skip "${letter}"`);
    controlPoints.push(point);
  }
  if (controlPoints.length < 2) throw new Error('A track needs a start and a finish');
  if (!controlPoints[controlPoints.length - 1].gate) {
    throw new Error('The finish (the last letter) must be uppercase, as it is a gate');
  }

  const isGravelChar = (row: number, column: number): boolean => cells[row]?.[column] === ':';
  const gravel = cells.map((rowCells, row) =>
    rowCells.map((ch, column) => {
      if (ch === ':') return true;
      if (ch === '.') return false;
      let gravelNeighbours = 0;
      let neighbours = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          if (cells[row + dr]?.[column + dc] === undefined) continue;
          neighbours++;
          if (isGravelChar(row + dr, column + dc)) gravelNeighbours++;
        }
      }
      return gravelNeighbours * 2 > neighbours;
    }),
  );

  return { columns, rows, controlPoints, gravel };
}
