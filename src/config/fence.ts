/**
 * The post-and-rail fence round the stage, on the grid's outside edge. It only stops the car (see
 * `src/rules/run.ts`); this is how it looks. Colours are red, green, blue, each 0 to 255.
 */
export const FENCE_CONFIG = {
  /** Distance between posts, metres. */
  postSpacingM: 3,
  /** Width of a square post, metres. */
  postWidthM: 0.2,
  postHeightM: 1.1,
  /** Heights of the tops of the rails, metres. */
  railHeightsM: [0.55, 1.0],
  /** Width and depth of a rail, metres. */
  railThicknessM: 0.09,
  /** Weathered grey-brown wood. */
  postColour: [112, 100, 84] as [number, number, number],
  /** The rails, a little paler than the posts. */
  railColour: [128, 116, 98] as [number, number, number],
  /** How far each metre of height casts a shadow on the ground, metres east and north. */
  shadowOffsetPerMetreM: [0.3, -0.38] as [number, number],
  /** Darkness of the fence's shadow, 0 to 1. */
  shadowAlpha: 0.3,
};
