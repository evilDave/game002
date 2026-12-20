import type { Vec2 } from './geometry';

export interface KerbSettings {
  /** A bend gets kerbs where its radius is this or tighter, metres. */
  maxRadiusM: number;
  /** How far the kerbs run on past each end of the tight part, metres. */
  extendM: number;
}

/** Points either side used to measure how sharply the road turns at a point. */
const TURN_WINDOW_POINTS = 3;

/**
 * For each point along the road's centre line, whether the road there is a corner that has kerbs:
 * where it turns on a radius of `maxRadiusM` or tighter, and `extendM` on past either end.
 */
export function kerbedPoints(centreline: Vec2[], settings: KerbSettings): boolean[] {
  const n = centreline.length;
  const along = alongRoad(centreline);
  const tight = centreline.map((_, i) => {
    if (i < TURN_WINDOW_POINTS || i + TURN_WINDOW_POINTS >= n) return false;
    const a = centreline[i - TURN_WINDOW_POINTS];
    const b = centreline[i];
    const c = centreline[i + TURN_WINDOW_POINTS];
    const turn = Math.abs(angleBetween(a, b, c));
    // The two chords' headings are half the window apart along the road.
    const halfLength = (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y)) / 2;
    return turn > 0 && halfLength / turn <= settings.maxRadiusM;
  });

  const kerbed = new Array<boolean>(n).fill(false);
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (!tight[i]) continue;
    while (j < n && along[j] < along[i] - settings.extendM) j++;
    for (let k = j; k < n && along[k] <= along[i] + settings.extendM; k++) kerbed[k] = true;
  }
  return kerbed;
}

/** Which colour a kerb is `alongM` metres along the road: red first, then white, alternating. */
export function stripeAt(alongM: number, stripeLengthM: number): 'red' | 'white' {
  return Math.floor(alongM / stripeLengthM) % 2 === 0 ? 'red' : 'white';
}

/** Distance along the road to each point, metres. */
export function alongRoad(points: Vec2[]): number[] {
  const along = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    along.push(along[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return along;
}

/** The turn from heading a→b to heading b→c, radians, −π to π. */
function angleBetween(a: Vec2, b: Vec2, c: Vec2): number {
  const first = Math.atan2(b.y - a.y, b.x - a.x);
  const second = Math.atan2(c.y - b.y, c.x - b.x);
  let turn = second - first;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn;
}
