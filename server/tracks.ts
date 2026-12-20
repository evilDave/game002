import type { MarkTilesOptions } from '../shared/markRaster';
import { LIMITS } from '../shared/protocol';
import { SurfaceMap } from '../shared/surfaceMap';
import { GROUND_CONFIG } from '../src/config/ground';
import { MARKS_CONFIG } from '../src/config/marks';
import { TRACK_CONFIG } from '../src/config/track';
import { parseTrack } from '../src/level/parseTrack';
import { TRACKS } from '../src/level/tracks';
import { createGroundSampler, surfaceShares } from '../src/rules/ground';
import type { MarkSegment } from '../src/rules/marks';
import { buildTrack } from '../src/rules/track';

/** What the server needs to know about a track. */
export interface TrackInfo {
  key: string;
  widthM: number;
  heightM: number;
  /** The shortest time anyone could believably finish in, seconds. */
  minTimeSeconds: number;
  /** How many gates the track has. */
  gates: number;
  /** How the track's tyre-mark tiles are laid out, the same as in the game. */
  tiles: MarkTilesOptions;
  /**
   * Where the track's tarmac and gravel are, for the track crew, worked out per tile when first
   * needed. Without it the crew leaves the track alone, as if all grass.
   */
  surfaces?: SurfaceMap;
}

let known: Map<string, TrackInfo> | undefined;

/** Every track the game has, by key. Built from the game's own track list, once. */
export function knownTracks(): Map<string, TrackInfo> {
  if (known) return known;
  known = new Map();
  for (const entry of TRACKS) {
    const track = buildTrack(parseTrack(entry.text), TRACK_CONFIG);
    let roadLength = 0;
    for (let i = 1; i < track.centreline.length; i++) {
      const a = track.centreline[i - 1];
      const b = track.centreline[i];
      roadLength += Math.hypot(b.x - a.x, b.y - a.y);
    }
    const tiles: MarkTilesOptions = {
      widthM: track.widthM,
      heightM: track.heightM,
      pixelsPerMetre: MARKS_CONFIG.pixelsPerMetre,
      tileSizePx: MARKS_CONFIG.tileSizePx,
      tyreWidthM: MARKS_CONFIG.tyreWidthM,
    };
    const ground = createGroundSampler(track, GROUND_CONFIG);
    known.set(track.key, {
      key: track.key,
      widthM: track.widthM,
      heightM: track.heightM,
      minTimeSeconds: roadLength / LIMITS.maxAverageSpeedMps,
      gates: track.gates.length,
      tiles,
      surfaces: new SurfaceMap(tiles, (x, y) => surfaceShares(ground(x, y))),
    });
  }
  return known;
}

/** Whether a finished time is believable on this track. */
export function checkRunTime(timeSeconds: number, track: TrackInfo): boolean {
  return (
    Number.isFinite(timeSeconds) &&
    timeSeconds >= track.minTimeSeconds &&
    timeSeconds <= LIMITS.maxRunSeconds
  );
}

/** Whether every mark lies on the map, allowing for wheels just over the edge at the wall. */
export function checkSegmentsOnMap(segments: readonly MarkSegment[], track: TrackInfo): boolean {
  const m = LIMITS.mapMarginM;
  const onMap = (x: number, y: number) =>
    x >= -m && x <= track.widthM + m && y >= -m && y <= track.heightM + m;
  return segments.every((s) => onMap(s.x1, s.y1) && onMap(s.x2, s.y2));
}
