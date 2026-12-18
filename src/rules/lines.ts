import type { Surface, SurfaceSettings } from '../config/surfaces';
import type { MarkSegment } from './marks';

/** How one of the highlighted lines (the record, the player's best) is drawn. */
export interface LineStyle {
  /** Red, green, blue, each 0 to 255. */
  colour: [number, number, number];
  /** Opacity while rolling, 0 to 1. */
  baseAlpha: number;
  /** Opacity at the hardest slide, 0 to 1. */
  maxAlpha: number;
}

/** How strongly a piece of a highlighted line is drawn: firmer than tyre marks, darker where it slid. */
export function lineAlpha(
  style: LineStyle,
  segment: MarkSegment,
  surfaces: Record<Surface, SurfaceSettings>,
): number {
  const strength = Math.min(1, segment.alpha / surfaces[segment.surface].markMaxAlpha);
  return style.baseAlpha + (style.maxAlpha - style.baseAlpha) * strength;
}

/** The style of the player's own best line: the record's when it is the record. */
export function ownLineStyle(
  holdsRecord: boolean,
  styles: { record: LineStyle; best: LineStyle },
): LineStyle {
  return holdsRecord ? styles.record : styles.best;
}
