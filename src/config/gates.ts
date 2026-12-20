/**
 * How the gate to pass next is shown. Colours are red, green, blue, each 0 to 1. The gate posts'
 * bollards are in `BOLLARDS_CONFIG`.
 */
export const GATES_CONFIG = {
  /** The line drawn across the gate to pass next. */
  nextColour: [1, 0.55, 0.05] as [number, number, number],
  /** Width of the line drawn across the next gate, metres. */
  nextLineWidthM: 0.25,
  /** Opacity of the line drawn across the next gate, 0 to 1. */
  nextLineAlpha: 0.5,
  /** Gap between the next-gate arrow and the screen's edge, pixels. */
  arrowMarginPx: 36,
};
