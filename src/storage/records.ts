import type { RecentRun } from '../../shared/protocol';
import type { MarkSegment } from '../rules/marks';

/** The best run on a track: its time, the marks it laid and its splits. */
export interface BestRun {
  timeSeconds: number;
  segments: MarkSegment[];
  /** The time at each gate, the finish last; null for a best kept before splits were. */
  splits: number[] | null;
}

/**
 * Where a track's records are kept: the best run, the latest runs, and the tiles of the picture of every tyre
 * mark ever laid. Kept behind this interface so a server can take over later (for sharing records
 * between players).
 */
export interface RecordStore {
  loadBest(trackKey: string): Promise<BestRun | null>;
  saveBest(trackKey: string, best: BestRun): Promise<void>;
  /** The saved mark tiles, by tile index. */
  loadMarkTiles(trackKey: string): Promise<Map<number, Blob>>;
  saveMarkTile(trackKey: string, index: number, image: Blob): Promise<void>;
  /** The player's latest runs on the track, newest first. */
  loadRecentRuns(trackKey: string): Promise<RecentRun[]>;
  saveRecentRuns(trackKey: string, runs: RecentRun[]): Promise<void>;
  /** Forget everything kept for the track. */
  clear(trackKey: string): Promise<void>;
}
