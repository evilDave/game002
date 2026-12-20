import { TRACKS, type TrackEntry } from '../level/tracks';
import type { DevGate } from './devAccess';
import { loadDevSettings } from './devSettings';

/**
 * A track only for testing (such as the test bend) that the dev menu chose to play in place
 * of the stage chosen in the foyer, if the dev menu may open here; otherwise null. Behind the
 * admin password that means asking the server first, which happens only when this browser has
 * chosen such a track.
 */
export async function devTrack(gate: DevGate): Promise<TrackEntry | null> {
  const chosen = TRACKS.find((entry) => entry.devOnly && entry.id === loadDevSettings().trackId);
  if (!chosen) return null;
  return (await gate.check()) ? chosen : null;
}
