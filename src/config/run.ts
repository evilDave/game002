/** The shape of a timed run. */
export const RUN_CONFIG = {
  /** Length of the countdown before the start, seconds (one beep per second). */
  countdownSeconds: 3,
  /** Physics steps per second (fixed, whatever the frame rate). */
  physicsStepsPerSecond: 120,
  /** Most physics time simulated in one frame, so a stalled tab does not lurch, seconds. */
  maxFrameSeconds: 0.1,
};
