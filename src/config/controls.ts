/** Keyboard and touch controls. */
export const CONTROLS_CONFIG = {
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
    /** In the foyer, the previous and next stage: the keys marked < and >. */
    previousStage: ['Comma'],
    nextStage: ['Period'],
    mute: ['KeyM'],
  },
};
