/** How a track's text grid becomes a road. */
export const TRACK_CONFIG = {
  /** Size of one grid cell, metres. */
  cellSizeM: 10,
  /** Width of the road surface, metres. */
  roadWidthM: 7,
  /** Width of the loose gravel shoulder on each side of the road, metres. */
  shoulderWidthM: 2,
  /** Gap between the road's edge and each gate post, metres. */
  gateMarginM: 1.5,
  /** Spacing of points along the road's centre line, metres. */
  centrelineSpacingM: 1,
};

export type TrackConfig = typeof TRACK_CONFIG;
