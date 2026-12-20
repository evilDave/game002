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
  /**
   * Red and white kerbs along both edges of the road at its corners, drawn above the tyre marks
   * so they always show (the track crew repaints them). Muted, not full contrast; they fade out
   * where the road turns to gravel.
   */
  kerb: {
    redColour: [176, 72, 64] as [number, number, number],
    whiteColour: [214, 210, 200] as [number, number, number],
    /** 0 to 1. */
    opacity: 0.6,
    /** Width of each kerb, in from the road's painted edge, metres. */
    widthM: 0.6,
    /** Length of each red or white stripe, metres (drawn to the nearest metre). */
    stripeLengthM: 1,
    /** A bend gets kerbs where its radius is this or tighter, metres. */
    maxRadiusM: 40,
    /** How far the kerbs run on past each end of the tight part, metres. */
    extendM: 3,
  },
  /**
   * Size of the square of grass, metres, that repeats beyond the stage to fill any window. Its
   * pixels are painted once at the ground's resolution (a 1024-pixel square at 10 pixels a metre),
   * and the stage's own grass follows the same pattern, so the two meet without a seam.
   */
  grassTileM: 102.4,
  /** How far the generated grass reaches from the stage's centre each way, metres. */
  grassReachM: 3000,
};
