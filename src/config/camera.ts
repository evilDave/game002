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
