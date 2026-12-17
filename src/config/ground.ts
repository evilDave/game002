/** How the ground is painted. Colours are red, green, blue, each 0 to 255. */
export const GROUND_CONFIG = {
  /** Resolution of the painted ground, pixels per metre. */
  pixelsPerMetre: 10,
  /** Seed for the ground's speckle and patches. */
  seed: 2002,
  grassColour: [78, 112, 52] as [number, number, number],
  /** Darker grass, mixed in by patches. */
  grassDarkColour: [58, 92, 42] as [number, number, number],
  /** Loose gravel: shoulders and open gravel ground. */
  looseGravelColour: [150, 132, 104] as [number, number, number],
  /** Packed gravel: the road surface where the road crosses gravel ground. */
  packedGravelColour: [168, 150, 118] as [number, number, number],
  tarmacColour: [68, 70, 74] as [number, number, number],
  /** Size of the grass and gravel patches, metres. */
  patchSizeM: 3,
  /** How strongly patches vary the colour, 0 to 1. */
  patchStrength: 0.6,
  /** How strongly each pixel's speckle varies the colour, in colour steps either way. */
  grainSteps: 10,
  /** Width of the soft blend at each surface edge, metres. */
  edgeBlendM: 0.4,
  /** How far surface edges wander, metres either way. */
  edgeWanderM: 0.35,
  /** Width of the start and finish lines, metres. */
  lineWidthM: 1.2,
  /** Colour around the map's edge, beyond the ground. */
  outsideColour: [34, 52, 28] as [number, number, number],
};
