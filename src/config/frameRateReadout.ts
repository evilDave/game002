/** The dev menu's frame-rate readout and its switches for finding what is slow. */
export const FRAME_RATE_READOUT_CONFIG = {
  /** How far back the slowest frame is looked for, seconds. */
  slowestWindowSeconds: 5,
  /** How often the readout's text is written, seconds, so it can be read and costs little. */
  refreshSeconds: 0.25,
  /** The drawing resolutions offered, as shares of the device's pixels, each with its label. */
  resolutionChoices: [
    { share: 1, label: 'Full' },
    { share: 1 / 2, label: '½' },
    { share: 1 / 3, label: '⅓' },
  ],
};
