/**
 * The track crew, who look after the road and gravel so tyre marks never hide them: each pixel's
 * marks can grow no darker than its surface's most, and once a day the crew fades them. Grass is
 * left alone.
 */
export const TRACK_CREW_CONFIG = {
  /** Most opacity the marks on tarmac can reach, 0 to 1. */
  tarmacMostAlpha: 0.2,
  /** Most opacity the marks on gravel can reach, 0 to 1. */
  gravelMostAlpha: 0.4,
  /** Share of the marks' opacity on tarmac that each visit keeps, 0 to 1. */
  tarmacKeepShare: 0.7,
  /** Share of the marks' opacity on gravel that each visit keeps, 0 to 1. */
  gravelKeepShare: 0.7,
  /** The hour of the day the crew visits, 0 to 23, in `visitTimeZone`. */
  visitHour: 4,
  /** The time zone of `visitHour` (an IANA name). */
  visitTimeZone: 'Europe/London',
  /** Most visits the browser's picture catches up on at once; after these little is left. */
  maxCatchUpVisits: 8,
};
