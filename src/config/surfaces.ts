/** The ground types a car can drive on. */
export type Surface = 'tarmac' | 'gravel' | 'grass';

export interface SurfaceSettings {
  /** Tyre grip: friction coefficient, unitless (1 is good dry tarmac). */
  grip: number;
  /** Rolling resistance: share of the car's weight pulling back while rolling, unitless. */
  rollingResistance: number;
  /** Extra drag that grows with speed, as in long grass or deep gravel, newtons per (metre per second). */
  dragNPerMps: number;
  /** Drag on a tyre pushed sideways, ploughing through long grass or deep gravel, newtons per (metre per second) of sideways speed. */
  sidewaysDragNPerMps: number;
  /** Opacity of a tyre mark laid while simply rolling, 0 to 1. */
  markBaseAlpha: number;
  /** Extra mark opacity per metre per second of sliding, per (metre per second). */
  markAlphaPerSlipMps: number;
  /** Most opacity one pass of a tyre can lay, 0 to 1. */
  markMaxAlpha: number;
  /** Colour of the marks left on this surface, CSS colour as red, green, blue, each 0 to 255. */
  markColour: [number, number, number];
}

/** How each ground type behaves and how it takes tyre marks. */
export const SURFACE_CONFIG: Record<Surface, SurfaceSettings> = {
  tarmac: {
    grip: 1.05,
    rollingResistance: 0.015,
    dragNPerMps: 0,
    sidewaysDragNPerMps: 0,
    markBaseAlpha: 0.04,
    markAlphaPerSlipMps: 0.09,
    markMaxAlpha: 0.55,
    markColour: [18, 18, 20],
  },
  gravel: {
    grip: 0.7,
    rollingResistance: 0.06,
    dragNPerMps: 60,
    sidewaysDragNPerMps: 240,
    markBaseAlpha: 0.1,
    markAlphaPerSlipMps: 0.06,
    markMaxAlpha: 0.45,
    markColour: [70, 55, 40],
  },
  grass: {
    grip: 0.5,
    rollingResistance: 0.07,
    dragNPerMps: 320,
    sidewaysDragNPerMps: 450,
    markBaseAlpha: 0.1,
    markAlphaPerSlipMps: 0.07,
    markMaxAlpha: 0.5,
    markColour: [55, 45, 25],
  },
};
