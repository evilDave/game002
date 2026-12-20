import { CAR_CONFIG } from '../../src/config/car';
import { RUN_CONFIG } from '../../src/config/run';
import { SURFACE_CONFIG } from '../../src/config/surfaces';
import { TRACK_CONFIG } from '../../src/config/track';
import { parseTrack } from '../../src/level/parseTrack';
import { TRACKS } from '../../src/level/tracks';
import type { Vec2 } from '../../src/rules/geometry';
import type { RunSettings } from '../../src/rules/run';
import { buildTrack, type Track } from '../../src/rules/track';
import { RACER_CONFIG } from './config';

/** A stage as the racer sees it: the game's own track, with the measures a line is built on. */
export interface Stage {
  /** The stage's `id` in the game's list of tracks. */
  id: string;
  track: Track;
  /** The game's settings for a run, as the game uses them. */
  settings: RunSettings;
  /** Distance along the centre line to each of its points, metres. */
  arc: number[];
  /** Length of the centre line, metres. */
  length: number;
  /** At each centre-line point, the unit vector to the left of the road. */
  normals: Vec2[];
  /** Index of the centre-line point at each gate. */
  gatePoints: number[];
  /** Distance along the centre line to each gate, metres. */
  gateArc: number[];
  /** How far from the centre line the line may cross a gate without a penalty, metres. */
  gateLimitM: number;
  /** How many knots a line on this stage has. */
  knotCount: number;
}

/** The ids of the stages in the game, the dev-only ones last. */
export function stageIds(): string[] {
  return [...TRACKS].sort((a, b) => Number(!!a.devOnly) - Number(!!b.devOnly)).map((t) => t.id);
}

/** The stage with this id, built from the game's own track list and config. */
export function loadStage(id: string): Stage {
  const entry = TRACKS.find((t) => t.id === id);
  if (!entry) throw new Error(`No stage "${id}". The stages are: ${stageIds().join(', ')}.`);
  return stageFromTrack(id, buildTrack(parseTrack(entry.text), TRACK_CONFIG));
}

/** The racer's view of a track the game has built. */
export function stageFromTrack(id: string, track: Track): Stage {
  const centre = track.centreline;
  const arc = [0];
  for (let i = 1; i < centre.length; i++) {
    arc.push(arc[i - 1] + Math.hypot(centre[i].x - centre[i - 1].x, centre[i].y - centre[i - 1].y));
  }
  const length = arc[arc.length - 1];
  const normals = centre.map((_, i) => {
    const a = centre[Math.max(0, i - 1)];
    const b = centre[Math.min(centre.length - 1, i + 1)];
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    return { x: -Math.sin(heading), y: Math.cos(heading) };
  });
  const gatePoints = track.gates.map((gate) => nearestPoint(centre, midpoint(gate.a, gate.b)));
  const halfGate =
    Math.hypot(track.gates[0].a.x - track.gates[0].b.x, track.gates[0].a.y - track.gates[0].b.y) /
    2;
  return {
    id,
    track,
    settings: {
      car: CAR_CONFIG,
      surfaces: SURFACE_CONFIG,
      countdownSeconds: RUN_CONFIG.countdownSeconds,
    },
    arc,
    length,
    normals,
    gatePoints,
    gateArc: gatePoints.map((i) => arc[i]),
    gateLimitM: halfGate - RACER_CONFIG.gateClearanceM,
    knotCount: Math.ceil(length / RACER_CONFIG.knotSpacingM) + 1,
  };
}

/** Index of the point nearest to `p`. */
export function nearestPoint(points: Vec2[], p: Vec2): number {
  let best = 0;
  let bestD2 = Infinity;
  points.forEach((q, i) => {
    const d2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  });
  return best;
}

function midpoint(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
