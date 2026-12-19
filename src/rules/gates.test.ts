import { describe, expect, it } from 'vitest';
import type { GatePlacementConfig } from '../config/track';
import type { Vec2 } from './geometry';
import { bendRadius, placeGates, roadTurn } from './gates';

const config: GatePlacementConfig = {
  cornerRadiusM: 100,
  minStraightM: 10,
  maxTurnDeg: 90,
  minGapM: 25,
  bendSpanM: 5,
};

type Piece = { straight: number } | { radius: number; degrees: number };

/** A centre line a metre apart, starting east from the origin: straights and bends (left +). */
function road(...pieces: Piece[]): Vec2[] {
  const points: Vec2[] = [{ x: 0, y: 0 }];
  let heading = 0;
  for (const piece of pieces) {
    const length =
      'straight' in piece
        ? piece.straight
        : (piece.radius * Math.abs(piece.degrees) * Math.PI) / 180;
    const turnPerMetre = 'straight' in piece ? 0 : Math.sign(piece.degrees) / piece.radius;
    for (let m = 0; m < Math.round(length); m++) {
      const last = points[points.length - 1];
      const mid = heading + turnPerMetre / 2;
      points.push({ x: last.x + Math.cos(mid), y: last.y + Math.sin(mid) });
      heading += turnPerMetre;
    }
  }
  return points;
}

const finishOf = (line: Vec2[]) => [line.length - 1];

describe('bendRadius', () => {
  it('measures the radius of a bend, and Infinity on a straight', () => {
    const line = road({ straight: 40 }, { radius: 30, degrees: 120 }, { straight: 40 });
    expect(bendRadius(line, 20, 5)).toBe(Infinity);
    expect(bendRadius(line, 70, 5)).toBeCloseTo(30, 0);
  });
});

describe('roadTurn', () => {
  it('adds up how far the road turns, left and right alike', () => {
    const line = road({ radius: 30, degrees: 90 }, { radius: 30, degrees: -90 });
    const degrees = (roadTurn(line, 0, line.length - 1) * 180) / Math.PI;
    // A little short of 180°: the turn within each end's first and last metre is left out.
    expect(Math.abs(degrees - 180)).toBeLessThan(5);
  });
});

describe('placeGates', () => {
  it('puts only the finish on a straight road', () => {
    const line = road({ straight: 200 });
    expect(placeGates(line, finishOf(line), config)).toEqual(finishOf(line));
  });

  it('puts a gate in the middle of the straight between two corners', () => {
    const line = road(
      { straight: 50 },
      { radius: 30, degrees: 60 },
      { straight: 80 },
      { radius: 30, degrees: -60 },
      { straight: 50 },
    );
    const gates = placeGates(line, finishOf(line), config);
    expect(gates).toHaveLength(2);
    const middleOfStraight = 50 + 31 + 40;
    expect(Math.abs(gates[0] - middleOfStraight)).toBeLessThanOrEqual(3);
  });

  it('counts corners either side of a short straight as one set', () => {
    const line = road(
      { straight: 50 },
      { radius: 30, degrees: 40 },
      { straight: 6 },
      { radius: 30, degrees: -40 },
      { straight: 50 },
    );
    expect(placeGates(line, finishOf(line), config)).toEqual(finishOf(line));
  });

  it('adds gates in a long bend, so the road never turns more than the limit between gates', () => {
    const line = road({ straight: 40 }, { radius: 40, degrees: 270 }, { straight: 40 });
    const gates = [0, ...placeGates(line, finishOf(line), config)];
    expect(gates.length).toBeGreaterThan(3);
    for (let i = 1; i < gates.length; i++) {
      expect((roadTurn(line, gates[i - 1], gates[i]) * 180) / Math.PI).toBeLessThanOrEqual(90.5);
      expect(gates[i] - gates[i - 1]).toBeGreaterThanOrEqual(config.minGapM - 1);
    }
  });

  it('puts an added gate where the bend is gentlest', () => {
    // A long left-hand bend, tight but for a gentler stretch part way round.
    const line = road(
      { straight: 30 },
      { radius: 30, degrees: 60 },
      { radius: 60, degrees: 20 },
      { radius: 30, degrees: 60 },
      { straight: 30 },
    );
    const gates = placeGates(line, finishOf(line), config);
    expect(gates).toHaveLength(2);
    expect(bendRadius(line, gates[0], config.bendSpanM)).toBeGreaterThan(50);
  });

  it('keeps a gate a designer insists on, with no other gate close to it', () => {
    const line = road(
      { straight: 50 },
      { radius: 30, degrees: 60 },
      { straight: 80 },
      { radius: 30, degrees: -60 },
      { straight: 50 },
    );
    const insisted = 50 + 31 + 30;
    expect(placeGates(line, [insisted, line.length - 1], config)).toEqual([
      insisted,
      line.length - 1,
    ]);
  });
});
