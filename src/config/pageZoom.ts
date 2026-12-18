/** Keeping the browser from zooming the page, and the dev readout's count of what would have. */
export const PAGE_ZOOM_CONFIG = {
  /** A page zoomed past this scale is set back to 1, times the page's own size. */
  zoomedAboveScale: 1.01,
  /**
   * The viewport's largest scale is changed to this for a moment, then put back to 1, to make the
   * browser fit a zoomed page again; times the page's own size.
   */
  undoNudgeMaximumScale: 1.01,
  /** Longest a finger can stay down and still count as a tap, milliseconds. */
  tapMaxMs: 300,
  /** Longest between one tap lifting and the next landing for the two to count as a double tap, milliseconds. */
  doubleTapMaxGapMs: 350,
  /** Farthest apart two taps can land and still count as a double tap, pixels. */
  doubleTapMaxDistancePx: 120,
};
