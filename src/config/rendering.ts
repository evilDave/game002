/** How the scene is drawn. */
export const RENDERING_CONFIG = {
  /** Colour behind everything, as red, green, blue and alpha, each 0 to 1. */
  clearColor: [0.13, 0.2, 0.11, 1] as [number, number, number, number],
  /** Share of the device's pixels the game draws at, 0 to 1: 1 is every pixel, ½ half as many each way. */
  resolutionShare: 1,
  /** Brightness of the sky light, 0 upwards. */
  skyLightIntensity: 0.75,
  /** Brightness of the sun, 0 upwards. */
  sunIntensity: 0.6,
  /** Ground offset of the car's shadow, metres east and north. */
  shadowOffsetM: [0.35, -0.45] as [number, number],
  /** Darkness of the car's shadow, 0 to 1. */
  shadowAlpha: 0.35,
  /** Car body colour, red, green, blue, each 0 to 1. */
  carColour: [0.1, 0.35, 0.85] as [number, number, number],
  /** Car stripe and roof colour, red, green, blue, each 0 to 1. */
  carStripeColour: [0.95, 0.95, 0.95] as [number, number, number],
};
