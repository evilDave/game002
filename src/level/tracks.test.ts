import { describe, expect, it } from 'vitest';
import { TRACK_CONFIG } from '../config/track';
import { buildTrack } from '../rules/track';
import { parseTrack } from './parseTrack';
import { TRACKS } from './tracks';

describe.each(TRACKS)('track $id', ({ text, devOnly }) => {
  const track = buildTrack(parseTrack(text), TRACK_CONFIG);

  it('keeps the whole road and its gates inside the map', () => {
    const margin = track.roadWidthM / 2 + track.shoulderWidthM;
    for (const p of track.centreline) {
      expect(p.x).toBeGreaterThan(margin);
      expect(p.y).toBeGreaterThan(margin);
      expect(p.x).toBeLessThan(track.widthM - margin);
      expect(p.y).toBeLessThan(track.heightM - margin);
    }
  });

  it('never brings two separate stretches of road so close that they merge', () => {
    const minimumGap = track.roadWidthM + 2 * track.shoulderWidthM;
    const points = track.centreline;
    // Points far apart along the road must also be far apart on the ground.
    const along = Math.ceil((minimumGap * 3) / TRACK_CONFIG.centrelineSpacingM);
    for (let i = 0; i < points.length; i += 2) {
      for (let j = i + along; j < points.length; j += 2) {
        const d = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
        expect(d).toBeGreaterThan(minimumGap);
      }
    }
  });

  it('has a start on tarmac and, for players, at least one gate before the finish', () => {
    expect(track.surfaceAt(track.start.x, track.start.y)).toBe('tarmac');
    expect(track.gates.length).toBeGreaterThan(devOnly ? 0 : 1);
  });
});
