import { CountdownBeep } from './audio/countdownBeep';
import { CAR_CONFIG } from './config/car';
import { GATES_CONFIG } from './config/gates';
import { MARKS_CONFIG } from './config/marks';
import { RUN_CONFIG } from './config/run';
import { SLIDE_TEST_CONFIG } from './config/slideTest';
import { SURFACE_CONFIG } from './config/surfaces';
import { TEXTS } from './config/texts';
import { edgeArrow } from './hud/edgeArrow';
import type { Hud } from './hud/hud';
import { openNameDialog } from './hud/nameDialog';
import type { Controls } from './input/controls';
import type { CarView } from './render/carView';
import type { FollowCamera } from './render/followCamera';
import type { GatesView } from './render/gatesView';
import type { MarkLayer } from './render/markLayer';
import type { RunEnding } from '../shared/protocol';
import { lineAlpha, ownLineStyle, type LineStyle } from './rules/lines';
import type { CarState } from './rules/car';
import { newMarkRecorder, recordMarks, type MarkRecorder, type MarkSegment } from './rules/marks';
import {
  countdownNumber,
  isNewBest,
  startRun,
  stepRun,
  type RunSettings,
  type RunState,
  type RunStep,
} from './rules/run';
import { endedRunLog } from './rules/runLog';
import { slideTestCar, type SlideTest } from './rules/slideTest';
import type { Track } from './rules/track';
import type { BestRun, RecordStore } from './storage/records';
import type { SharedRecords, SharedView } from './storage/sharedRecords';

/** Set once the player has been asked for their name after a first finish. */
const NAME_ASKED_KEY = 'game002.nameAsked';

export interface GameParts {
  track: Track;
  hud: Hud;
  controls: Controls;
  carView: CarView;
  gatesView: GatesView;
  camera: FollowCamera;
  /** Every run's marks, built up over all runs. */
  allMarks: MarkLayer;
  /** The player's best run's marks, drawn apart. */
  bestMarks: MarkLayer;
  /** The record run's marks, when someone else holds the record. */
  recordMarks: MarkLayer;
  /** Records kept in the browser, used when there is no server. */
  store: RecordStore;
  /** Whether a dev-menu setting has changed the car, so that a finish is not a best. */
  carTuned: () => boolean;
}

/** Runs the time trial: countdown, driving, gates, finish, marks and records. */
export class Game {
  private run: RunState;
  private recorder: MarkRecorder = newMarkRecorder();
  /** Marks laid so far in this run, up to the finish. */
  private runSegments: MarkSegment[] = [];
  private best: BestRun | null = null;
  private stepAccumulator = 0;
  private shownCountdown = 0;
  private beep: CountdownBeep | null = null;
  private saveTimer: number | undefined;
  private started = false;
  /** The records server's records for this track, or null when playing without the server. */
  private shared: SharedRecords | null = null;
  private namingOpen = false;
  /** The record run's line, when someone else holds the record. */
  private recordLine: MarkSegment[] | null = null;
  /** True when the player's own best is the record, so their line is drawn as the record's. */
  private holdsRecord = false;
  /** How the tyres used their grip in the last physics step, for the dev menu's readout. */
  private axles: RunStep['axles'] = null;
  /** True once the dev menu has thrown the car this run, so its time counts as a tuned car's. */
  private thrown = false;

  constructor(private readonly parts: GameParts) {
    this.run = startRun(parts.track, this.settings());
    parts.camera.snap(this.run.car);
    parts.carView.update(this.run.car);
    parts.gatesView.show(0);
    parts.hud.showGates(0, parts.track.gates.length);
    parts.controls.onRestart = () => {
      if (this.started) this.restart();
    };
    window.addEventListener('pagehide', () => {
      this.logRunEnded('left', true);
      if (this.shared) this.shared.pageClosing();
      else void this.saveMarks();
    });
  }

  /** Loads the marks and best run kept in the browser, for playing without the server. */
  async loadRecords(): Promise<void> {
    const { store, track, allMarks, hud } = this.parts;
    const [best, tiles] = await Promise.all([
      store.loadBest(track.key),
      store.loadMarkTiles(track.key),
    ]);
    await allMarks.restore(tiles);
    this.setBest(best);
    hud.showBest(best?.timeSeconds ?? null);
  }

  /** Loads this track's shared records from the server, and keeps them from now on. */
  async loadShared(shared: SharedRecords): Promise<void> {
    const view = await shared.load();
    this.shared = shared;
    this.parts.hud.showShared(true);
    this.parts.hud.showPlayerName(shared.player?.name ?? '');
    this.showShared(view);
    this.setBest(view.best);
    this.parts.hud.showBest(view.best?.timeSeconds ?? null);
    if (this.started) shared.startHeartbeat();
  }

  /** The first start, from the start screen's click or tap (which also allows sound). */
  begin(audio: AudioContext): void {
    this.beep = new CountdownBeep(audio);
    this.started = true;
    this.shared?.startHeartbeat();
    this.restart();
  }

  restart(): void {
    const { track, camera, gatesView, hud, controls } = this.parts;
    // The pointer is freed at the finish (see `finish`); take it back for mouse steering.
    if (this.started && controls.active) controls.lockPointer();
    this.logRunEnded('restarted');
    if (this.shared) void this.refreshShared();
    else this.scheduleSave(0);
    this.run = startRun(track, this.settings());
    this.thrown = false;
    controls.startRun();
    this.recorder = newMarkRecorder();
    this.runSegments = [];
    this.shownCountdown = 0;
    this.stepAccumulator = 0;
    camera.snap(this.run.car);
    gatesView.show(0);
    hud.showGates(0, track.gates.length);
    hud.hideMessage();
  }

  async clearRecords(): Promise<void> {
    const { store, track, allMarks, bestMarks, recordMarks, hud } = this.parts;
    if (this.shared) await this.shared.clear();
    else await store.clear(track.key);
    allMarks.clear();
    bestMarks.clear();
    recordMarks.clear();
    this.best = null;
    this.recordLine = null;
    this.holdsRecord = false;
    hud.showBest(null);
    if (this.shared) this.showShared(await this.shared.refreshBoard());
    if (this.started) this.restart();
  }

  /** Dev menu: throws the car into a slide test. False if there is no such ground near it. */
  throwCar(where: SlideTest['where']): boolean {
    const car = slideTestCar(this.run.car, this.parts.track, CAR_CONFIG, {
      where,
      speedMps: SLIDE_TEST_CONFIG.speedMps,
      slideAngleRad: (SLIDE_TEST_CONFIG.slideAngleDeg * Math.PI) / 180,
    });
    if (!car) return false;
    this.run = { ...this.run, car };
    this.thrown = true;
    this.parts.camera.snap(car);
    return true;
  }

  /** The car and how its tyres are using their grip, for the dev menu's readout. */
  handling(): { car: CarState; axles: RunStep['axles'] } {
    return { car: this.run.car, axles: this.axles };
  }

  /** Moves the game on by one frame of `frameSeconds`. */
  frame(frameSeconds: number): void {
    const { controls, carView, camera, allMarks, bestMarks, hud, track } = this.parts;
    const dt = Math.min(frameSeconds, RUN_CONFIG.maxFrameSeconds);
    const input = controls.read(dt);
    hud.showSteering(controls.steer);

    if (this.started) {
      const step = 1 / RUN_CONFIG.physicsStepsPerSecond;
      this.stepAccumulator += dt;
      while (this.stepAccumulator >= step) {
        this.stepAccumulator -= step;
        this.physicsStep(input, step);
      }
    }

    const number = countdownNumber(this.run);
    if (this.started && number !== this.shownCountdown) {
      if (number > 0) {
        hud.showCountdown(String(number));
        this.beep?.play('count');
      } else {
        hud.showCountdown(TEXTS.go);
        this.beep?.play('go');
      }
      this.shownCountdown = number;
    }

    carView.update(this.run.car);
    camera.update(this.run.car, dt);
    allMarks.flush();
    bestMarks.flush();
    this.parts.recordMarks.flush();
    hud.showTime(this.run.finishTime ?? this.run.elapsed);
    hud.showGates(this.run.nextGate, track.gates.length);
    this.showGateArrow();
  }

  /** Points to the next gate when it is off screen. */
  private showGateArrow(): void {
    const { track, camera, hud } = this.parts;
    const gate = track.gates[this.run.nextGate];
    if (!this.started || !gate || this.run.phase === 'finished') {
      hud.showGateArrow(null);
      return;
    }
    const centre = { x: (gate.a.x + gate.b.x) / 2, y: (gate.a.y + gate.b.y) / 2 };
    hud.showGateArrow(
      edgeArrow(
        centre,
        camera.view,
        window.innerWidth,
        window.innerHeight,
        GATES_CONFIG.arrowMarginPx,
      ),
    );
  }

  private physicsStep(input: ReturnType<Controls['read']>, dt: number): void {
    const { track, gatesView, allMarks } = this.parts;
    const wasFinished = this.run.phase === 'finished';
    const step = stepRun(this.run, input, track, this.settings(), dt);
    this.run = step.run;
    this.axles = step.axles;

    const marks = recordMarks(this.recorder, step.wheels, {
      surfaces: SURFACE_CONFIG,
      segmentLengthM: MARKS_CONFIG.segmentLengthM,
      maxJumpM: MARKS_CONFIG.maxJumpM,
    });
    this.recorder = marks.recorder;
    for (const segment of marks.segments) {
      allMarks.draw(segment, SURFACE_CONFIG[segment.surface].markColour);
      if (!wasFinished) this.runSegments.push(segment);
    }
    if (this.shared) this.shared.outbox.add(marks.segments);
    else if (marks.segments.length > 0) this.scheduleSave(MARKS_CONFIG.saveDelaySeconds);

    if (step.clearedGate !== null) gatesView.show(this.run.nextGate);
    if (!wasFinished && this.run.phase === 'finished' && this.run.finishTime !== null) {
      this.finish(this.run.finishTime);
    }
  }

  private finish(time: number): void {
    const { hud, store, track } = this.parts;
    const tuned = this.tuned();
    this.logRunEnded('finished');
    // A tuned car's time is never a best, wherever records are kept (decision 23), nor is a
    // time with the car thrown by the dev menu.
    const newBest = !tuned && isNewBest(time, this.best?.timeSeconds ?? null);
    if (newBest) {
      const best = { timeSeconds: time, segments: this.runSegments };
      this.setBest(best);
      hud.showBest(time);
      if (!this.shared) void store.saveBest(track.key, best);
    }
    hud.showFinish(time, newBest, tuned);
    if (this.shared) {
      // Free the mouse pointer, so the name button on the finish message can be clicked.
      document.exitPointerLock?.();
      void this.sendFinish(this.shared, time, newBest);
      this.askNameAfterFirstFinish(this.shared);
    }
  }

  /** Logs the run as it ends, if it is one to log (see `endedRunLog`), with shared records only. */
  private logRunEnded(ending: RunEnding, pageClosing = false): void {
    const shared = this.shared;
    if (!shared) return;
    const log = endedRunLog(this.run, ending, this.tuned());
    if (log) shared.client.logRun(shared.track, log, pageClosing);
  }

  /** True when the car is tuned, or was thrown by the dev menu this run. */
  private tuned(): boolean {
    return this.parts.carTuned() || this.thrown;
  }

  /** After a player's first finish, asks for their name once, unless they have chosen one. */
  private askNameAfterFirstFinish(shared: SharedRecords): void {
    if (!shared.player || shared.player.chosenName || localStorage.getItem(NAME_ASKED_KEY)) return;
    localStorage.setItem(NAME_ASKED_KEY, '1');
    this.editName(true);
  }

  /** Opens the name dialog. With `firstTime`, its way out is "Skip" rather than "Cancel". */
  editName(firstTime = false): void {
    const shared = this.shared;
    if (!shared || this.namingOpen) return;
    const { controls, hud } = this.parts;
    this.namingOpen = true;
    const wasActive = controls.active;
    controls.active = false;
    document.exitPointerLock?.();
    openNameDialog({
      name: shared.player?.name ?? '',
      firstTime,
      save: async (name) => {
        try {
          const player = await shared.client.rename(name);
          if (!player) return TEXTS.nameRefused;
          shared.player = player;
          hud.showPlayerName(player.name);
          void shared.refreshBoard().then((view) => this.showShared(view));
          return null;
        } catch {
          return TEXTS.nameFailed;
        }
      },
      onClose: () => {
        this.namingOpen = false;
        controls.active = wasActive;
      },
    });
  }

  /** Sends a finished run's marks, and the run itself if it is a new best, then shows the board. */
  private async sendFinish(shared: SharedRecords, time: number, newBest: boolean): Promise<void> {
    try {
      void shared.outbox.endRun();
      if (newBest) await shared.submitRun(time, this.runSegments);
      this.showShared(await shared.refreshBoard());
    } catch {
      // The server is unreachable for now: play carries on, and the marks are sent later.
    }
  }

  /** After a restart: sends the last run's marks and shows what others have done meanwhile. */
  private async refreshShared(): Promise<void> {
    try {
      this.showShared(await this.shared!.refresh());
    } catch {
      // The server is unreachable for now: play carries on with what is shown.
    }
  }

  /** Shows the shared picture's changed tiles, the board and the record line. */
  private showShared(view: Partial<SharedView>): void {
    const { allMarks, hud } = this.parts;
    for (const tile of view.tiles ?? []) allMarks.setTile(tile.index, tile.pixels);
    if (view.board) {
      hud.showBoard(view.board);
      const holdsRecord = view.board.top[0]?.you ?? false;
      if (holdsRecord !== this.holdsRecord) {
        this.holdsRecord = holdsRecord;
        this.drawBest();
      }
    }
    if (view.recordLine !== undefined) {
      this.recordLine = view.recordLine;
      this.drawRecordLine();
    }
  }

  /** Draws the record and best lines again, after their colours or opacities are tuned. */
  redrawLines(): void {
    this.drawRecordLine();
    this.drawBest();
  }

  /** Draws the record run's line, or clears it when there is none. */
  private drawRecordLine(): void {
    this.drawLine(this.parts.recordMarks, this.recordLine, MARKS_CONFIG.recordLine);
  }

  private setBest(best: BestRun | null): void {
    this.best = best;
    this.drawBest();
  }

  /** Draws the player's own best line: in the record's style when it is the record. */
  private drawBest(): void {
    const style = ownLineStyle(this.holdsRecord, {
      record: MARKS_CONFIG.recordLine,
      best: MARKS_CONFIG.bestLine,
    });
    this.drawLine(this.parts.bestMarks, this.best?.segments ?? null, style);
  }

  private drawLine(layer: MarkLayer, segments: MarkSegment[] | null, style: LineStyle): void {
    layer.clear();
    for (const segment of segments ?? []) {
      layer.draw(segment, style.colour, lineAlpha(style, segment, SURFACE_CONFIG));
    }
  }

  private scheduleSave(delaySeconds: number): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.saveMarks(), delaySeconds * 1000);
  }

  private async saveMarks(): Promise<void> {
    const { allMarks, store, track } = this.parts;
    const tiles = await allMarks.takeUnsaved();
    for (const [index, blob] of tiles) await store.saveMarkTile(track.key, index, blob);
  }

  private settings(): RunSettings {
    return {
      car: CAR_CONFIG,
      surfaces: SURFACE_CONFIG,
      countdownSeconds: RUN_CONFIG.countdownSeconds,
    };
  }
}
