/** The overhead camera that follows the car and turns with it. */
export const CAMERA_CONFIG = {
  /** Ground shown across the screen's shorter side when the car is still, metres. */
  viewShortSideM: 48,
  /** Extra ground shown per metre per second of speed, metres per (metre per second). */
  zoomOutPerMps: 0.35,
  /** Most ground shown across the shorter side, metres. */
  maxViewShortSideM: 70,
  /** How far ahead of the car the view is centred, as a share of the view's half-height. */
  lookAheadShare: 0.35,
  /** Time for the view's turn to catch up most of the way with the car's heading, seconds. */
  turnSmoothingSeconds: 0.18,
  /** Time for the zoom to catch up most of the way with the speed, seconds. */
  zoomSmoothingSeconds: 0.6,
  /** Camera height above the ground, metres. */
  heightM: 100,
};

/**
 * The foyer's camera: it opens on the race's view of the start line, the closest it goes, and the
 * player pans and zooms out from there over the stage.
 */
export const FOYER_CAMERA_CONFIG = {
  /** Ground beyond the stage's edges that may still be shown, metres. */
  stageMarginM: 10,
  /** How fast the arrow keys pan, as a share of the ground across the shorter side per second. */
  keyPanSharePerS: 0.8,
  /** How fast + and − zoom: the ground shown grows or shrinks by this factor each second. */
  keyZoomFactorPerS: 2.5,
  /** How much one pixel of mouse-wheel scrolling zooms, as a share of the ground shown. */
  wheelZoomPerPx: 0.002,
};
