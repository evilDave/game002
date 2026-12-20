import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { FENCE_CONFIG } from '../config/fence';
import type { Track } from '../rules/track';

/** Height of the fence's shadows above the ground, metres, under the gate line and the car's. */
const SHADOW_HEIGHT_M = 0.06;

/**
 * The low post-and-rail fence round the stage, just outside the grid's edge, where the car stops
 * (see `src/rules/run.ts`). The rails face inwards, so the car's body meets them at the edge.
 * Built once, as three meshes each drawn many times: the rails, the posts and all their shadows.
 * Returns a way to take it away again, for another stage.
 */
export function createFenceView(scene: Scene, track: Track): { dispose(): void } {
  const f = FENCE_CONFIG;
  const [shadowEast, shadowNorth] = f.shadowOffsetPerMetreM;
  const rails: Matrix[] = [];
  const posts: Matrix[] = [];
  const shadows: Matrix[] = [];
  const noTurn = Quaternion.Identity();

  // The rails' and the posts' middle lines, as distances outside the grid's edge.
  const railOut = f.railThicknessM / 2;
  const postOut = f.railThicknessM + f.postWidthM / 2;
  const t = f.railThicknessM;
  // Each side's rails reach the corner posts.
  const across = track.widthM + 2 * postOut;
  const upDown = track.heightM + 2 * postOut;
  const sides = [
    // North, south, west and east: the middle of each side, and its size east-west and north-south.
    { x: track.widthM / 2, y: track.heightM + railOut, width: across, depth: t },
    { x: track.widthM / 2, y: -railOut, width: across, depth: t },
    { x: -railOut, y: track.heightM / 2, width: t, depth: upDown },
    { x: track.widthM + railOut, y: track.heightM / 2, width: t, depth: upDown },
  ];
  for (const side of sides) {
    for (const top of f.railHeightsM) {
      const size = new Vector3(side.width, t, side.depth);
      rails.push(Matrix.Compose(size, noTurn, new Vector3(side.x, top - t / 2, side.y)));
      shadows.push(
        Matrix.Compose(
          new Vector3(side.width, 1, side.depth),
          noTurn,
          new Vector3(side.x + top * shadowEast, SHADOW_HEIGHT_M, side.y + top * shadowNorth),
        ),
      );
    }
  }

  // Posts every postSpacingM along each side, from corner to corner.
  const west = -postOut;
  const east = track.widthM + postOut;
  const south = -postOut;
  const north = track.heightM + postOut;
  const spots: { x: number; y: number }[] = [];
  const along = (length: number, place: (d: number) => { x: number; y: number }) => {
    const gaps = Math.max(1, Math.round(length / f.postSpacingM));
    for (let i = 0; i < gaps; i++) spots.push(place((i * length) / gaps));
  };
  along(east - west, (d) => ({ x: west + d, y: north }));
  along(north - south, (d) => ({ x: east, y: north - d }));
  along(east - west, (d) => ({ x: east - d, y: south }));
  along(north - south, (d) => ({ x: west, y: south + d }));

  // Each post's shadow is a streak from its foot, as long as its height casts.
  const reach = Math.hypot(shadowEast, shadowNorth) * f.postHeightM;
  const streak = new Vector3(f.postWidthM, 1, reach + f.postWidthM);
  const streakTurn = Quaternion.RotationAxis(Vector3.Up(), Math.atan2(shadowEast, shadowNorth));
  const postSize = new Vector3(f.postWidthM, f.postHeightM, f.postWidthM);
  for (const s of spots) {
    posts.push(Matrix.Compose(postSize, noTurn, new Vector3(s.x, f.postHeightM / 2, s.y)));
    shadows.push(
      Matrix.Compose(
        streak,
        streakTurn,
        new Vector3(
          s.x + (shadowEast * f.postHeightM) / 2,
          SHADOW_HEIGHT_M,
          s.y + (shadowNorth * f.postHeightM) / 2,
        ),
      ),
    );
  }

  const wood = (name: string, colour: readonly [number, number, number]) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromInts(...colour);
    m.specularColor = Color3.Black();
    return m;
  };
  const meshes = [
    drawMany(CreateBox('fence-rail', { size: 1 }, scene), wood('fence-rail', f.railColour), rails),
    drawMany(CreateBox('fence-post', { size: 1 }, scene), wood('fence-post', f.postColour), posts),
  ];
  const shadowMaterial = new StandardMaterial('fence-shadow', scene);
  shadowMaterial.diffuseColor = Color3.Black();
  shadowMaterial.disableLighting = true;
  shadowMaterial.alpha = f.shadowAlpha;
  meshes.push(
    drawMany(CreateGround('fence-shadow', { width: 1, height: 1 }, scene), shadowMaterial, shadows),
  );
  return {
    dispose: () => {
      for (const mesh of meshes) mesh.dispose(false, true);
    },
  };
}

/** Draws a one-metre mesh once for each placing, all in one go. */
function drawMany(mesh: Mesh, material: StandardMaterial, placings: Matrix[]): Mesh {
  mesh.material = material;
  mesh.isPickable = false;
  const buffer = new Float32Array(placings.length * 16);
  placings.forEach((m, i) => m.copyToArray(buffer, i * 16));
  mesh.thinInstanceSetBuffer('matrix', buffer, 16);
  return mesh;
}
