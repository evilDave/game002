import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { GATES_CONFIG } from '../config/gates';
import type { Track } from '../rules/track';
import { yawFor } from './carView';

/** The gate posts, coloured by whether each gate is next, still to come or passed. */
export class GatesView {
  private readonly posts: Mesh[][] = [];
  private readonly nextLine: Mesh;
  private readonly materials: Record<'next' | 'later' | 'cleared', StandardMaterial>;

  constructor(
    scene: Scene,
    private readonly track: Track,
  ) {
    const g = GATES_CONFIG;
    const material = (name: string, colour: readonly [number, number, number], glow: number) => {
      const m = new StandardMaterial(`gate-${name}`, scene);
      m.diffuseColor = new Color3(...colour);
      m.emissiveColor = new Color3(...colour).scale(glow);
      return m;
    };
    this.materials = {
      next: material('next', g.nextColour, 0.6),
      later: material('later', g.laterColour, 0.2),
      cleared: material('cleared', g.clearedColour, 0.1),
    };
    for (const gate of track.gates) {
      const pair = [gate.a, gate.b].map((p) => {
        const post = CreateCylinder(
          'gate-post',
          { diameter: g.postDiameterM, height: g.postHeightM, tessellation: 16 },
          scene,
        );
        post.position.set(p.x, g.postHeightM / 2, p.y);
        post.isPickable = false;
        return post;
      });
      this.posts.push(pair);
    }

    this.nextLine = CreateGround('gate-line', { width: g.nextLineWidthM, height: 1 }, scene);
    const lineMaterial = new StandardMaterial('gate-line', scene);
    lineMaterial.diffuseColor = new Color3(...g.nextColour);
    lineMaterial.disableLighting = true;
    lineMaterial.emissiveColor = new Color3(...g.nextColour);
    lineMaterial.alpha = g.nextLineAlpha;
    this.nextLine.material = lineMaterial;
    this.nextLine.isPickable = false;
  }

  /** Recolours the posts for the gate to pass next. */
  show(nextGate: number): void {
    this.posts.forEach((pair, i) => {
      const state = i < nextGate ? 'cleared' : i === nextGate ? 'next' : 'later';
      for (const post of pair) post.material = this.materials[state];
    });
    const gate = this.track.gates[nextGate];
    this.nextLine.setEnabled(gate !== undefined);
    if (gate) {
      const length = Math.hypot(gate.b.x - gate.a.x, gate.b.y - gate.a.y);
      this.nextLine.position.set((gate.a.x + gate.b.x) / 2, 0.07, (gate.a.y + gate.b.y) / 2);
      this.nextLine.scaling.z = length;
      // The line runs across the road: at right angles to the road's heading.
      this.nextLine.rotation.y = yawFor(gate.heading + Math.PI / 2);
    }
  }
}
