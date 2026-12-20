/**
 * Split times: the time, seconds from "go", at which a run passed each gate, the finish being the
 * last. A best keeps its splits, so a later run can be told at each gate how far ahead of or
 * behind it is.
 */

/** A run's time at each gate passed, in order. */
export type Splits = readonly number[];

/** The splits with a gate's time added, if it is the next gate; otherwise as they were. */
export function addSplit(splits: Splits, gate: number, time: number): number[] {
  return gate === splits.length ? [...splits, time] : [...splits];
}

/** Which run a split is compared with: the player's own best, or the record. */
export type SplitReference = 'best' | 'record';

export interface SplitComparison {
  against: SplitReference;
  /** Seconds behind (positive) or ahead (negative). */
  delta: number;
}

export interface SplitReferences {
  /** The player's own best's splits, if it has any. */
  best: Splits | null;
  /** The record's splits, when someone else holds the record and it has any. */
  record: Splits | null;
  /** Whether the player's own best is the record. */
  holdsRecord: boolean;
}

/**
 * How a gate's time compares with the player's best and the record. When the player holds the
 * record, their best is the record, and there is the one comparison. A reference with no time
 * kept for the gate gives none.
 */
export function compareSplit(
  gate: number,
  time: number,
  references: SplitReferences,
): SplitComparison[] {
  const { best, record, holdsRecord } = references;
  const wanted: [SplitReference, Splits | null][] = holdsRecord
    ? [['record', best]]
    : [
        ['best', best],
        ['record', record],
      ];
  const shown: SplitComparison[] = [];
  for (const [against, splits] of wanted) {
    const then = splits?.[gate];
    if (then !== undefined) shown.push({ against, delta: time - then });
  }
  return shown;
}

/**
 * A kept run's splits, if they still fit the stage: one time per gate. A stage keeps its records
 * when its gates move (decision 31), so splits kept before then are not compared with other gates.
 */
export function splitsForGates(splits: Splits | null, gates: number): Splits | null {
  return splits?.length === gates ? splits : null;
}

export interface SplitTiming {
  /** How long a split shows fully, seconds. */
  showSeconds: number;
  /** How long it then takes to fade away, seconds. */
  fadeSeconds: number;
}

/** A split's opacity, 0 to 1, this long after its gate was passed. */
export function splitOpacity(ageSeconds: number, timing: SplitTiming): number {
  const fading = ageSeconds - timing.showSeconds;
  if (fading <= 0) return 1;
  if (fading >= timing.fadeSeconds) return 0;
  return 1 - fading / timing.fadeSeconds;
}

/**
 * Whether splits sent with a best could have been driven: one time per gate, each after the one
 * before, the last being the finish time.
 */
export function checkSplits(splits: unknown, gates: number, finishTime: number): boolean {
  if (!Array.isArray(splits) || splits.length !== gates) return false;
  let previous = 0;
  for (const time of splits) {
    if (typeof time !== 'number' || !Number.isFinite(time) || time <= previous) return false;
    previous = time;
  }
  return Math.abs(previous - finishTime) < 1e-6;
}
