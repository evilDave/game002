import { describe, expect, it } from 'vitest';
import { TRACK_CONFIG } from '../src/config/track';
import { parseTrack } from '../src/level/parseTrack';
import { TRACKS } from '../src/level/tracks';
import { buildTrack } from '../src/rules/track';
import type { MarkSegment } from '../src/rules/marks';
import { checkRunTime, checkSegmentsOnMap, knownTracks } from './tracks';

const first = buildTrack(parseTrack(TRACKS[0].text), TRACK_CONFIG);
const info = knownTracks().get(first.key)!;

const piece = (x: number, y: number): MarkSegment => ({
  x1: x,
  y1: y,
  x2: x + 0.3,
  y2: y,
  alpha: 0.5,
  surface: 'tarmac',
});

describe('knownTracks', () => {
  it('knows every track the game has, by the key the game uses', () => {
    expect(knownTracks().size).toBe(TRACKS.length);
    expect(info).toBeDefined();
    expect(info.widthM).toBe(first.widthM);
    expect(info.heightM).toBe(first.heightM);
  });

  it('sets the shortest believable time from the road length at 60 m/s', () => {
    let length = 0;
    for (let i = 1; i < first.centreline.length; i++) {
      const a = first.centreline[i - 1];
      const b = first.centreline[i];
      length += Math.hypot(b.x - a.x, b.y - a.y);
    }
    expect(info.minTimeSeconds).toBeCloseTo(length / 60);
  });
});

describe('checkRunTime', () => {
  it('accepts a believable time', () => {
    expect(checkRunTime(62.96, info)).toBe(true);
  });

  it('refuses times too short, too long or not a time', () => {
    expect(checkRunTime(info.minTimeSeconds - 0.1, info)).toBe(false);
    expect(checkRunTime(3601, info)).toBe(false);
    expect(checkRunTime(Number.NaN, info)).toBe(false);
  });
});

describe('checkSegmentsOnMap', () => {
  it('accepts marks on the map, and just over its edge where a wheel meets the wall', () => {
    expect(checkSegmentsOnMap([piece(10, 10), piece(-2, info.heightM + 2)], info)).toBe(true);
  });

  it('refuses marks well off the map', () => {
    expect(checkSegmentsOnMap([piece(10, 10), piece(info.widthM + 50, 10)], info)).toBe(false);
  });
});
