import type { Shares } from '../../shared/surfaceMap';
import { createValueNoise } from './noise';
import type { Track } from './track';

/** What the ground sampler needs from the ground's config. */
export interface GroundSettings {
  /** Seed for the ground's patches and wandering edges. */
  seed: number;
  /** Size of the grass and gravel patches, metres. */
  patchSizeM: number;
  /** Width of the soft blend at each surface edge, metres. */
  edgeBlendM: number;
  /** How far surface edges wander, metres either way. */
  edgeWanderM: number;
}

/** The ground at one point, as it is painted. Each part is 0 to 1. */
export interface GroundSample {
  /** Grass and gravel patches: 0 light, 1 dark. */
  patch: number;
  /** How much the open ground is gravel rather than grass. */
  gravelGround: number;
  /** How much the road's loose gravel shoulder covers it. */
  shoulder: number;
  /** How much the road itself covers it. */
  road: number;
  /** How far the surface edges wander here, metres either way. */
  edgeWanderM: number;
}

/**
 * The ground of a track as it is painted: grass in patches, gravel ground, and the road with its
 * shoulders, with soft edges that wander a little. The ground's painting, and the track crew's
 * limits on tyre marks, both read it, so they agree on where each surface is.
 */
export function createGroundSampler(
  track: Track,
  settings: GroundSettings,
): (x: number, y: number) => GroundSample {
  const broad = createValueNoise(settings.seed, settings.patchSizeM);
  const fine = createValueNoise(settings.seed + 3, settings.patchSizeM * 0.45);
  // Two layers, the second turned 45°, so the noise grid does not show as squares.
  const patches = (x: number, y: number) =>
    0.65 * broad(x, y) + 0.35 * fine((x + y) * Math.SQRT1_2, (y - x) * Math.SQRT1_2);
  const wander = createValueNoise(settings.seed + 1, 1.5);
  const roadHalf = track.roadWidthM / 2;
  const shoulderEdge = roadHalf + track.shoulderWidthM;
  const blend = settings.edgeBlendM;

  return (x, y) => {
    const patch = patches(x, y);
    const edge = (wander(x, y) - 0.5) * 2 * settings.edgeWanderM;
    const gravelGround = smoothstep(0.42, 0.58, track.gravelAmount(x, y) + (patch - 0.5) * 0.25);
    const d = track.roadDistance(x, y) + edge;
    if (d >= shoulderEdge + blend) {
      return { patch, gravelGround, shoulder: 0, road: 0, edgeWanderM: edge };
    }
    return {
      patch,
      gravelGround,
      shoulder: 1 - smoothstep(shoulderEdge - blend, shoulderEdge + blend, d),
      road: 1 - smoothstep(roadHalf - blend / 2, roadHalf + blend / 2, d - edge * 0.6),
      edgeWanderM: edge,
    };
  };
}

/**
 * A point's shares of tarmac and gravel, mixed as the ground's colours are mixed: open ground is
 * grass or gravel, the shoulder is laid over it, and the road over that, tarmac or, on gravel
 * ground, packed gravel.
 */
export function surfaceShares(sample: GroundSample): Shares {
  const { gravelGround, shoulder, road } = sample;
  const gravelBelowRoad = gravelGround + (1 - gravelGround) * shoulder;
  return {
    tarmac: road * (1 - gravelGround),
    gravel: gravelBelowRoad * (1 - road) + gravelGround * road,
  };
}

export function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}
