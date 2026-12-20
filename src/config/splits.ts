/** How split times flash under the clock at each gate. */
export const SPLITS_CONFIG = {
  /** How long a split shows fully after its gate, seconds. */
  showSeconds: 2,
  /** How long it then takes to fade away, seconds. */
  fadeSeconds: 0.6,
  /** The time when ahead: green. Red, green, blue, each 0 to 255. */
  aheadColour: [90, 225, 110] as [number, number, number],
  /** The time when behind: red. Red, green, blue, each 0 to 255. */
  behindColour: [255, 95, 85] as [number, number, number],
};
