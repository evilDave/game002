import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { CAR_CONFIG } from '../config/car';
import { RENDERING_CONFIG } from '../config/rendering';
import type { CarState } from '../rules/car';

/** Babylon's turn about the vertical axis for a heading in radians anticlockwise from east. */
export function yawFor(heading: number): number {
  return Math.PI / 2 - heading;
}

/** The low-poly rally car, with its front wheels turning as it steers. */
export class CarView {
  private readonly root: TransformNode;
  private readonly frontWheels: TransformNode[] = [];
  private readonly shadow: Mesh;

  constructor(scene: Scene) {
    const c = CAR_CONFIG;
    const r = RENDERING_CONFIG;
    const flat = (name: string, colour: readonly [number, number, number]) => {
      const m = new StandardMaterial(name, scene);
      m.diffuseColor = new Color3(...colour);
      m.specularColor = new Color3(0.2, 0.2, 0.2);
      return m;
    };
    const bodyMaterial = flat('car-body', r.carColour);
    const stripeMaterial = flat('car-stripe', r.carStripeColour);
    const glassMaterial = flat('car-glass', [0.08, 0.1, 0.14]);
    const tyreMaterial = flat('car-tyre', [0.06, 0.06, 0.06]);

    this.root = new TransformNode('car', scene);
    // Local axes: +z forward, +x right, +y up. The centre of mass is the root's origin.
    const centreOffset = (c.cgToRearAxleM - c.cgToFrontAxleM) / 2;
    const part = (
      name: string,
      size: [number, number, number],
      at: [number, number, number],
      material: StandardMaterial,
    ) => {
      const box = CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
      box.position.set(at[0], at[1], at[2] - centreOffset);
      box.material = material;
      box.parent = this.root;
      box.isPickable = false;
      return box;
    };
    part('body', [c.bodyWidthM, 0.7, c.bodyLengthM], [0, 0.55, 0], bodyMaterial);
    part(
      'cabin',
      [c.bodyWidthM * 0.82, 0.55, c.bodyLengthM * 0.45],
      [0, 1.15, -0.2],
      glassMaterial,
    );
    part(
      'roof',
      [c.bodyWidthM * 0.74, 0.08, c.bodyLengthM * 0.3],
      [0, 1.45, -0.25],
      stripeMaterial,
    );
    part('stripe', [0.35, 0.72, c.bodyLengthM + 0.02], [0, 0.56, 0], stripeMaterial);

    const half = c.trackWidthM / 2;
    const wheelSpots: [number, number, boolean][] = [
      [-half, c.cgToFrontAxleM, true],
      [half, c.cgToFrontAxleM, true],
      [-half, -c.cgToRearAxleM, false],
      [half, -c.cgToRearAxleM, false],
    ];
    for (const [x, z, front] of wheelSpots) {
      const pivot = new TransformNode('wheel-pivot', scene);
      pivot.parent = this.root;
      pivot.position.set(x, 0.33, z);
      const tyre = CreateBox('tyre', { width: 0.3, height: 0.66, depth: 0.66 }, scene);
      tyre.material = tyreMaterial;
      tyre.parent = pivot;
      tyre.position.x = Math.sign(x) * 0.1;
      tyre.isPickable = false;
      if (front) this.frontWheels.push(pivot);
    }

    this.shadow = CreatePlane(
      'car-shadow',
      { width: c.bodyWidthM * 1.05, height: c.bodyLengthM * 1.05 },
      scene,
    );
    this.shadow.rotation.x = Math.PI / 2;
    const shadowMaterial = new StandardMaterial('car-shadow', scene);
    shadowMaterial.diffuseColor = Color3.Black();
    shadowMaterial.disableLighting = true;
    shadowMaterial.alpha = r.shadowAlpha;
    this.shadow.material = shadowMaterial;
    this.shadow.isPickable = false;
  }

  /** Shows or hides the car and its shadow (hidden in the foyer). */
  setVisible(visible: boolean): void {
    this.root.setEnabled(visible);
    this.shadow.setEnabled(visible);
  }

  update(car: CarState): void {
    this.root.position.set(car.x, 0, car.y);
    this.root.rotation.y = yawFor(car.heading);
    for (const wheel of this.frontWheels) wheel.rotation.y = -car.steerAngle;
    const [east, north] = RENDERING_CONFIG.shadowOffsetM;
    const centreOffset = (CAR_CONFIG.cgToRearAxleM - CAR_CONFIG.cgToFrontAxleM) / 2;
    this.shadow.position.set(
      car.x + east - Math.cos(car.heading) * centreOffset,
      0.08,
      car.y + north - Math.sin(car.heading) * centreOffset,
    );
    this.shadow.rotation.y = yawFor(car.heading);
  }
}
