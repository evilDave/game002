import type { Scene } from '@babylonjs/core/scene';
import { SurfaceMap } from '../../shared/surfaceMap';
import { TRACK_CREW_CONFIG } from '../config/crew';
import { GROUND_CONFIG } from '../config/ground';
import { MARKS_CONFIG } from '../config/marks';
import { TRACK_CONFIG } from '../config/track';
import { parseTrack } from '../level/parseTrack';
import type { TrackEntry } from '../level/tracks';
import { createGroundSampler, surfaceShares } from '../rules/ground';
import { buildTrack, type Track } from '../rules/track';
import { createFenceView } from './fenceView';
import { GatesView } from './gatesView';
import { createGroundView } from './groundView';
import { KerbView } from './kerbView';
import { MarkLayer } from './markLayer';

/**
 * One stage on screen: its ground, fence, kerbs and gates, and the layers its tyre marks are
 * drawn on. Choosing
 * another stage in the foyer takes this one away and builds the next.
 */
export interface StageView {
  entry: TrackEntry;
  track: Track;
  gatesView: GatesView;
  /** The kerbs at the corners, built again when their settings are tuned. */
  kerbs: KerbView;
  /** Every run's marks, built up over all runs. */
  allMarks: MarkLayer;
  /** The player's best run's marks, drawn apart. */
  bestMarks: MarkLayer;
  /** The record run's marks, when someone else holds the record. */
  recordMarks: MarkLayer;
  dispose(): void;
}

export function createStageView(scene: Scene, entry: TrackEntry): StageView {
  const track = buildTrack(parseTrack(entry.text), TRACK_CONFIG);
  const layerOptions = {
    widthM: track.widthM,
    heightM: track.heightM,
    pixelsPerMetre: MARKS_CONFIG.pixelsPerMetre,
    tileSizePx: MARKS_CONFIG.tileSizePx,
    tyreWidthM: MARKS_CONFIG.tyreWidthM,
  };
  // Where the tarmac and gravel are, for the track crew: recorded as the ground is painted, or,
  // should the ground's pixels not line up with the marks', worked out per tile when needed.
  const sampler = createGroundSampler(track, GROUND_CONFIG);
  const surfaces = new SurfaceMap(layerOptions, (x, y) => surfaceShares(sampler(x, y)));
  const ground = createGroundView(scene, track, surfaces);
  const fence = createFenceView(scene, track);
  const allMarks = new MarkLayer(
    scene,
    { ...layerOptions, name: 'all-marks', heightAboveGroundM: 0.02 },
    { surfaces, settings: TRACK_CREW_CONFIG },
  );
  // The kerbs show above every run's marks, and under the best and record lines.
  const kerbs = new KerbView(scene, track, 0.025);
  // The player's own best goes under the record's line, which is the brighter of the two.
  const bestMarks = new MarkLayer(scene, {
    ...layerOptions,
    name: 'best-marks',
    heightAboveGroundM: 0.03,
  });
  const recordMarks = new MarkLayer(scene, {
    ...layerOptions,
    name: 'record-marks',
    heightAboveGroundM: 0.04,
  });
  const gatesView = new GatesView(scene, track);
  return {
    entry,
    track,
    gatesView,
    kerbs,
    allMarks,
    bestMarks,
    recordMarks,
    dispose: () => {
      ground.dispose();
      fence.dispose();
      kerbs.dispose();
      gatesView.dispose();
      allMarks.dispose();
      bestMarks.dispose();
      recordMarks.dispose();
    },
  };
}
