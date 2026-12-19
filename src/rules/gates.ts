import type { GatePlacementConfig } from '../config/track';
import { wrapAngle, type Vec2 } from './geometry';

/**
 * Where a stage's gates go, as indices into its centre line, in order; the last is the finish.
 *
 * A gate goes in the middle of each straight between two corners, except a straight too short
 * to count, where the corners either side are one set. Then, wherever the road turns further
 * than the limit between two gates in a row (the start line counting as the first), gates are
 * added at the gentlest points of the bend, as few as will do. Gates a designer insists on
 * (`fixed`, which must include the finish) are kept, and no other gate comes close to one.
 * Hand-made and generated stages both place their gates here.
 */
export function placeGates(
  centreline: readonly Vec2[],
  fixed: readonly number[],
  config: GatePlacementConfig,
): number[] {
  const road = measureRoad(centreline);
  const { distance } = road;
  const last = centreline.length - 1;
  const bend = centreline.map((_, i) => bendAt(road, i, config.bendSpanM));
  const insisted = [...new Set(fixed)].sort((a, b) => a - b);

  // Gates on the straights between corners.
  const isCorner = bend.map((k) => k > 1 / config.cornerRadiusM);
  const onStraights: number[] = [];
  let runStart = -1;
  for (let i = 0; i <= last; i++) {
    if (!isCorner[i] && runStart < 0) runStart = i;
    if (runStart >= 0 && (isCorner[i] || i === last)) {
      const runEnd = isCorner[i] ? i - 1 : i;
      const betweenCorners = runStart > 0 && isCorner[i];
      if (betweenCorners && distance[runEnd] - distance[runStart] >= config.minStraightM) {
        onStraights.push(nearestTo(distance, (distance[runStart] + distance[runEnd]) / 2));
      }
      runStart = -1;
    }
  }
  const gates = [...insisted];
  let lastKept = 0;
  for (const candidate of onStraights) {
    const clear = (other: number) =>
      Math.abs(distance[candidate] - distance[other]) >= config.minGapM;
    if (clear(lastKept) && insisted.every(clear)) {
      gates.push(candidate);
      lastKept = candidate;
    }
  }
  gates.sort((a, b) => a - b);

  // More gates wherever the road turns too far between two.
  const maxTurn = (config.maxTurnDeg * Math.PI) / 180;
  const turn = (a: number, b: number) => road.turn[b] - road.turn[a];
  const placed: number[] = [];
  let from = 0;
  for (const to of gates) {
    while (turn(from, to) > maxTurn) {
      const stretchesNeeded = Math.ceil(turn(from, to) / maxTurn);
      const roomy = (i: number) =>
        distance[i] - distance[from] >= config.minGapM &&
        distance[to] - distance[i] >= config.minGapM &&
        turn(from, i) <= maxTurn;
      const keepsFewest = (i: number) => turn(i, to) <= maxTurn * (stretchesNeeded - 1);
      const next =
        gentlest(bend, from + 1, to - 1, (i) => roomy(i) && keepsFewest(i)) ??
        gentlest(bend, from + 1, to - 1, roomy);
      if (next === null) break;
      placed.push(next);
      from = next;
    }
    placed.push(to);
    from = to;
  }
  return placed;
}

/** How far the road turns from one centre-line point to another, left and right added, radians. */
export function roadTurn(centreline: readonly Vec2[], from: number, to: number): number {
  const road = measureRoad(centreline);
  return road.turn[to] - road.turn[from];
}

/** The radius of the road's bend at a centre-line point, metres; Infinity where straight. */
export function bendRadius(centreline: readonly Vec2[], index: number, spanM: number): number {
  const bend = bendAt(measureRoad(centreline), index, spanM);
  return bend > 0 ? 1 / bend : Infinity;
}

interface RoadMeasure {
  /** Metres along the road to each point. */
  distance: number[];
  /**
   * Radians turned since the start, left and right added together, by the segment ending at each
   * point (the turn at a point counts from the next one).
   */
  turn: number[];
}

function measureRoad(centreline: readonly Vec2[]): RoadMeasure {
  const distance = [0];
  const turn = [0];
  let heading = 0;
  for (let i = 1; i < centreline.length; i++) {
    const a = centreline[i - 1];
    const b = centreline[i];
    distance.push(distance[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
    const next = Math.atan2(b.y - a.y, b.x - a.x);
    turn.push(turn[i - 1] + (i > 1 ? Math.abs(wrapAngle(next - heading)) : 0));
    heading = next;
  }
  return { distance, turn };
}

/** How sharply the road bends at a point, measured `span` metres either side, radians a metre. */
function bendAt(road: RoadMeasure, index: number, span: number): number {
  const { distance, turn } = road;
  let lo = index;
  while (lo > 0 && distance[index] - distance[lo - 1] <= span) lo--;
  let hi = index;
  while (hi < distance.length - 1 && distance[hi + 1] - distance[index] <= span) hi++;
  if (hi - lo < 2) return 0;
  // The turns at the points strictly between the span's ends, from the middle of its first
  // segment to the middle of its last.
  const turned = turn[hi] - turn[lo + 1];
  const length = (distance[hi] + distance[hi - 1] - distance[lo + 1] - distance[lo]) / 2;
  return length > 0 ? turned / length : 0;
}

/** The point from `lo` to `hi` that `allowed` passes and bends least, nearest the middle of those. */
function gentlest(
  bend: readonly number[],
  lo: number,
  hi: number,
  allowed: (i: number) => boolean,
): number | null {
  const candidates: number[] = [];
  for (let i = lo; i <= hi; i++) if (allowed(i)) candidates.push(i);
  if (candidates.length === 0) return null;
  const least = Math.min(...candidates.map((i) => bend[i]));
  const middle = (candidates[0] + candidates[candidates.length - 1]) / 2;
  let best = -1;
  for (const i of candidates) {
    if (bend[i] - least > 1e-6) continue;
    if (best < 0 || Math.abs(i - middle) < Math.abs(best - middle)) best = i;
  }
  return best;
}

function nearestTo(distance: readonly number[], target: number): number {
  let best = 0;
  for (let i = 1; i < distance.length; i++) {
    if (Math.abs(distance[i] - target) < Math.abs(distance[best] - target)) best = i;
  }
  return best;
}
