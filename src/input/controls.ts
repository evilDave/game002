import { CONTROLS_CONFIG } from '../config/controls';
import type { CarInput } from '../rules/car';
import { clamp } from '../rules/geometry';
import { TouchControls } from './touchControls';

type Action = keyof typeof CONTROLS_CONFIG.keys;

/**
 * Keyboard, mouse and touch. The mouse steers like a wheel that stays where it is put: moving it left
 * turns the steering left, and leaving it still holds the steering where it is; a click centres
 * it. The arrow keys add steering that returns to straight when released.
 */
export class Controls {
  private readonly held = new Set<string>();
  private mouseSteer = 0;
  private keySteer = 0;
  private readonly touch = new TouchControls();
  /** Called when the restart key is pressed or the restart button tapped. */
  onRestart: () => void = () => {};

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.touch.onRestart = () => this.onRestart();
    window.addEventListener('keydown', (event) => {
      // Typing a name (or a dev setting) must not drive.
      if (event.repeat || isTyping(event.target)) return;
      if (this.is('restart', event.code)) this.onRestart();
      if (Object.values(CONTROLS_CONFIG.keys).flat().includes(event.code)) event.preventDefault();
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());
    window.addEventListener('mousemove', (event) => {
      if (!this.active) return;
      this.mouseSteer = clamp(
        this.mouseSteer - event.movementX * CONTROLS_CONFIG.mouseSteerPerPx,
        -1,
        1,
      );
    });
    canvas.addEventListener('mousedown', () => {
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

  centre(): void {
    this.mouseSteer = 0;
  }

  /** The steering position, -1 (full right) to 1 (full left). */
  get steer(): number {
    return clamp(this.mouseSteer + this.keySteer + this.touch.steer, -1, 1);
  }

  /** Reads the controls; call once a frame. */
  read(dt: number): CarInput {
    const c = CONTROLS_CONFIG;
    const left = this.isHeld('left');
    const right = this.isHeld('right');
    if (left !== right) {
      const target = left ? 1 : -1;
      this.keySteer = clamp(this.keySteer + target * c.keySteerRatePerS * dt, -1, 1);
    } else {
      const step = c.keyReturnRatePerS * dt;
      this.keySteer =
        Math.abs(this.keySteer) <= step ? 0 : this.keySteer - Math.sign(this.keySteer) * step;
    }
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
