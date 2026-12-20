import { RACER_CONFIG } from './config';
import type { BotSettings, Line } from './driver';
import type { Stage } from './stage';

/**
 * Everything the search tunes: the line, as values at knots every `knotSpacingM` along the centre
 * line, and the bot's settings.
 */
export interface Solution {
  /** How far the line is to the left of the centre line at each knot (negative: right), metres. */
  offsetsM: number[];
  /** The planned speed at each knot, as a share of the speed the bend's grip allows. */
  speedScales: number[];
  /** The handbrake at each knot: on where above 0. */
  handbrake: number[];
  bot: BotSettings;
}

/** The value at knot position `t` (knot index, with a fraction), by Catmull-Rom between knots. */
export function knotValue(values: number[], t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const at = (k: number) => values[Math.max(0, Math.min(values.length - 1, k))];
  const p0 = at(i - 1);
  const p1 = at(i);
  const p2 = at(i + 1);
  const p3 = at(i + 2);
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * f +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f +
      (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f)
  );
}

/** The knot position (knot index, with a fraction) at a distance along the centre line. */
export function knotAt(arcM: number): number {
  return arcM / RACER_CONFIG.knotSpacingM;
}

/** A solution with the line on the centre line, at one speed scale, the handbrake never used. */
export function centreSolution(stage: Stage, speedScale = 0.8): Solution {
  return {
    offsetsM: new Array<number>(stage.knotCount).fill(0),
    speedScales: new Array<number>(stage.knotCount).fill(speedScale),
    handbrake: new Array<number>(stage.knotCount).fill(-1),
    bot: { ...RACER_CONFIG.startingBot },
  };
}

/**
 * The racing line a solution makes: a point beside each centre-line point, then straight on past
 * the finish, with a speed plan from the line's bends and the grip of the ground under it.
 */
export function buildLine(stage: Stage, solution: Solution): Line {
  const c = RACER_CONFIG;
  const centre = stage.track.centreline;
  const x: number[] = [];
  const y: number[] = [];
  const knot: number[] = [];
  for (let i = 0; i < centre.length; i++) {
    const t = knotAt(stage.arc[i]);
    const offset = knotValue(solution.offsetsM, t);
    x.push(centre[i].x + stage.normals[i].x * offset);
    y.push(centre[i].y + stage.normals[i].y * offset);
    knot.push(t);
  }
  const last = centre.length - 1;
  const heading = Math.atan2(y[last] - y[last - 2], x[last] - x[last - 2]);
  for (let k = 1; k <= c.runOutM; k++) {
    x.push(x[last] + Math.cos(heading) * k);
    y.push(y[last] + Math.sin(heading) * k);
    knot.push(knotAt(stage.length));
  }
  const s = [0];
  for (let i = 1; i < x.length; i++)
    s.push(s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));

  const v: number[] = [];
  for (let i = 0; i < x.length; i++) {
    // The same span either side, shorter near the ends: a span on one side only would see a bend
    // at the very end of the line, and the bot would brake for it on the way to the finish.
    const span = Math.min(c.bendSpanPoints, i, x.length - 1 - i);
    const a = i - span;
    const b = i + span;
    const turn =
      span === 0
        ? 0
        : Math.abs(
            wrapAngle(Math.atan2(y[b] - y[i], x[b] - x[i]) - Math.atan2(y[i] - y[a], x[i] - x[a])),
          );
    const curvature = turn / Math.max(s[b] - s[a], 0.1) + c.minCurvaturePerM;
    const grip = stage.settings.surfaces[stage.track.surfaceAt(x[i], y[i])].grip;
    const gripSpeed = Math.sqrt((grip * c.gravityMps2) / curvature);
    v.push(Math.min(c.maxPlannedSpeedMps, gripSpeed * knotValue(solution.speedScales, knot[i])));
  }
  const hb = knot.map((t) => knotValue(solution.handbrake, t));
  return { x, y, s, v, hb };
}

/**
 * How far, in all, the line passes its gates beyond the stage's gate limit, metres. The search
 * adds a penalty for it, since a line that close to a post risks missing the gate.
 */
export function gateExcessM(stage: Stage, offsetsM: number[]): number {
  let excess = 0;
  for (const arc of stage.gateArc) {
    const offset = Math.abs(knotValue(offsetsM, knotAt(arc)));
    if (offset > stage.gateLimitM) excess += offset - stage.gateLimitM;
  }
  return excess;
}

/**
 * Sideways offsets for a starting line: the centre line pulled straight, point by point, within a
 * corridor either side of it (narrower at gates, and none at the start, where the car sits).
 */
export function smoothedOffsets(stage: Stage, corridorM: number, spanPoints: number): number[] {
  const s = RACER_CONFIG.startingLines;
  const centre = stage.track.centreline;
  const n = centre.length;
  const normals = stage.normals;
  const limit = centre.map((_, i) => {
    if (i < s.heldStartPoints) return 0;
    let l = corridorM;
    for (const g of stage.gatePoints) {
      if (Math.abs(i - g) < s.gateHoldPoints) l = Math.min(l, stage.gateLimitM);
    }
    return l;
  });
  const o = new Array<number>(n).fill(0);
  const px = (i: number) => centre[i].x + normals[i].x * o[i];
  const py = (i: number) => centre[i].y + normals[i].y * o[i];
  for (let pass = 0; pass < s.passes; pass++) {
    for (let i = 1; i < n - 1; i++) {
      const a = Math.max(0, i - spanPoints);
      const b = Math.min(n - 1, i + spanPoints);
      const tx = (px(a) + px(b)) / 2;
      const ty = (py(a) + py(b)) / 2;
      o[i] += s.pull * ((tx - px(i)) * normals[i].x + (ty - py(i)) * normals[i].y);
      o[i] = Math.max(-limit[i], Math.min(limit[i], o[i]));
    }
  }
  return Array.from({ length: stage.knotCount }, (_, k) => {
    const arc = k * RACER_CONFIG.knotSpacingM;
    const i = stage.arc.findIndex((d) => d >= arc);
    return o[i < 0 ? n - 1 : i];
  });
}

/** The same angle, between -π and π. */
function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
