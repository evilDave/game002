import { FOYER_CAMERA_CONFIG } from '../config/camera';
import { CONTROLS_CONFIG } from '../config/controls';
import {
  clampLook,
  panLook,
  zoomLook,
  type LookLimits,
  type LookView,
  type Screen,
  type ScreenOffset,
  type Stage,
} from '../rules/lookView';

type Key = keyof typeof CONTROLS_CONFIG.keys;

/** Pixels of wheel movement in one "line", for mice that scroll by lines. */
const WHEEL_LINE_PX = 16;

/**
 * Looking around the stage in the foyer, from the race's start-line view: drag with the mouse or
 * one finger to pan, pinch with two fingers or turn the mouse wheel to zoom, or use the arrow keys
 * and + and −. Works only while `enabled`, which the game sets in the foyer.
 */
export class LookControls {
  enabled = false;
  private home: LookView = { x: 0, y: 0, viewShortSideM: 100, heading: Math.PI / 2 };
  private view: LookView = this.home;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private readonly held = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** The stage looked at, which changes when another is chosen. */
    public stage: Stage,
  ) {
    canvas.addEventListener('pointerdown', (event) => {
      if (!this.enabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // The pointer has already gone; nothing to capture.
      }
    });
    canvas.addEventListener('pointermove', (event) => this.pointerMoved(event));
    const up = (event: PointerEvent) => this.pointers.delete(event.pointerId);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener(
      'wheel',
      (event) => {
        if (!this.enabled) return;
        event.preventDefault();
        const px = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : 1;
        const factor = Math.exp(event.deltaY * px * FOYER_CAMERA_CONFIG.wheelZoomPerPx);
        this.zoom(factor, this.offset(event.clientX, event.clientY));
      },
      { passive: false },
    );
    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement) return;
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  /** Goes back to the home view: the race's view of the start line. */
  showHome(home: LookView): void {
    this.home = home;
    this.view = home;
  }

  /** Moves the view on by the keys held, and returns it. */
  update(dt: number): LookView {
    const screen = this.screen();
    const c = this.limits();
    if (this.enabled) {
      const across = (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0);
      const along = (this.isHeld('down') ? 1 : 0) - (this.isHeld('up') ? 1 : 0);
      if (across !== 0 || along !== 0) {
        // Keys move the view, which is the ground moving the other way under a drag.
        const px =
          FOYER_CAMERA_CONFIG.keyPanSharePerS * Math.min(screen.widthPx, screen.heightPx) * dt;
        this.view = panLook(this.view, -across * px, -along * px, this.stage, screen, c);
      }
      const zoom = (this.isHeld('zoomOut') ? 1 : 0) - (this.isHeld('zoomIn') ? 1 : 0);
      if (zoom !== 0) {
        this.view = zoomLook(
          this.view,
          FOYER_CAMERA_CONFIG.keyZoomFactorPerS ** (zoom * dt),
          { xPx: 0, yPx: 0 },
          this.stage,
          screen,
          c,
        );
      }
    }
    // The screen may have changed size, or a setting changed, since the view was last moved.
    this.view = clampLook(this.view, this.stage, screen, c);
    return this.view;
  }

  private pointerMoved(event: PointerEvent): void {
    const before = this.pointers.get(event.pointerId);
    if (!before || !this.enabled) return;
    const others = [...this.pointers].filter(([id]) => id !== event.pointerId).map(([, p]) => p);
    const after = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, after);
    const other = others[0];
    if (!other) {
      this.pan(after.x - before.x, after.y - before.y);
      return;
    }
    // Two fingers: the midpoint pans, and the change in their distance apart zooms about it.
    const midBefore = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 };
    const midAfter = { x: (after.x + other.x) / 2, y: (after.y + other.y) / 2 };
    this.pan(midAfter.x - midBefore.x, midAfter.y - midBefore.y);
    const apartBefore = Math.hypot(before.x - other.x, before.y - other.y);
    const apartAfter = Math.hypot(after.x - other.x, after.y - other.y);
    if (apartBefore > 0 && apartAfter > 0) {
      this.zoom(apartBefore / apartAfter, this.offset(midAfter.x, midAfter.y));
    }
  }

  private pan(dxPx: number, dyPx: number): void {
    this.view = panLook(this.view, dxPx, dyPx, this.stage, this.screen(), this.limits());
  }

  private zoom(factor: number, anchor: ScreenOffset): void {
    this.view = zoomLook(this.view, factor, anchor, this.stage, this.screen(), this.limits());
  }

  private limits(): LookLimits {
    return { home: this.home, stageMarginM: FOYER_CAMERA_CONFIG.stageMarginM };
  }

  private screen(): Screen {
    return { widthPx: this.canvas.clientWidth, heightPx: this.canvas.clientHeight };
  }

  /** A point in the window, as pixels right of and below the screen's centre. */
  private offset(clientX: number, clientY: number): ScreenOffset {
    const rect = this.canvas.getBoundingClientRect();
    return {
      xPx: clientX - (rect.left + rect.width / 2),
      yPx: clientY - (rect.top + rect.height / 2),
    };
  }

  private isHeld(key: Key): boolean {
    return CONTROLS_CONFIG.keys[key].some((code) => this.held.has(code));
  }
}
