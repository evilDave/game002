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
  /** Where the game places gates along the road (`placeGates` in src/rules/gates.ts). */
  gatePlacement: {
    /** The road is a corner where it bends tighter than this radius, metres. */
    cornerRadiusM: 100,
    /**
     * A straight shorter than this gets no gate of its own: the corners either side count as one
     * set, metres.
     */
    minStraightM: 10,
    /**
     * Most the road may turn, left and right added together, between two gates in a row (the
     * start line counting as the first), degrees. 90° keeps driving straight from one gate to the
     * next at least 70% as long as the road between them.
     */
    maxTurnDeg: 90,
    /** Least road between two gates in a row, or the start line and the first gate, metres. */
    minGapM: 25,
    /** How far either side of a point the road's bend there is measured over, metres. */
    bendSpanM: 5,
  },
};

export type TrackConfig = typeof TRACK_CONFIG;
export type GatePlacementConfig = TrackConfig['gatePlacement'];
