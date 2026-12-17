import type { Vec2 } from './geometry';

export interface SampledCurve {
  /** Points along the curve, in order. */
  points: Vec2[];
  /** For each control point, the index in points where the curve passes through it. */
  controlIndices: number[];
}

/**
 * A smooth curve through the control points (a centripetal Catmull-Rom spline, which neither
 * loops nor overshoots), sampled about every `spacing` metres.
 */
export function sampleCurveThrough(controls: Vec2[], spacing: number): SampledCurve {
  if (controls.length < 2) throw new Error('A curve needs at least two control points');
  const n = controls.length;
  const at = (i: number): Vec2 => {
    if (i < 0) return mirror(controls[0], controls[1]);
    if (i >= n) return mirror(controls[n - 1], controls[n - 2]);
    return controls[i];
  };

  const points: Vec2[] = [];
  const controlIndices: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    const steps = Math.max(1, Math.ceil(distance(p1, p2) / spacing));
    controlIndices.push(points.length);
    for (let s = 0; s < steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps;
      points.push(barryGoldman(p0, p1, p2, p3, t0, t1, t2, t3, t));
    }
  }
  controlIndices.push(points.length);
  points.push({ ...controls[n - 1] });
  return { points, controlIndices };
}

function mirror(end: Vec2, neighbour: Vec2): Vec2 {
  return { x: 2 * end.x - neighbour.x, y: 2 * end.y - neighbour.y };
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function knot(a: Vec2, b: Vec2): number {
  return Math.max(1e-4, Math.sqrt(distance(a, b)));
}

function lerp(a: Vec2, b: Vec2, ta: number, tb: number, t: number): Vec2 {
  const wa = (tb - t) / (tb - ta);
  const wb = (t - ta) / (tb - ta);
  return { x: a.x * wa + b.x * wb, y: a.y * wa + b.y * wb };
}

function barryGoldman(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  t0: number,
  t1: number,
  t2: number,
  t3: number,
  t: number,
): Vec2 {
  const a1 = lerp(p0, p1, t0, t1, t);
  const a2 = lerp(p1, p2, t1, t2, t);
  const a3 = lerp(p2, p3, t2, t3, t);
  const b1 = lerp(a1, a2, t0, t2, t);
  const b2 = lerp(a2, a3, t1, t3, t);
  return lerp(b1, b2, t1, t2, t);
}
