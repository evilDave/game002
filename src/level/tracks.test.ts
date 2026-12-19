import { describe, expect, it } from 'vitest';
import { TRACK_CONFIG } from '../config/track';
import { roadTurn } from '../rules/gates';
import type { Vec2 } from '../rules/geometry';
import { buildTrack, type Gate } from '../rules/track';
import { parseTrack } from './parseTrack';
import { TRACKS } from './tracks';

describe('track keys', () => {
  it('keeps the keys records were kept under before gates were placed by rule', () => {
    const key = (id: string) =>
      buildTrack(parseTrack(TRACKS.find((t) => t.id === id)!.text), TRACK_CONFIG).key;
    expect(key('first')).toBe('1ffq8gj');
    expect(key('test-straight')).toBe('hmqua8');
  });
});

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

  it('keeps its gates to their promises: no more than the turn limit of road between two', () => {
    const limit = (TRACK_CONFIG.gatePlacement.maxTurnDeg * Math.PI) / 180;
    const points = track.centreline;
    const along = alongRoad(points);
    const at = (gate: Gate) => nearestIndex(points, midpoint(gate));
    let from = 0;
    for (const gate of track.gates) {
      const to = at(gate);
      expect(roadTurn(points, from, to)).toBeLessThanOrEqual(limit + 0.01);
      // So driving straight across is never much shorter than the road.
      const across = Math.hypot(points[to].x - points[from].x, points[to].y - points[from].y);
      expect(across).toBeGreaterThanOrEqual(0.7 * (along[to] - along[from]));
      from = to;
    }
  });
});

function midpoint(gate: Gate): Vec2 {
  return { x: (gate.a.x + gate.b.x) / 2, y: (gate.a.y + gate.b.y) / 2 };
}

function nearestIndex(points: readonly Vec2[], p: Vec2): number {
  let best = 0;
  points.forEach((q, i) => {
    if (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(points[best].x - p.x, points[best].y - p.y))
      best = i;
  });
  return best;
}

function alongRoad(points: readonly Vec2[]): number[] {
  const along = [0];
  for (let i = 1; i < points.length; i++) {
    along.push(
      along[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y),
    );
  }
  return along;
}
