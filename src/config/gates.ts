/** How gate posts look. Colours are red, green, blue, each 0 to 1. */
export const GATES_CONFIG = {
  /** Post diameter, metres. */
  postDiameterM: 0.9,
  /** Post height, metres. */
  postHeightM: 1.4,
  /** The gate to pass next. */
  nextColour: [1, 0.55, 0.05] as [number, number, number],
  /** Gates still to come after the next one. */
  laterColour: [0.92, 0.92, 0.92] as [number, number, number],
  /** Gates already passed. */
  clearedColour: [0.25, 0.45, 0.25] as [number, number, number],
  /** Width of the line drawn across the next gate, metres. */
  nextLineWidthM: 0.25,
  /** Opacity of the line drawn across the next gate, 0 to 1. */
  nextLineAlpha: 0.5,
  /** Gap between the next-gate arrow and the screen's edge, pixels. */
  arrowMarginPx: 36,
};
