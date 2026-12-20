import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { GATES_CONFIG } from '../config/gates';
import type { Bollard } from '../rules/bollards';
import type { Track } from '../rules/track';
import { BollardsView } from './bollardsView';
import { yawFor } from './carView';

/**
 * The gates: a yellow plastic bollard at each post, and a line drawn across the gate to pass next.
 * The edge arrow (in the HUD) points to that gate when it is off screen.
 */
export class GatesView {
  private readonly nextLine: Mesh;
  private readonly bollards: BollardsView;

  constructor(
    scene: Scene,
    private readonly track: Track,
  ) {
    const g = GATES_CONFIG;
    this.bollards = new BollardsView(scene, track.gates.length * 2);
    this.nextLine = CreateGround('gate-line', { width: g.nextLineWidthM, height: 1 }, scene);
    const lineMaterial = new StandardMaterial('gate-line', scene);
    lineMaterial.diffuseColor = new Color3(...g.nextColour);
    lineMaterial.disableLighting = true;
    lineMaterial.emissiveColor = new Color3(...g.nextColour);
    lineMaterial.alpha = g.nextLineAlpha;
    this.nextLine.material = lineMaterial;
    this.nextLine.isPickable = false;
  }

  /** Takes the bollards and the line away, for another stage. */
  dispose(): void {
    this.bollards.dispose();
    this.nextLine.dispose(false, true);
  }

  /** Draws the line across the gate to pass next. */
  show(nextGate: number): void {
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

  /** Draws the gate posts' bollards where the run has them: standing, flying or knocked down. */
  showBollards(bollards: readonly Bollard[]): void {
    this.bollards.show(bollards);
  }
}
