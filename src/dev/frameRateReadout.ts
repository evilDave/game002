import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import type { Scene } from '@babylonjs/core/scene';
import { FRAME_RATE_READOUT_CONFIG } from '../config/frameRateReadout';
import { RENDERING_CONFIG } from '../config/rendering';
import { FrameStats } from './frameStats';

/**
 * The dev menu's frame-rate readout, in its own box, for measuring on phones and tablets: frames
 * per second, the slowest frame lately, how long a frame takes to prepare before the graphics
 * chip draws it, draw calls, meshes and the drawing resolution. It stays shown in the foyer with
 * its overlay hidden, to measure the whole stage zoomed out.
 */
export class FrameRateReadout {
  private readonly element: HTMLElement;
  private stats = new FrameStats(FRAME_RATE_READOUT_CONFIG.slowestWindowSeconds);
  /** Counts draw calls while the readout is shown. */
  private instrumentation: SceneInstrumentation | null = null;
  private lastWrittenMs = -Infinity;

  constructor(
    private readonly engine: AbstractEngine,
    private readonly scene: Scene,
  ) {
    this.element = document.createElement('pre');
    this.element.className = 'dev-frame-rate';
    document.body.appendChild(this.element);
    this.show(false);
  }

  show(visible: boolean): void {
    this.element.style.display = visible ? 'block' : 'none';
    if (visible && !this.instrumentation) {
      this.instrumentation = new SceneInstrumentation(this.scene);
      this.stats = new FrameStats(FRAME_RATE_READOUT_CONFIG.slowestWindowSeconds);
    } else if (!visible && this.instrumentation) {
      this.instrumentation.dispose();
      this.instrumentation = null;
    }
  }

  /**
   * Call once a frame, after the scene is drawn: `intervalMs` since the frame before, and
   * `workMs` spent on this one.
   */
  update(intervalMs: number, workMs: number): void {
    if (!this.instrumentation) return;
    const now = performance.now();
    this.stats.add(now, intervalMs, workMs);
    if (now - this.lastWrittenMs < FRAME_RATE_READOUT_CONFIG.refreshSeconds * 1000) return;
    this.lastWrittenMs = now;
    const summary = this.stats.summary();
    if (!summary) return;
    const seconds = FRAME_RATE_READOUT_CONFIG.slowestWindowSeconds;
    const drawCalls = this.instrumentation.drawCallsCounter.current;
    const width = this.engine.getRenderWidth();
    const height = this.engine.getRenderHeight();
    const ratio = window.devicePixelRatio;
    const share = RENDERING_CONFIG.resolutionShare;
    this.element.textContent = [
      `${summary.fps.toFixed(0).padStart(3)} fps   slowest ${ms(summary.slowestMs)} (${seconds} s)`,
      `prepare ${ms(summary.workMs)}   slowest ${ms(summary.slowestWorkMs)}`,
      `draw calls ${drawCalls}   meshes ${this.scene.getActiveMeshes().length} of ${this.scene.meshes.length}`,
      `${width}×${height} px   pixel ratio ${ratio}${share === 1 ? '' : ` × ${share.toFixed(2)}`}`,
    ].join('\n');
  }
}

function ms(value: number): string {
  return `${value.toFixed(1)} ms`;
}
