import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { GROUND_CONFIG } from '../config/ground';
import { createGroundSampler } from '../rules/ground';
import { alongRoad, kerbedPoints, stripeAt } from '../rules/kerbs';
import type { Track } from '../rules/track';

/**
 * The red and white kerbs along both edges of the road at its corners: strips following the
 * painted road edge, as it wanders, and fading out where the road turns to gravel. They are a
 * mesh rather than paint on a layer over the whole map, so they cost almost nothing to draw.
 * `heightAboveGroundM` puts them above the shared tyre marks and under the best and record lines.
 */
export class KerbView {
  private mesh: Mesh | null = null;
  private readonly material: StandardMaterial;
  private readonly sample: ReturnType<typeof createGroundSampler>;

  constructor(
    private readonly scene: Scene,
    private readonly track: Track,
    private readonly heightAboveGroundM: number,
  ) {
    this.sample = createGroundSampler(track, GROUND_CONFIG);
    this.material = new StandardMaterial('kerbs', scene);
    // Unlit: each vertex's colour and opacity, as they are.
    this.material.disableLighting = true;
    this.material.diffuseColor = Color3.Black();
    this.material.specularColor = Color3.Black();
    this.material.emissiveColor = Color3.White();
    this.material.backFaceCulling = false;
    this.build();
  }

  /** Takes the kerbs away, for another stage. */
  dispose(): void {
    this.mesh?.dispose();
    this.mesh = null;
    this.material.dispose();
  }

  /** Builds the kerbs again, after their settings are tuned. */
  build(): void {
    const kerb = GROUND_CONFIG.kerb;
    this.mesh?.dispose();
    this.mesh = null;

    const { centreline, roadWidthM } = this.track;
    const kerbed = kerbedPoints(centreline, kerb);
    const along = alongRoad(centreline);
    const roadHalf = roadWidthM / 2;
    const colours = {
      red: Color3.FromInts(...kerb.redColour),
      white: Color3.FromInts(...kerb.whiteColour),
    };
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    // Where each side's kerb lies at a point: its inner and outer edge, and its opacity.
    const across = (i: number, side: number) => {
      const before = centreline[Math.max(0, i - 1)];
      const after = centreline[Math.min(centreline.length - 1, i + 1)];
      const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      const nx = (-(after.y - before.y) / length) * side;
      const ny = ((after.x - before.x) / length) * side;
      const c = centreline[i];
      // The painted edge lies where the distance to the middle is roadHalf − 0.4 × its wander
      // (see createGroundSampler); the kerb runs in from it.
      const atEdge = this.sample(c.x + nx * roadHalf, c.y + ny * roadHalf);
      const outer = roadHalf - 0.4 * atEdge.edgeWanderM;
      const inner = outer - kerb.widthM;
      const onKerb = this.sample(
        c.x + nx * (outer - kerb.widthM / 2),
        c.y + ny * (outer - kerb.widthM / 2),
      );
      return { c, nx, ny, inner, outer, alpha: kerb.opacity * (1 - onKerb.gravelGround) };
    };

    for (const side of [-1, 1]) {
      for (let i = 0; i + 1 < centreline.length; i++) {
        if (!kerbed[i] || !kerbed[i + 1]) continue;
        // Each stripe has its own vertices, so its colour ends sharply.
        const colour = colours[stripeAt((along[i] + along[i + 1]) / 2, kerb.stripeLengthM)];
        const first = positions.length / 3;
        for (const end of [across(i, side), across(i + 1, side)]) {
          for (const offset of [end.inner, end.outer]) {
            positions.push(
              end.c.x + end.nx * offset,
              this.heightAboveGroundM,
              end.c.y + end.ny * offset,
            );
            colors.push(colour.r, colour.g, colour.b, end.alpha);
          }
        }
        indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
      }
    }
    if (indices.length === 0) return;

    const data = new VertexData();
    data.positions = positions;
    data.colors = colors;
    data.indices = indices;
    const mesh = new Mesh('kerbs', this.scene);
    data.applyToMesh(mesh);
    mesh.hasVertexAlpha = true;
    mesh.material = this.material;
    mesh.isPickable = false;
    this.mesh = mesh;
  }
}
