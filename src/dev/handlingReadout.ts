import type { AxleReading, CarState } from '../rules/car';

/**
 * The dev menu's on-screen readout of how the car is handling, for tuning, with any other lines
 * worth watching while driving (the page's zoom).
 */
export class HandlingReadout {
  private readonly element: HTMLElement;

  constructor() {
    this.element = document.createElement('pre');
    this.element.className = 'dev-readout';
    document.body.appendChild(this.element);
    this.show(false);
  }

  show(visible: boolean): void {
    this.element.style.display = visible ? 'block' : 'none';
  }

  update(
    car: CarState,
    axles: { front: AxleReading; rear: AxleReading } | null,
    more: string[] = [],
  ): void {
    if (this.element.style.display === 'none') return;
    const speed = Math.hypot(car.forwardSpeed, car.sideSpeed);
    // How far the nose points left of the way the car is going, as the slide test sets it.
    const slide = (Math.atan2(-car.sideSpeed, car.forwardSpeed) * 180) / Math.PI;
    const axle = (name: string, a: AxleReading | undefined) =>
      a
        ? `${name} ${a.surface.padEnd(6)} grip asked ${percent(a.gripAsked)}${a.sliding ? ' sliding' : ''}`
        : `${name} held`;
    this.element.textContent = [
      `speed    ${speed.toFixed(1)} m/s (${(speed * 3.6).toFixed(0)} km/h)`,
      `forward  ${car.forwardSpeed.toFixed(1)} m/s`,
      `sideways ${car.sideSpeed.toFixed(1)} m/s`,
      `slide    ${speed < 0.5 ? '–' : `${slide.toFixed(0)}° nose left`}`,
      `turning  ${car.yawRate.toFixed(2)} rad/s`,
      axle('front', axles?.front),
      axle('rear ', axles?.rear),
      ...more,
    ].join('\n');
  }
}

function percent(share: number): string {
  if (!Number.isFinite(share)) return '∞';
  return `${(share * 100).toFixed(0)}%`;
}
