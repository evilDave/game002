import type { TrackEntry } from './tracks';

/**
 * Choosing a stage in the foyer. The chooser takes any list of stages, so stages made in other
 * ways (generated from a seed, say) can join the hand-made ones.
 */

/** The stages offered to players, in order: every one but those only for testing. */
export function playerStages(tracks: readonly TrackEntry[]): TrackEntry[] {
  return tracks.filter((entry) => !entry.devOnly);
}

/** The stage chosen last time, by id, or the first when there is none or it has gone. */
export function chosenStage(stages: readonly TrackEntry[], savedId: string | null): TrackEntry {
  return stages.find((entry) => entry.id === savedId) ?? stages[0];
}

/** The next stage (`step` 1) or the previous one (-1), going round from the last to the first. */
export function stepStage(
  stages: readonly TrackEntry[],
  currentId: string,
  step: 1 | -1,
): TrackEntry {
  const current = Math.max(
    0,
    stages.findIndex((entry) => entry.id === currentId),
  );
  return stages[(current + step + stages.length) % stages.length];
}
