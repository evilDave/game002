import { PAGE_ZOOM_CONFIG } from '../config/pageZoom';
import { DoubleTaps } from './doubleTap';

/**
 * Keeps the browser from zooming the page on phones and tablets. The game reads its own touches,
 * and a page zoomed by accident in a race cannot be pinched back, because every surface the
 * fingers land on refuses the pinch. Three layers:
 *
 * - The style sheet's `touch-action` stops double taps and pinches zooming the page.
 * - Safari's own pinch gestures (`gesturestart`), which it may act on all the same, are refused.
 *   Pointer events still arrive, so the game can still read a pinch of its own.
 * - If the page is zoomed regardless, it is set straight back to its own size.
 *
 * It also counts what would have zoomed the page, for the dev readout. Readers' text size
 * settings are not touched: only the page's zoom is.
 */
export class PageZoomGuard {
  private pinches = 0;
  private lastPinchOn = '–';
  private doubleTaps = 0;
  private lastDoubleTapOn = '–';
  private zoomsUndone = 0;
  private largestZoom = 1;
  private readonly taps = new DoubleTaps();
  private lastTapOn = '';
  private readonly viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  private readonly settledViewport = this.viewport?.content ?? '';

  constructor() {
    const refuse = (event: Event) => {
      event.preventDefault();
    };
    document.addEventListener(
      'gesturestart',
      (event) => {
        this.pinches++;
        this.lastPinchOn = describe(event.target);
        refuse(event);
      },
      { passive: false },
    );
    document.addEventListener('gesturechange', refuse, { passive: false });
    document.addEventListener('gestureend', () => this.undoZoom());

    window.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType === 'touch') this.taps.down(event.pointerId, event.timeStamp);
      },
      { capture: true },
    );
    window.addEventListener(
      'pointerup',
      (event) => {
        if (event.pointerType !== 'touch') return;
        const on = describe(event.target);
        if (this.taps.up(event.pointerId, event.timeStamp, event.clientX, event.clientY)) {
          this.doubleTaps++;
          this.lastDoubleTapOn = `${this.lastTapOn} → ${on}`;
        }
        this.lastTapOn = on;
      },
      { capture: true },
    );

    window.visualViewport?.addEventListener('resize', () => this.undoZoom());
  }

  /** How far the page is zoomed now, times its own size. */
  get scale(): number {
    return window.visualViewport?.scale ?? 1;
  }

  /**
   * Sets a zoomed page back to its own size. Changing the viewport's largest scale makes Safari
   * fit the page to it again, so it is nudged and then put back as it was.
   */
  undoZoom(): void {
    const scale = this.scale;
    if (scale <= PAGE_ZOOM_CONFIG.zoomedAboveScale || !this.viewport) return;
    this.zoomsUndone++;
    this.largestZoom = Math.max(this.largestZoom, scale);
    this.viewport.content = this.settledViewport.replace(
      /maximum-scale=[\d.]+/,
      `maximum-scale=${PAGE_ZOOM_CONFIG.undoNudgeMaximumScale}`,
    );
    requestAnimationFrame(() => {
      if (this.viewport) this.viewport.content = this.settledViewport;
    });
  }

  /** Lines for the dev readout: the zoom now, and what tried to zoom the page. */
  readout(): string[] {
    return [
      `page zoom ×${this.scale.toFixed(2)}, set back ${this.zoomsUndone} (most ×${this.largestZoom.toFixed(2)})`,
      `pinches   ${this.pinches}, last on ${this.lastPinchOn}`,
      `dbl taps  ${this.doubleTaps}, last on ${this.lastDoubleTapOn}`,
    ];
  }
}

/** A short name for what a finger landed on: its first class, or its tag. */
function describe(target: EventTarget | null): string {
  if (!(target instanceof Element)) return 'page';
  return target.classList[0] ?? target.tagName.toLowerCase();
}
