import { CONTROLS_CONFIG } from '../config/controls';
import type { CarInput } from '../rules/car';
import type { PageZoomGuard } from './pageZoom';
import { Steering } from './steering';
import { TouchControls } from './touchControls';

type Action = keyof typeof CONTROLS_CONFIG.keys;

/**
 * Keyboard and touch. The arrow keys, or a thumb on a touch screen, steer like a wheel that
 * returns to straight when let go. Every run starts with the steering straight (`startRun`). The
 * mouse does not steer, and clicks do nothing in a race.
 */
export class Controls {
  private readonly held = new Set<string>();
  private readonly steering = new Steering();
  private readonly touch = new TouchControls(this.steering);
  /** Called when the restart key is pressed or the restart button tapped. */
  onRestart: () => void = () => {};
  /** Called when Escape is pressed or the foyer button tapped. */
  onFoyer: () => void = () => {};
  /** Called when Enter or Space is pressed: start a race from the foyer, or leave a finished one. */
  onDone: () => void = () => {};
  /** Called when the mute key is pressed. */
  onMute: () => void = () => {};
  /** Called when a key asks for the previous stage (-1) or the next (1). */
  onStageStep: (step: 1 | -1) => void = () => {};

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly pageZoom: PageZoomGuard,
  ) {
    this.touch.onRestart = () => this.onRestart();
    this.touch.onFoyer = () => this.onFoyer();
    window.addEventListener('keydown', (event) => {
      // Typing a name (or a dev setting) must not drive.
      if (event.repeat || isTyping(event.target)) return;
      if (this.is('restart', event.code)) this.onRestart();
      if (this.is('foyer', event.code)) this.onFoyer();
      if (this.is('done', event.code)) this.onDone();
      if (this.is('mute', event.code)) this.onMute();
      if (this.is('previousStage', event.code)) this.onStageStep(-1);
      if (this.is('nextStage', event.code)) this.onStageStep(1);
      if (Object.values(CONTROLS_CONFIG.keys).flat().includes(event.code)) event.preventDefault();
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  /** False in the foyer and while a menu is open, so the controls do not drive. */
  active = false;

  /** Hides the mouse arrow over the stage while racing, where it would sit in the way. */
  hideCursor(): void {
    this.canvas.style.cursor = 'none';
  }

  /** Shows the mouse arrow again, for a menu, the finish or the foyer. */
  showCursor(): void {
    this.canvas.style.cursor = '';
  }

  /**
   * Straightens the steering for a new run, whatever the keys or a thumb did before, and
   * sets a page the browser zoomed back to its own size.
   */
  startRun(): void {
    this.steering.startRun();
    this.pageZoom.undoZoom();
    this.touch.showKnob();
  }

  /** The steering position, -1 (full right) to 1 (full left). */
  get steer(): number {
    return this.steering.value;
  }

  /** Reads the controls; call once a frame. */
  read(dt: number): CarInput {
    this.steering.keys(this.isHeld('left'), this.isHeld('right'), dt);
    if (!this.active) return { accelerate: false, brake: false, handbrake: false, steer: 0 };
    return {
      accelerate: this.isHeld('accelerate') || this.touch.accelerate,
      brake: this.isHeld('brake') || this.touch.brake,
      handbrake: this.isHeld('handbrake') || this.touch.handbrake,
      steer: this.steer,
    };
  }

  private is(action: Action, code: string): boolean {
    return CONTROLS_CONFIG.keys[action].includes(code);
  }

  private isHeld(action: Action): boolean {
    return CONTROLS_CONFIG.keys[action].some((code) => this.held.has(code));
  }
}

/** Whether a key went to a text box rather than the game. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}
