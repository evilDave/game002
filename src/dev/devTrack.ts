import { TRACKS, type TrackEntry } from '../level/tracks';
import type { DevGate } from './devAccess';
import { loadDevSettings } from './devSettings';

/**
 * The track to play: the first, unless the dev menu chose another (such as the test straight) and
 * the dev menu may open here. Behind the admin password that means asking the server first, which
 * happens only when this browser has chosen another track.
 */
export async function devTrack(gate: DevGate): Promise<TrackEntry> {
  const first = TRACKS[0];
  const chosen = TRACKS.find((entry) => entry.id === loadDevSettings().trackId);
  if (!chosen || chosen === first) return first;
  return (await gate.check()) ? chosen : first;
}
