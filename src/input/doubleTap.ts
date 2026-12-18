import { PAGE_ZOOM_CONFIG } from '../config/pageZoom';

interface Tap {
  upMs: number;
  x: number;
  y: number;
}

/**
 * Spots two quick taps close together, the way a browser spots a double tap to zoom. It sees
 * fingers by pointer id, so taps by two fingers (the accelerator, then the brake) count too.
 */
export class DoubleTaps {
  private readonly landed = new Map<number, { atMs: number }>();
  private lastTap: Tap | null = null;

  down(pointerId: number, atMs: number): void {
    this.landed.set(pointerId, { atMs });
  }

  /** A finger lifted; true when that made a double tap. */
  up(pointerId: number, atMs: number, x: number, y: number): boolean {
    const landed = this.landed.get(pointerId);
    this.landed.delete(pointerId);
    if (!landed) return false;
    if (atMs - landed.atMs > PAGE_ZOOM_CONFIG.tapMaxMs) {
      this.lastTap = null;
      return false;
    }
    const previous = this.lastTap;
    const double =
      previous !== null &&
      landed.atMs - previous.upMs <= PAGE_ZOOM_CONFIG.doubleTapMaxGapMs &&
      Math.hypot(x - previous.x, y - previous.y) <= PAGE_ZOOM_CONFIG.doubleTapMaxDistancePx;
    this.lastTap = double ? null : { upMs: atMs, x, y };
    return double;
  }
}
