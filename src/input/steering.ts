import { CONTROLS_CONFIG } from '../config/controls';
import { clamp } from '../rules/geometry';

/**
 * The steering position from the arrow keys and a thumb, apart from the browser events that move
 * it. Both steer like a wheel that returns to straight when let go.
 */
export class Steering {
  private key = 0;
  private thumbAnchorX: number | null = null;
  private thumbX = 0;

  /** The steering position, -1 (full right) to 1 (full left). */
  get value(): number {
    return clamp(this.key + this.thumb, -1, 1);
  }

  /** The thumb's share of the steering, -1 to 1, as its on-screen knob shows. */
  get thumb(): number {
    if (this.thumbAnchorX === null) return 0;
    return clamp(-(this.thumbX - this.thumbAnchorX) / CONTROLS_CONFIG.touchSteerRangePx, -1, 1);
  }

  /** Moves the arrow keys' steering on by `dt` seconds with these keys held. */
  keys(left: boolean, right: boolean, dt: number): void {
    const c = CONTROLS_CONFIG;
    if (left !== right) {
      this.key = clamp(this.key + (left ? 1 : -1) * c.keySteerRatePerS * dt, -1, 1);
    } else {
      const step = c.keyReturnRatePerS * dt;
      this.key = Math.abs(this.key) <= step ? 0 : this.key - Math.sign(this.key) * step;
    }
  }

  thumbDown(x: number): void {
    this.thumbAnchorX = x;
    this.thumbX = x;
  }

  thumbMoved(x: number): void {
    this.thumbX = x;
  }

  thumbUp(): void {
    this.thumbAnchorX = null;
  }

  /** Straightens the steering for a new run. Whatever is still held steers again from here. */
  startRun(): void {
    this.key = 0;
    if (this.thumbAnchorX !== null) this.thumbAnchorX = this.thumbX;
  }
}
