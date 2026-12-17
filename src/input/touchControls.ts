import { CONTROLS_CONFIG } from '../config/controls';
import { TEXTS } from '../config/texts';
import { clamp } from '../rules/geometry';

/**
 * On-screen controls for touch screens. A thumb dragged sideways anywhere on the left half
 * steers, like a self-centring wheel: let go and the steering returns to straight. Buttons on the
 * right accelerate, brake (hold to reverse) and pull the handbrake. They show once the screen is
 * touched, or straight away on a device whose main pointer is a finger.
 */
export class TouchControls {
  steer = 0;
  accelerate = false;
  brake = false;
  handbrake = false;
  /** Called when the restart button is tapped. */
  onRestart: () => void = () => {};

  private steerPointer: number | null = null;
  private steerStartX = 0;
  private readonly ring: HTMLElement;
  private readonly knob: HTMLElement;

  constructor() {
    const root = document.createElement('div');
    root.className = 'touch-controls touch-only';
    root.innerHTML = `
      <div class="touch-steer-zone" data-id="zone">
        <div class="touch-ring" data-id="ring"><div class="touch-knob" data-id="knob"></div></div>
      </div>
      <button class="touch-button touch-handbrake" data-id="handbrake">${TEXTS.handbrakeButton}</button>
      <button class="touch-button touch-brake" data-id="brake">${TEXTS.brakeButton}</button>
      <button class="touch-button touch-accelerate" data-id="accelerate">${TEXTS.accelerateButton}</button>
      <button class="touch-button touch-restart" data-id="restart">${TEXTS.restartButton}</button>`;
    document.body.appendChild(root);
    const find = (id: string) => root.querySelector(`[data-id="${id}"]`) as HTMLElement;
    this.ring = find('ring');
    this.knob = find('knob');

    if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
    window.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') document.body.classList.add('touch');
    });
    root.addEventListener('contextmenu', (event) => event.preventDefault());

    const zone = find('zone');
    zone.addEventListener('pointerdown', (event) => {
      if (this.steerPointer !== null) return;
      this.steerPointer = event.pointerId;
      this.steerStartX = event.clientX;
      capture(zone, event.pointerId);
      this.ring.style.display = 'block';
      this.ring.style.left = `${event.clientX}px`;
      this.ring.style.top = `${event.clientY}px`;
      this.setSteer(0);
    });
    zone.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.steerPointer) return;
      this.setSteer(-(event.clientX - this.steerStartX) / CONTROLS_CONFIG.touchSteerRangePx);
    });
    const release = (event: PointerEvent) => {
      if (event.pointerId !== this.steerPointer) return;
      this.steerPointer = null;
      this.ring.style.display = 'none';
      this.setSteer(0);
    };
    zone.addEventListener('pointerup', release);
    zone.addEventListener('pointercancel', release);

    this.holdButton(find('accelerate'), (down) => (this.accelerate = down));
    this.holdButton(find('brake'), (down) => (this.brake = down));
    this.holdButton(find('handbrake'), (down) => (this.handbrake = down));
    find('restart').addEventListener('click', () => this.onRestart());
  }

  private setSteer(steer: number): void {
    this.steer = clamp(steer, -1, 1);
    this.knob.style.transform = `translateX(${-this.steer * CONTROLS_CONFIG.touchSteerRangePx}px)`;
  }

  /** A button that is on while a finger is on it. */
  private holdButton(button: HTMLElement, set: (down: boolean) => void): void {
    const pointers = new Set<number>();
    const update = () => {
      set(pointers.size > 0);
      button.classList.toggle('held', pointers.size > 0);
    };
    button.addEventListener('pointerdown', (event) => {
      pointers.add(event.pointerId);
      capture(button, event.pointerId);
      update();
    });
    const up = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      update();
    };
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
  }
}

/** Keeps a finger's moves coming to the element even off its edge, if the browser still can. */
function capture(element: HTMLElement, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // The finger has already lifted; nothing to capture.
  }
}
