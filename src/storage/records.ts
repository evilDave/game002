import type { MarkSegment } from '../rules/marks';

/** The best run on a track: its time and the marks it laid. */
export interface BestRun {
  timeSeconds: number;
  segments: MarkSegment[];
}

/**
 * Where a track's records are kept: the best run, and the tiles of the picture of every tyre
 * mark ever laid. Kept behind this interface so a server can take over later (for sharing records
 * between players).
 */
export interface RecordStore {
  loadBest(trackKey: string): Promise<BestRun | null>;
  saveBest(trackKey: string, best: BestRun): Promise<void>;
  /** The saved mark tiles, by tile index. */
  loadMarkTiles(trackKey: string): Promise<Map<number, Blob>>;
  saveMarkTile(trackKey: string, index: number, image: Blob): Promise<void>;
  /** Forget everything kept for the track. */
  clear(trackKey: string): Promise<void>;
}
