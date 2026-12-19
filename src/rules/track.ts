import type { TrackConfig } from '../config/track';
import type { Surface } from '../config/surfaces';
import type { TrackLayout } from '../level/parseTrack';
import { placeGates } from './gates';
import { distanceToSegment, type Vec2 } from './geometry';
import { sampleCurveThrough } from './spline';

/** A pair of posts the car must pass between. */
export interface Gate {
  /** Post on the left of the road, looking along it. */
  a: Vec2;
  /** Post on the right of the road. */
  b: Vec2;
  /** Direction along the road at the gate, radians anticlockwise from east. */
  heading: number;
  isFinish: boolean;
}

export interface Pose {
  x: number;
  y: number;
  /** Radians anticlockwise from east. */
  heading: number;
}

/** A track built from its layout: the road, its surfaces and its gates, in metres. */
export interface Track {
  /** Identifies this exact track, so saved marks and times are only used with it. */
  key: string;
  widthM: number;
  heightM: number;
  /** Points along the middle of the road, start to finish. */
  centreline: Vec2[];
  /** Where the car starts, on the start line. */
  start: Pose;
  /** Gates in the order they must be passed; the last is the finish. */
  gates: Gate[];
  roadWidthM: number;
  shoulderWidthM: number;
  /** Distance to the middle of the road, metres; Infinity when far from it. */
  roadDistance(x: number, y: number): number;
  /** How much gravel ground is here, 0 (none) to 1; gravel where above 0.5. */
  gravelAmount(x: number, y: number): number;
  surfaceAt(x: number, y: number): Surface;
}

export function buildTrack(layout: TrackLayout, config: TrackConfig): Track {
  const cell = config.cellSizeM;
  const widthM = layout.columns * cell;
  const heightM = layout.rows * cell;
  const toWorld = (column: number, row: number): Vec2 => ({
    x: (column + 0.5) * cell,
    y: (layout.rows - row - 0.5) * cell,
  });

  const controls = layout.controlPoints.map((p) => toWorld(p.column, p.row));
  const curve = sampleCurveThrough(controls, config.centrelineSpacingM);
  const centreline = curve.points;

  const headingAt = (index: number): number => {
    const before = centreline[Math.max(0, index - 1)];
    const after = centreline[Math.min(centreline.length - 1, index + 1)];
    return Math.atan2(after.y - before.y, after.x - before.x);
  };

  const halfGate = config.roadWidthM / 2 + config.gateMarginM;
  const last = layout.controlPoints.length - 1;
  const insisted = layout.controlPoints.flatMap((point, i) =>
    i > 0 && (point.gate || i === last) ? [curve.controlIndices[i]] : [],
  );
  const gates: Gate[] = placeGates(centreline, insisted, config.gatePlacement).map((index) => {
    const centre = centreline[index];
    const heading = headingAt(index);
    const left = { x: -Math.sin(heading), y: Math.cos(heading) };
    return {
      a: { x: centre.x + left.x * halfGate, y: centre.y + left.y * halfGate },
      b: { x: centre.x - left.x * halfGate, y: centre.y - left.y * halfGate },
      heading,
      isFinish: index === centreline.length - 1,
    };
  });

  const roadDistance = buildRoadDistance(
    centreline,
    widthM,
    heightM,
    cell,
    config.roadWidthM / 2 + config.shoulderWidthM + cell,
  );

  const gravelAmount = (x: number, y: number): number => {
    // A quadratic B-spline blend of the nearest 3 × 3 cells, so gravel patches come out as
    // rounded shapes rather than squares.
    const gx = x / cell - 0.5;
    const gy = layout.rows - 0.5 - y / cell;
    const c = Math.round(gx);
    const r = Math.round(gy);
    const wx = bSplineWeights(gx - c);
    const wy = bSplineWeights(gy - r);
    let total = 0;
    for (let dr = -1; dr <= 1; dr++) {
      const rr = Math.max(0, Math.min(layout.rows - 1, r + dr));
      for (let dc = -1; dc <= 1; dc++) {
        const cc = Math.max(0, Math.min(layout.columns - 1, c + dc));
        if (layout.gravel[rr][cc]) total += wx[dc + 1] * wy[dr + 1];
      }
    }
    return total;
  };

  const roadHalf = config.roadWidthM / 2;
  const shoulderEdge = roadHalf + config.shoulderWidthM;
  const surfaceAt = (x: number, y: number): Surface => {
    const d = roadDistance(x, y);
    const gravelGround = gravelAmount(x, y) > 0.5;
    if (d <= roadHalf) return gravelGround ? 'gravel' : 'tarmac';
    if (d <= shoulderEdge) return 'gravel';
    return gravelGround ? 'gravel' : 'grass';
  };

  const startIndex = curve.controlIndices[0];
  return {
    key: trackKey(layout, config),
    widthM,
    heightM,
    centreline,
    start: { ...centreline[startIndex], heading: headingAt(startIndex) },
    gates,
    roadWidthM: config.roadWidthM,
    shoulderWidthM: config.shoulderWidthM,
    roadDistance,
    gravelAmount,
    surfaceAt,
  };
}

/** Weights of the cells before, at and after a point `t` (-0.5 to 0.5) from a cell's centre. */
function bSplineWeights(t: number): [number, number, number] {
  return [0.5 * (0.5 - t) ** 2, 0.75 - t * t, 0.5 * (0.5 + t) ** 2];
}

/**
 * Distance to the nearest centre-line segment, found quickly by keeping, for each square of the
 * map, the segments that pass within `reach` metres of it.
 */
function buildRoadDistance(
  centreline: Vec2[],
  widthM: number,
  heightM: number,
  bucketSize: number,
  reach: number,
): (x: number, y: number) => number {
  const columns = Math.ceil(widthM / bucketSize);
  const rows = Math.ceil(heightM / bucketSize);
  const buckets: number[][] = Array.from({ length: columns * rows }, () => []);
  for (let i = 0; i < centreline.length - 1; i++) {
    const a = centreline[i];
    const b = centreline[i + 1];
    const c0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach) / bucketSize));
    const c1 = Math.min(columns - 1, Math.floor((Math.max(a.x, b.x) + reach) / bucketSize));
    const r0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - reach) / bucketSize));
    const r1 = Math.min(rows - 1, Math.floor((Math.max(a.y, b.y) + reach) / bucketSize));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) buckets[r * columns + c].push(i);
    }
  }
  return (x, y) => {
    const c = Math.floor(x / bucketSize);
    const r = Math.floor(y / bucketSize);
    if (c < 0 || r < 0 || c >= columns || r >= rows) return Infinity;
    let best = Infinity;
    const p = { x, y };
    for (const i of buckets[r * columns + c]) {
      best = Math.min(best, distanceToSegment(p, centreline[i], centreline[i + 1]));
    }
    return best;
  };
}

/**
 * Keys that records were kept under before gates were placed by rule (#26), by the key of the
 * road they belong to. A track keeps its old key, and so its records, while its road is unchanged.
 */
const KEPT_KEYS: Record<string, string> = {
  '1gur7e3': '1ffq8gj',
  mkwvi9: 'hmqua8',
};

/**
 * A short hash of everything that shapes the road and its ground. Gates are left out, so moving
 * them keeps a track's records.
 */
function trackKey(layout: TrackLayout, config: TrackConfig): string {
  const road = {
    columns: layout.columns,
    rows: layout.rows,
    points: layout.controlPoints.map(({ letter, column, row }) => [letter, column, row]),
    gravel: layout.gravel,
  };
  const { cellSizeM, roadWidthM, shoulderWidthM, centrelineSpacingM } = config;
  const key = hash(
    JSON.stringify([road, cellSizeM, roadWidthM, shoulderWidthM, centrelineSpacingM]),
  );
  return KEPT_KEYS[key] ?? key;
}

function hash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
