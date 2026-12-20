import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { BOLLARDS_CONFIG } from '../config/bollards';
import type { Bollard } from '../rules/bollards';
import { yawFor } from './carView';

/** Height of the bollards' shadows above the ground, metres, under the gate line and the car's. */
const SHADOW_HEIGHT_M = 0.06;
/** Sides round each bollard's cylinders. */
const TESSELLATION = 20;

/**
 * The yellow plastic bollards at the gate posts, drawn where the run's rules put them: standing,
 * flying, or lying where they landed. All of them are one mesh drawn many times, with one more
 * for their shadows; only the bollards that moved since the last frame are placed again.
 */
export class BollardsView {
  private readonly bollards: Mesh;
  private readonly shadows: Mesh;
  private readonly placings: Float32Array;
  private readonly shadowPlacings: Float32Array;
  private drawn: readonly Bollard[] = [];

  constructor(scene: Scene, count: number) {
    const c = BOLLARDS_CONFIG;
    this.bollards = bollardMesh(scene);
    const material = new StandardMaterial('bollard', scene);
    material.diffuseColor = Color3.White();
    material.specularColor = new Color3(0.25, 0.25, 0.25);
    this.bollards.material = material;

    this.shadows = CreateDisc('bollard-shadow', { radius: 0.5, tessellation: TESSELLATION }, scene);
    // Lie the disc flat, facing up, before it is placed.
    this.shadows.rotation.x = Math.PI / 2;
    this.shadows.bakeCurrentTransformIntoVertices();
    const shadowMaterial = new StandardMaterial('bollard-shadow', scene);
    shadowMaterial.diffuseColor = Color3.Black();
    shadowMaterial.disableLighting = true;
    shadowMaterial.alpha = c.shadowAlpha;
    this.shadows.material = shadowMaterial;

    this.placings = new Float32Array(count * 16);
    this.shadowPlacings = new Float32Array(count * 16);
    for (const mesh of [this.bollards, this.shadows]) {
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true;
    }
    this.bollards.thinInstanceSetBuffer('matrix', this.placings, 16, false);
    this.shadows.thinInstanceSetBuffer('matrix', this.shadowPlacings, 16, false);
  }

  /** Takes the bollards and their shadows away, for another stage. */
  dispose(): void {
    this.bollards.dispose(false, true);
    this.shadows.dispose(false, true);
  }

  /** Places the bollards that have moved since the last call. */
  show(bollards: readonly Bollard[]): void {
    let changed = false;
    bollards.forEach((b, i) => {
      if (b === this.drawn[i]) return;
      placeBollard(b, i, this.placings, this.shadowPlacings);
      changed = true;
    });
    this.drawn = bollards;
    if (!changed) return;
    this.bollards.thinInstanceBufferUpdated('matrix');
    this.shadows.thinInstanceBufferUpdated('matrix');
  }
}

const turn = new Quaternion();
const shadowTurn = new Quaternion();
const at = new Vector3();
const size = new Vector3();
const placing = new Matrix();

/** Writes one bollard's placing, and its shadow's, into the instance buffers. */
function placeBollard(b: Bollard, i: number, placings: Float32Array, shadows: Float32Array): void {
  const c = BOLLARDS_CONFIG;
  const radius = c.diameterM / 2;
  const halfHeight = c.heightM / 2;
  const upright = Math.abs(Math.cos(b.tumble));
  const tipped = Math.abs(Math.sin(b.tumble));
  // Tipped forward towards its yaw by its tumble, and held up by whichever part is lowest.
  const middle = b.lift + upright * halfHeight + tipped * radius;
  Quaternion.RotationYawPitchRollToRef(yawFor(b.yaw), b.tumble, 0, turn);
  at.set(b.x, middle, b.y);
  Matrix.ComposeToRef(Vector3.OneReadOnly, turn, at, placing);
  placing.copyToArray(placings, i * 16);

  // The shadow: the bollard's outline on the ground, cast off to one side by its height.
  const [east, north] = c.shadowOffsetPerMetreM;
  Quaternion.RotationYawPitchRollToRef(yawFor(b.yaw), 0, 0, shadowTurn);
  size.set(c.diameterM, 1, tipped * c.heightM + upright * c.diameterM);
  at.set(b.x + east * middle, SHADOW_HEIGHT_M, b.y + north * middle);
  Matrix.ComposeToRef(size, shadowTurn, at, placing);
  placing.copyToArray(shadows, i * 16);
}

/**
 * One bollard, its middle at the origin and standing up the y axis: a yellow cylinder with a darker
 * rim round its top and a reflective white band round its side, coloured per vertex so all the
 * bollards can be drawn as one mesh.
 */
function bollardMesh(scene: Scene): Mesh {
  const c = BOLLARDS_CONFIG;
  const colour = (rgb: readonly [number, number, number]) => new Color4(...rgb, 1);
  const yellow = colour(c.yellowColour);
  const rim = colour(c.rimColour);
  const band = colour(c.bandColour);
  const tessellation = TESSELLATION;

  // Its bottom, its side and its top, in that order.
  const body = CreateCylinder(
    'bollard-body',
    { diameter: c.diameterM, height: c.heightM, tessellation, faceColors: [yellow, yellow, rim] },
    scene,
  );
  const topMiddle = CreateCylinder(
    'bollard-top',
    {
      diameter: c.diameterM - 2 * c.rimWidthM,
      height: 0.01,
      tessellation,
      faceColors: [yellow, yellow, yellow],
    },
    scene,
  );
  topMiddle.position.y = c.heightM / 2;
  const stripe = CreateCylinder(
    'bollard-band',
    {
      // A little proud of the side, so it does not flicker against it.
      diameter: c.diameterM * 1.02,
      height: c.bandHeightM,
      tessellation,
      cap: Mesh.NO_CAP,
      faceColors: [band, band, band],
    },
    scene,
  );
  stripe.position.y = (c.bandAtShare - 0.5) * c.heightM;
  const bollard = Mesh.MergeMeshes([body, topMiddle, stripe], true)!;
  bollard.name = 'bollard';
  return bollard;
}
