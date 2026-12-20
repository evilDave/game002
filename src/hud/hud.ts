import type { BoardAnswer, BoardEntry, RecentRun } from '../../shared/protocol';
import { RECENT_RUNS_CONFIG } from '../config/recentRuns';
import { TEXTS } from '../config/texts';
import { boardHtml, escapeHtml } from './board';
import type { ArrowPlacement } from './edgeArrow';
import { SPLITS_CONFIG } from '../config/splits';
import type { SplitComparison } from '../rules/splits';
import { formatSplit, formatTime } from './formatTime';
import { recentRunsHtml } from './recentRuns';

/**
 * The HTML laid over the game: in a race the times, gates, countdown and messages; between races
 * the foyer's panel, with the leaderboard, the name button, the player's recent runs and the way
 * into a race.
 */
export class Hud {
  private readonly time: HTMLElement;
  private readonly best: HTMLElement;
  private readonly gates: HTMLElement;
  private readonly countdown: HTMLElement;
  private readonly message: HTMLElement;
  private readonly steeringMarker: HTMLElement;
  private readonly gateArrow: HTMLElement;
  private readonly splits: HTMLElement;
  private readonly recordRow: HTMLElement;
  private readonly record: HTMLElement;
  private readonly recordHolder: HTMLElement;
  private readonly foyerBoard: HTMLElement;
  private readonly foyerBest: HTMLElement;
  private readonly foyerBestTime: HTMLElement;
  private readonly foyerName: HTMLButtonElement;
  private readonly stageName: HTMLElement;
  private readonly stageButtons: HTMLElement[];
  private readonly raceButton: HTMLButtonElement;
  private readonly recentList: HTMLElement;
  private recentRuns: readonly RecentRun[] = [];
  private readonly foyerAdmin: HTMLElement;
  private readonly foyerDev: HTMLButtonElement;
  /** Shared records: whether there are any, and the board. */
  private shared = false;
  private board: BoardAnswer = { top: [], you: null };
  /** Called when the player asks to change their name. */
  onEditName: () => void = () => {};
  /** Called when the player asks for a race from the foyer. */
  onRace: () => void = () => {};
  /** Called when the finish message is clicked or tapped, which goes back to the foyer. */
  onFinishTapped: () => void = () => {};
  /** Called when the player asks for the previous stage (-1) or the next (1). */
  onStageStep: (step: 1 | -1) => void = () => {};

  constructor() {
    const root = element('div', 'hud');
    root.innerHTML = `
      <div class="hud-panel">
        <div class="hud-row"><span>${TEXTS.time}</span><b data-id="time">0:00.00</b></div>
        <div class="hud-row best"><span>${TEXTS.best}</span><b data-id="best">${TEXTS.noBest}</b></div>
        <div class="hud-row record" data-id="record-row"><span>${TEXTS.record}</span><b data-id="record">${TEXTS.noBest}</b></div>
        <div class="hud-record-holder" data-id="record-holder"></div>
        <div class="hud-row"><span>${TEXTS.gates}</span><b data-id="gates">0 / 0</b></div>
        <div class="hud-splits" data-id="splits"></div>
      </div>
      <div class="hud-countdown" data-id="countdown"></div>
      <div class="hud-message" data-id="message"></div>
      <div class="hud-gate-arrow" data-id="arrow"></div>
      <div class="hud-steering"><div class="hud-steering-centre"></div><div class="hud-steering-marker" data-id="steer"></div></div>
      <div class="foyer" data-id="foyer">
        <h1 data-id="title">${TEXTS.title}</h1>
        <div class="foyer-stage">
          <button class="stage-step" data-id="stage-previous" title="${TEXTS.previousStageHelp}">${TEXTS.previousStage}</button>
          <span class="stage-name" data-id="stage-name"></span>
          <button class="stage-step" data-id="stage-next" title="${TEXTS.nextStageHelp}">${TEXTS.nextStage}</button>
        </div>
        <button class="race-button" data-id="race"><span class="race-label">${TEXTS.raceButton}</span><span class="race-loading"><span class="spinner"></span>${TEXTS.loadingStage}</span></button>
        <p class="foyer-hint desktop-only">${TEXTS.raceKeyHint}</p>
        ${TEXTS.controlsHelp.map((line) => `<p class="foyer-help desktop-only">${line}</p>`).join('')}
        ${TEXTS.touchHelp.map((line) => `<p class="foyer-help touch-only">${line}</p>`).join('')}
        <p class="foyer-help desktop-only">${TEXTS.lookHelp}</p>
        <p class="foyer-help touch-only">${TEXTS.touchLookHelp}</p>
        <div class="foyer-best" data-id="foyer-best"><span>${TEXTS.best}</span> <b data-id="foyer-best-time">${TEXTS.noBest}</b></div>
        <div class="foyer-board" data-id="foyer-board"></div>
        <button class="name-button" data-id="foyer-name"></button>
        <div class="recent" data-id="recent">
          <button class="recent-toggle" data-id="recent-toggle">${TEXTS.recentRuns}<span class="recent-arrow"></span></button>
          <div class="recent-list" data-id="recent-list"></div>
        </div>
        <div class="foyer-admin" data-id="foyer-admin">
          <button class="admin-button" data-id="foyer-dev">${TEXTS.devButton}</button>
          <a class="admin-button" href="admin/">${TEXTS.adminButton}</a>
        </div>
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
    this.splits = find('splits');
    this.recordRow = find('record-row');
    this.record = find('record');
    this.recordHolder = find('record-holder');
    this.foyerBoard = find('foyer-board');
    this.foyerBest = find('foyer-best');
    this.foyerBestTime = find('foyer-best-time');
    this.foyerName = find('foyer-name') as HTMLButtonElement;
    this.recentList = find('recent-list');
    this.foyerAdmin = find('foyer-admin');
    this.foyerDev = find('foyer-dev') as HTMLButtonElement;
    // On an upright phone the recent runs are folded away, and their heading opens them.
    const recent = find('recent');
    const recentToggle = find('recent-toggle');
    recentToggle.addEventListener('click', () => {
      recentToggle.blur();
      recent.classList.toggle('open');
    });
    // Keeps "2 min ago" true while the player stays in the foyer.
    window.setInterval(() => {
      if (document.body.classList.contains('in-foyer')) this.drawRecentRuns();
    }, RECENT_RUNS_CONFIG.refreshSeconds * 1000);
    this.drawRecentRuns();
    // Let go of the buttons once used, so Enter or Space afterwards is the game's, not a click.
    this.foyerName.addEventListener('click', () => {
      this.foyerName.blur();
      this.onEditName();
    });
    this.stageName = find('stage-name');
    const previous = find('stage-previous');
    const next = find('stage-next');
    this.stageButtons = [previous, next];
    previous.addEventListener('click', () => {
      previous.blur();
      this.onStageStep(-1);
    });
    next.addEventListener('click', () => {
      next.blur();
      this.onStageStep(1);
    });
    const race = (this.raceButton = find('race') as HTMLButtonElement);
    race.addEventListener('click', () => {
      race.blur();
      this.onRace();
    });
    this.message.addEventListener('click', () => this.onFinishTapped());
    this.showShared(false);
    this.showFoyer(true);
  }

  /**
   * Shows the foyer's Dev and Admin buttons, for a browser signed in as admin: Dev opens the dev
   * menu, and Admin goes to the admin page. Hidden from everyone else.
   */
  showAdminButtons(onDev: () => void): void {
    this.foyerAdmin.style.display = 'flex';
    this.foyerDev.addEventListener('click', () => {
      this.foyerDev.blur();
      onDev();
    });
  }

  /** Shows or hides everything that needs the records server: record, board and name. */
  showShared(shared: boolean): void {
    this.shared = shared;
    this.recordRow.style.display = shared ? '' : 'none';
    this.recordHolder.style.display = shared ? '' : 'none';
    this.foyerBoard.style.display = shared ? '' : 'none';
    this.foyerName.style.display = shared ? '' : 'none';
    // With shared records the player's best is on the leaderboard.
    this.foyerBest.style.display = shared ? 'none' : '';
  }

  /** Names the stage in the foyer, with arrows to change it when there is more than one. */
  showStage(name: string, choosable: boolean): void {
    this.stageName.textContent = name;
    for (const button of this.stageButtons) button.style.visibility = choosable ? '' : 'hidden';
  }

  /** While a chosen stage is being put in place, the Race button says so and cannot be pressed. */
  showStageLoading(loading: boolean): void {
    this.raceButton.disabled = loading;
    this.raceButton.classList.toggle('loading', loading);
  }

  /** Shows the foyer, with its overlay, or the race's HUD. */
  showFoyer(open: boolean): void {
    document.body.classList.toggle('in-foyer', open);
    document.body.classList.remove('foyer-overlay-hidden');
    if (open) {
      this.drawRecentRuns();
      this.hideMessage();
      this.showCountdown('');
      this.showGateArrow(null);
    }
  }

  /** Hides the foyer's overlay, leaving only the stage, or shows it again. */
  toggleFoyerOverlay(): void {
    document.body.classList.toggle('foyer-overlay-hidden');
  }

  /** The track's record and who holds it, or nobody yet (null). */
  showRecord(record: BoardEntry | null): void {
    this.record.textContent = record ? formatTime(record.timeSeconds) : TEXTS.noBest;
    this.recordHolder.textContent = record ? record.name : '';
  }

  showBoard(board: BoardAnswer): void {
    this.board = board;
    this.showRecord(board.top[0] ?? null);
    this.foyerBoard.innerHTML = boardHtml(board);
    const place = this.message.querySelector('[data-id="finish-place"]');
    if (place) place.innerHTML = this.placeHtml();
  }

  /** The player's place on the leaderboard, for the finish message, or nothing without one. */
  private placeHtml(): string {
    const you = this.board.you ?? this.board.top.find((e) => e.you);
    return you ? `${TEXTS.place} <b>${you.place}</b>` : '';
  }

  /** The player's recent runs, newest first, with their end times on this device's clock. */
  showRecentRuns(runs: readonly RecentRun[]): void {
    this.recentRuns = runs;
    this.drawRecentRuns();
  }

  private drawRecentRuns(): void {
    this.recentList.innerHTML = recentRunsHtml(this.recentRuns, Date.now());
  }

  showPlayerName(name: string): void {
    this.foyerName.innerHTML = `${TEXTS.nameButton} <b>${escapeHtml(name)}</b> ✎`;
  }

  showTime(seconds: number): void {
    this.time.textContent = formatTime(seconds);
  }

  showBest(seconds: number | null): void {
    const text = seconds === null ? TEXTS.noBest : formatTime(seconds);
    this.best.textContent = text;
    this.foyerBestTime.textContent = text;
  }

  showGates(cleared: number, total: number): void {
    this.gates.textContent = `${cleared} / ${total}`;
  }

  /**
   * Shows a gate's splits under the timing panel, one line for each run compared with: labelled
   * in that run's line colour, the time green when ahead and red when behind. None hides them.
   */
  showSplits(shown: readonly SplitComparison[]): void {
    const rgb = (colour: readonly number[]) => `rgb(${colour.join(', ')})`;
    this.splits.innerHTML = shown
      .map(({ against, delta }) => {
        const text = formatSplit(delta);
        const level = text === formatSplit(0);
        const colour = level
          ? ''
          : rgb(delta < 0 ? SPLITS_CONFIG.aheadColour : SPLITS_CONFIG.behindColour);
        const label = against === 'best' ? TEXTS.best : TEXTS.record;
        return `<div class="hud-split ${against}"><span>${label}</span><b style="color: ${colour}">${text}</b></div>`;
      })
      .join('');
    this.fadeSplits(shown.length > 0 ? 1 : 0);
  }

  /** How strongly the splits show, 0 to 1. */
  fadeSplits(opacity: number): void {
    this.splits.style.opacity = String(opacity);
  }

  /** Shows 3, 2, 1, the start word, or nothing (an empty string). */
  showCountdown(text: string): void {
    if (this.countdown.textContent === text) return;
    this.countdown.textContent = text;
    this.countdown.classList.remove('pop');
    void this.countdown.offsetWidth;
    if (text) this.countdown.classList.add('pop');
  }

  /**
   * The finish message: the time, and the player's place with shared records. A tuned car's time
   * is never a best, and the message says so. Clicking or tapping it goes back to the foyer.
   */
  showFinish(seconds: number, newBest: boolean, tuned = false): void {
    this.message.innerHTML = `
      <div>${TEXTS.finished} <b>${formatTime(seconds)}</b></div>
      ${newBest ? `<div class="new-best">${TEXTS.newBest}</div>` : ''}
      ${tuned ? `<div class="small">${TEXTS.tunedNotKept}</div>` : ''}
      ${this.shared ? `<div class="finish-place" data-id="finish-place">${this.placeHtml()}</div>` : ''}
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
