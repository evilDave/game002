/** How tyre marks are laid and drawn. */
export const MARKS_CONFIG = {
  /** Resolution of the tyre-mark layers, pixels per metre. */
  pixelsPerMetre: 10,
  /** Size of each square mark tile, pixels. */
  tileSizePx: 512,
  /** Width of one tyre's mark, metres. */
  tyreWidthM: 0.24,
  /** Distance a wheel travels before the next piece of mark is laid, metres. */
  segmentLengthM: 0.35,
  /** A wheel jumping further than this in one step starts a new mark (for example after a restart), metres. */
  maxJumpM: 3,
  /** Colour of the best run's marks, as red, green, blue, each 0 to 255. */
  bestColour: [255, 170, 30] as [number, number, number],
  /** Colour of the record run's line, when someone else holds the record, as red, green, blue. */
  recordColour: [90, 200, 255] as [number, number, number],
  /** Opacity of the best and record runs' lines while rolling, 0 to 1. */
  bestBaseAlpha: 0.55,
  /** Opacity of the best and record runs' lines at their most sliding, 0 to 1. */
  bestMaxAlpha: 0.95,
  /** Seconds to wait after marks change before saving them. */
  saveDelaySeconds: 2,
};
