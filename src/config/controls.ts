/** Keyboard and mouse controls. */
export const CONTROLS_CONFIG = {
  /** Steering per pixel of sideways mouse movement, share of full lock per pixel. */
  mouseSteerPerPx: 1 / 350,
  /** How fast the arrow keys turn the steering, share of full lock per second. */
  keySteerRatePerS: 3,
  /** How fast the steering from the arrow keys returns to straight once released, share of full lock per second. */
  keyReturnRatePerS: 5,
  /** How far a thumb drags sideways for full steering lock on a touch screen, pixels. */
  touchSteerRangePx: 70,
  /** Keys for each action, as KeyboardEvent.code values. */
  keys: {
    accelerate: ['KeyX'],
    brake: ['KeyZ'],
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    handbrake: ['Space'],
    restart: ['KeyR'],
    /** In a race, back to the foyer. */
    foyer: ['Escape'],
    /** In the foyer, start a race; after the finish, back to the foyer. */
    done: ['Enter', 'Space'],
    /** In the foyer, the arrow keys pan (with left and right above), and these zoom. */
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    zoomIn: ['Equal', 'NumpadAdd'],
    zoomOut: ['Minus', 'NumpadSubtract'],
    mute: ['KeyM'],
  },
};
