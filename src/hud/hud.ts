import type { BoardAnswer, BoardEntry } from '../../shared/protocol';
import { TEXTS } from '../config/texts';
import { boardHtml, escapeHtml } from './board';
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
  private readonly recordRow: HTMLElement;
  private readonly record: HTMLElement;
  private readonly recordHolder: HTMLElement;
  private readonly startBoard: HTMLElement;
  private readonly startName: HTMLButtonElement;
  readonly startScreen: HTMLElement;
  readonly title: HTMLElement;
  /** Shared records: whether there are any, the board, and the player's name. */
  private shared = false;
  private board: BoardAnswer = { top: [], you: null };
  private playerName = '';
  /** Called when the player asks to change their name. */
  onEditName: () => void = () => {};

  constructor() {
    const root = element('div', 'hud');
    root.innerHTML = `
      <div class="hud-panel">
        <div class="hud-row"><span>${TEXTS.time}</span><b data-id="time">0:00.00</b></div>
        <div class="hud-row best"><span>${TEXTS.best}</span><b data-id="best">${TEXTS.noBest}</b></div>
        <div class="hud-row record" data-id="record-row"><span>${TEXTS.record}</span><b data-id="record">${TEXTS.noBest}</b></div>
        <div class="hud-record-holder" data-id="record-holder"></div>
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
        <div class="start-board" data-id="start-board"></div>
        <button class="name-button" data-id="start-name"></button>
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
    this.recordRow = find('record-row');
    this.record = find('record');
    this.recordHolder = find('record-holder');
    this.startBoard = find('start-board');
    this.startName = find('start-name') as HTMLButtonElement;
    // Name buttons sit on the start screen and the finish message: a click on one must not also
    // start the game, so it is caught on the way down, before the start screen sees it.
    root.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof HTMLElement) || !event.target.closest('.name-button')) return;
        event.stopPropagation();
        this.onEditName();
      },
      true,
    );
    this.showShared(false);
  }

  /** Shows or hides everything that needs the records server: record, board and name. */
  showShared(shared: boolean): void {
    this.shared = shared;
    this.recordRow.style.display = shared ? '' : 'none';
    this.recordHolder.style.display = shared ? '' : 'none';
    this.startBoard.style.display = shared ? '' : 'none';
    this.startName.style.display = shared ? '' : 'none';
  }

  /** The track's record and who holds it, or nobody yet (null). */
  showRecord(record: BoardEntry | null): void {
    this.record.textContent = record ? formatTime(record.timeSeconds) : TEXTS.noBest;
    this.recordHolder.textContent = record ? record.name : '';
  }

  showBoard(board: BoardAnswer): void {
    this.board = board;
    this.showRecord(board.top[0] ?? null);
    const html = boardHtml(board);
    this.startBoard.innerHTML = html;
    const finishBoard = this.message.querySelector('[data-id="finish-board"]');
    if (finishBoard) finishBoard.innerHTML = html;
  }

  showPlayerName(name: string): void {
    this.playerName = name;
    for (const button of this.nameButtons()) button.innerHTML = this.nameButtonHtml();
  }

  private nameButtons(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('.hud .name-button')];
  }

  private nameButtonHtml(): string {
    return `${TEXTS.nameButton} <b>${escapeHtml(this.playerName)}</b> ✎`;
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

  /** The finish message. A tuned car's time is never a best, and the message says so. */
  showFinish(seconds: number, newBest: boolean, tuned = false): void {
    this.message.innerHTML = `
      <div>${TEXTS.finished} <b>${formatTime(seconds)}</b></div>
      ${newBest ? `<div class="new-best">${TEXTS.newBest}</div>` : ''}
      ${tuned ? `<div class="small">${TEXTS.tunedNotKept}</div>` : ''}
      ${
        this.shared
          ? `<div class="finish-board" data-id="finish-board">${boardHtml(this.board)}</div>
             <button class="name-button">${this.nameButtonHtml()}</button>`
          : ''
      }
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
