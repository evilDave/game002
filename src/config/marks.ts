import type { LineStyle } from '../rules/lines';

const recordLine: LineStyle = { colour: [255, 205, 70], baseAlpha: 0.4, maxAlpha: 0.7 };
const bestLine: LineStyle = { colour: [160, 185, 235], baseAlpha: 0.2, maxAlpha: 0.4 };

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
  /** The record run's line: a yellowy gold, quite bright. Also the player's own best when it is the record. */
  recordLine,
  /** The player's own best line: a silvery blue, dim so it does not stand out much. */
  bestLine,
  /** Seconds to wait after marks change before saving them. */
  saveDelaySeconds: 2,
};
