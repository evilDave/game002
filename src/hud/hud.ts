import { TEXTS } from '../config/texts';
import type { ArrowPlacement } from './edgeArrow';
import { formatTime } from './formatTime';

/** The HTML laid over the game: times, gates, countdown, messages and the start screen. */
export class Hud {
  private readonly time: HTMLElement;
  private readonly best: HTMLElement;
  private readonly gates: HTMLElement;
  private readonly countdown: HTMLElement;
  private readonly message: HTMLElement;
  private readonly steeringMarker: HTMLElement;
  private readonly gateArrow: HTMLElement;
  readonly startScreen: HTMLElement;
  readonly title: HTMLElement;

  constructor() {
    const root = element('div', 'hud');
    root.innerHTML = `
      <div class="hud-panel">
        <div class="hud-row"><span>${TEXTS.time}</span><b data-id="time">0:00.00</b></div>
        <div class="hud-row best"><span>${TEXTS.best}</span><b data-id="best">${TEXTS.noBest}</b></div>
        <div class="hud-row"><span>${TEXTS.gates}</span><b data-id="gates">0 / 0</b></div>
      </div>
      <div class="hud-countdown" data-id="countdown"></div>
      <div class="hud-message" data-id="message"></div>
      <div class="hud-gate-arrow" data-id="arrow"></div>
      <div class="hud-steering"><div class="hud-steering-centre"></div><div class="hud-steering-marker" data-id="steer"></div></div>
      <div class="start-screen" data-id="start">
        <h1 data-id="title">${TEXTS.title}</h1>
        <p class="start-prompt">${TEXTS.startPrompt}</p>
        ${TEXTS.controlsHelp.map((line) => `<p class="start-help desktop-only">${line}</p>`).join('')}
        ${TEXTS.touchHelp.map((line) => `<p class="start-help touch-only">${line}</p>`).join('')}
      </div>`;
    document.body.appendChild(root);
    const find = (id: string) => root.querySelector(`[data-id="${id}"]`) as HTMLElement;
    this.time = find('time');
    this.best = find('best');
    this.gates = find('gates');
    this.countdown = find('countdown');
    this.message = find('message');
    this.steeringMarker = find('steer');
    this.gateArrow = find('arrow');
    this.startScreen = find('start');
    this.title = find('title');
  }

  showTime(seconds: number): void {
    this.time.textContent = formatTime(seconds);
  }

  showBest(seconds: number | null): void {
    this.best.textContent = seconds === null ? TEXTS.noBest : formatTime(seconds);
  }

  showGates(cleared: number, total: number): void {
    this.gates.textContent = `${cleared} / ${total}`;
  }

  /** Shows 3, 2, 1, the start word, or nothing (an empty string). */
  showCountdown(text: string): void {
    if (this.countdown.textContent === text) return;
    this.countdown.textContent = text;
    this.countdown.classList.remove('pop');
    void this.countdown.offsetWidth;
    if (text) this.countdown.classList.add('pop');
  }

  showFinish(seconds: number, newBest: boolean): void {
    this.message.innerHTML = `
      <div>${TEXTS.finished} <b>${formatTime(seconds)}</b></div>
      ${newBest ? `<div class="new-best">${TEXTS.newBest}</div>` : ''}
      <div class="small">${isTouch() ? TEXTS.touchRestartPrompt : TEXTS.restartPrompt}</div>`;
    this.message.classList.add('shown');
  }

  hideMessage(): void {
    this.message.classList.remove('shown');
  }

  /** Shows the arrow towards the next gate, or hides it (null). */
  showGateArrow(placement: ArrowPlacement | null): void {
    this.gateArrow.style.display = placement ? 'block' : 'none';
    if (placement) {
      this.gateArrow.style.transform = `translate(${placement.x}px, ${placement.y}px) rotate(${placement.angle}rad)`;
    }
  }

  /** Steering position, -1 (full right) to 1 (full left). */
  showSteering(steer: number): void {
    this.steeringMarker.style.left = `${50 - steer * 50}%`;
  }
}

function isTouch(): boolean {
  return document.body.classList.contains('touch');
}

function element(tag: string, className: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  return e;
}
