import type { Surface, SurfaceSettings } from '../config/surfaces';
import type { WheelState } from './car';

/** A short piece of tyre mark, as laid by one wheel. */
export interface MarkSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Opacity of this piece, 0 to 1. */
  alpha: number;
  surface: Surface;
}

export interface MarkSettings {
  surfaces: Record<Surface, SurfaceSettings>;
  /** Distance a wheel travels before the next piece is laid, metres. */
  segmentLengthM: number;
  /** A wheel jumping further than this starts a new mark, metres. */
  maxJumpM: number;
}

/** Where each wheel's mark has got to, and the hardest slide since. */
export interface MarkRecorder {
  last: ({ x: number; y: number; maxSlip: number } | null)[];
}

export function newMarkRecorder(): MarkRecorder {
  return { last: [null, null, null, null] };
}

/** How dark a mark is on a surface for a given slide, 0 to 1. */
export function markAlpha(surface: SurfaceSettings, slipMps: number): number {
  return Math.min(
    surface.markMaxAlpha,
    surface.markBaseAlpha + surface.markAlphaPerSlipMps * slipMps,
  );
}

/** Follows the wheels and lays a new piece of mark each time a wheel has travelled far enough. */
export function recordMarks(
  recorder: MarkRecorder,
  wheels: WheelState[],
  settings: MarkSettings,
): { recorder: MarkRecorder; segments: MarkSegment[] } {
  const segments: MarkSegment[] = [];
  const last = wheels.map((wheel, i) => {
    const previous = recorder.last[i];
    if (!previous) return { x: wheel.x, y: wheel.y, maxSlip: wheel.slipMps };
    const distance = Math.hypot(wheel.x - previous.x, wheel.y - previous.y);
    const maxSlip = Math.max(previous.maxSlip, wheel.slipMps);
    if (distance > settings.maxJumpM) return { x: wheel.x, y: wheel.y, maxSlip: wheel.slipMps };
    if (distance < settings.segmentLengthM) return { ...previous, maxSlip };
    segments.push({
      x1: previous.x,
      y1: previous.y,
      x2: wheel.x,
      y2: wheel.y,
      alpha: markAlpha(settings.surfaces[wheel.surface], maxSlip),
      surface: wheel.surface,
    });
    return { x: wheel.x, y: wheel.y, maxSlip: wheel.slipMps };
  });
  return { recorder: { last }, segments };
}
