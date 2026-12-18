import { CONTROLS_CONFIG } from '../config/controls';
import type { CarInput } from '../rules/car';
import type { PageZoomGuard } from './pageZoom';
import { Steering } from './steering';
import { TouchControls } from './touchControls';

type Action = keyof typeof CONTROLS_CONFIG.keys;

/**
 * Keyboard, mouse and touch. The mouse steers like a wheel that stays where it is put: moving it left
 * turns the steering left, and leaving it still holds the steering where it is; a click centres
 * it. The arrow keys add steering that returns to straight when released. Every run starts with
 * the steering straight (`startRun`).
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
  /**
   * Called when the browser lets go of the mouse while it steers. Browsers take Escape for
   * themselves while they hold the pointer, so this is how Escape reaches the game in a race.
   */
  onPointerFreed: () => void = () => {};
  /** True while the game itself is letting go of the pointer, so that is not taken for Escape. */
  private freeing = false;
  /** Called when the mute key is pressed. */
  onMute: () => void = () => {};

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
      if (Object.values(CONTROLS_CONFIG.keys).flat().includes(event.code)) event.preventDefault();
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());
    window.addEventListener('mousemove', (event) => {
      if (this.active) this.steering.mouseMoved(event.movementX);
    });
    let locked = false;
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = locked;
      locked = document.pointerLockElement === canvas;
      if (locked) this.steering.mouseCaptured();
      else if (wasLocked && !this.freeing && document.hasFocus()) this.onPointerFreed();
      this.freeing = false;
    });
    canvas.addEventListener('mousedown', () => {
      if (!this.active) return;
      this.centre();
      this.lockPointer();
    });
  }

  /** False while a menu is open, so the mouse is free. */
  active = false;

  /** Captures the mouse, so moving it steers without the pointer leaving the window. */
  lockPointer(): void {
    if (document.pointerLockElement === this.canvas) return;
    // Not every browser allows this (phones do not); steering still works without it.
    this.canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  /** Lets go of the mouse, for a menu, the finish or the foyer. */
  freePointer(): void {
    if (document.pointerLockElement !== this.canvas) return;
    this.freeing = true;
    document.exitPointerLock?.();
  }

  centre(): void {
    this.steering.centreMouse();
  }

  /**
   * Straightens the steering for a new run, whatever the mouse, keys or a thumb did before, and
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
