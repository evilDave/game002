import { CarSound } from './audio/carSound';
import { CountdownBeep } from './audio/countdownBeep';
import { AUDIO_CONFIG } from './config/audio';
import { EFFECTS_CONFIG } from './config/effects';
import { CAR_CONFIG } from './config/car';
import { TRACK_CREW_CONFIG } from './config/crew';
import { GATES_CONFIG } from './config/gates';
import { MARKS_CONFIG } from './config/marks';
import { RUN_CONFIG } from './config/run';
import { SLIDE_TEST_CONFIG } from './config/slideTest';
import { SPLITS_CONFIG } from './config/splits';
import { SURFACE_CONFIG } from './config/surfaces';
import { RECENT_RUNS_CONFIG } from './config/recentRuns';
import { TEXTS } from './config/texts';
import { edgeArrow } from './hud/edgeArrow';
import type { Hud } from './hud/hud';
import { openNameDialog } from './hud/nameDialog';
import { addRecentRun } from './hud/recentRuns';
import type { Controls } from './input/controls';
import type { LookControls } from './input/lookControls';
import type { CarView } from './render/carView';
import type { EffectsView } from './render/effectsView';
import type { FollowCamera } from './render/followCamera';
import type { MarkLayer } from './render/markLayer';
import type { StageView } from './render/stageView';
import type { RecentRun, RunEnding, RunLogRequest } from '../shared/protocol';
import { lineAlpha, ownLineStyle, type LineStyle } from './rules/lines';
import type { CarInput, CarState, WheelState } from './rules/car';
import { engineAtIdle, soundMix, stepEngine, type EngineState } from './rules/carSound';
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
import { crewVisitsDue } from './rules/crew';
import { endedRunLog } from './rules/runLog';
import { emitEffects, newEffectEmitter, type EffectSpawn } from './rules/wheelEffects';
import { createRandom, randomSeed } from './random';
import { slideTestCar, type SlideTest } from './rules/slideTest';
import { addSplit, compareSplit, splitOpacity, splitsForGates } from './rules/splits';
import type { BestRun, RecordStore } from './storage/records';
import { recordSplits, type SharedRecords, type SharedView } from './storage/sharedRecords';

/** Set once the player has been asked for their name after a first finish. */
const NAME_ASKED_KEY = 'game002.nameAsked';

export interface GameParts {
  /** The stage on screen; `setStage` changes it. */
  stage: StageView;
  hud: Hud;
  controls: Controls;
  carView: CarView;
  /** Dust, smoke, stones and turf thrown up by the wheels. */
  effects: EffectsView;
  camera: FollowCamera;
  /** Looking around the stage in the foyer. */
  look: LookControls;
  /** The page's sound, made or woken up on the player's first click, tap or key. */
  audio: () => { context: AudioContext; destination: AudioNode };
  /** Records kept in the browser, used when there is no server. */
  store: RecordStore;
  /** Whether a dev-menu setting has changed the car, so that a finish is not a best. */
  carTuned: () => boolean;
}

/**
 * Runs the game: the foyer between races, and the time trial itself (countdown, driving, gates,
 * finish, marks and records).
 */
export class Game {
  /** In the foyer, looking around the stage, or in a race. The game opens in the foyer. */
  private mode: 'foyer' | 'race' = 'foyer';
  /** When the run finished, by `performance.now()`, or null before the finish. */
  private finishedAt: number | null = null;
  private run: RunState;
  private recorder: MarkRecorder = newMarkRecorder();
  /** Marks laid so far in this run, up to the finish. */
  private runSegments: MarkSegment[] = [];
  /** This run's time at each gate passed so far. */
  private runSplits: number[] = [];
  /** When the last split was shown, by `performance.now()`, or null while none shows. */
  private splitShownAt: number | null = null;
  private best: BestRun | null = null;
  private stepAccumulator = 0;
  private shownCountdown = 0;
  private beep: CountdownBeep | null = null;
  private carSound: CarSound | null = null;
  /** The imagined engine the car's sound follows (the handling has no gears). */
  private engine: EngineState = engineAtIdle(AUDIO_CONFIG.engine);
  /** The part-particles each wheel still owes, carried between physics steps. */
  private effectEmitter = newEffectEmitter();
  /** Particles to make this frame, from the physics steps since the last. */
  private spawns: EffectSpawn[] = [];
  private readonly effectRandom = createRandom(randomSeed());
  /** The wheels after the last physics step, for the tyre sounds. */
  private wheels: WheelState[] = [];
  private saveTimer: number | undefined;
  /** The records server's records for this track, or null when playing without the server. */
  private shared: SharedRecords | null = null;
  private namingOpen = false;
  /** The record run's line, when someone else holds the record. */
  private recordLine: MarkSegment[] | null = null;
  /** The record run's splits, when someone else holds the record and it has them. */
  private recordSplits: number[] | null = null;
  /** True when the player's own best is the record, so their line is drawn as the record's. */
  private holdsRecord = false;
  /** How the tyres used their grip in the last physics step, for the dev menu's readout. */
  private axles: RunStep['axles'] = null;
  /** True while a stage chosen in the foyer is being put in place: no race until it is. */
  loadingStage = false;
  /** True once the dev menu has thrown the car this run, so its time counts as a tuned car's. */
  private thrown = false;
  /** The player's latest runs on this track, newest first, shown in the foyer. */
  private recentRuns: RecentRun[] = [];

  constructor(private readonly parts: GameParts) {
    const { controls, hud, look, carView } = parts;
    this.run = startRun(parts.stage.track, this.settings());
    carView.update(this.run.car);
    carView.setVisible(false);
    parts.stage.gatesView.show(0);
    hud.showGates(0, parts.stage.track.gates.length);
    look.enabled = true;
    look.stage = parts.stage.track;
    look.showHome(parts.camera.startView(this.run.car));
    controls.onRestart = () => {
      if (this.mode === 'race') this.restart();
    };
    // Escape: from a race to the foyer, and in the foyer hides or shows its overlay.
    controls.onFoyer = () => {
      if (this.mode === 'race') this.toFoyer();
      else hud.toggleFoyerOverlay();
    };
    controls.onDone = () => this.done();
    hud.onRace = () => this.race();
    hud.onFinishTapped = () => {
      if (this.run.phase === 'finished') this.toFoyer();
    };
    window.addEventListener('pagehide', () => {
      this.logRunEnded('left', true);
      if (this.shared) this.shared.pageClosing();
      else void this.saveMarks();
    });
  }

  /** The stage on screen. */
  get stage(): StageView {
    return this.parts.stage;
  }

  /**
   * Puts another stage in place of this one, in the foyer, and shows its start line. Its records
   * are loaded next, with `loadRecords` or `loadShared`. Resolves once the marks of the stage
   * left are kept (saved in the browser, or on their way to the server), so its view can go.
   */
  async setStage(stage: StageView): Promise<void> {
    if (this.mode !== 'foyer') return;
    const { hud, look, camera } = this.parts;
    const left = this.parts.stage;
    const leftShared = this.shared;
    window.clearTimeout(this.saveTimer);
    this.parts.stage = stage;
    this.shared = null;
    this.best = null;
    this.recordLine = null;
    this.recordSplits = null;
    this.holdsRecord = false;
    hud.showBest(null);
    hud.showBoard({ top: [], you: null });
    this.showRecentRuns([]);
    this.resetRun();
    look.stage = stage.track;
    look.showHome(camera.startView(this.run.car));
    if (leftShared) {
      leftShared.stopHeartbeat();
      await leftShared.outbox.endRun().catch(() => undefined);
    } else {
      await this.saveMarks(left);
    }
  }

  /** Loads the marks and best run kept in the browser, for playing without the server. */
  async loadRecords(): Promise<void> {
    const { store, hud } = this.parts;
    const stage = this.parts.stage;
    const { track, allMarks } = stage;
    const [best, tiles, recent] = await Promise.all([
      store.loadBest(track.key),
      store.loadMarkTiles(track.key),
      store.loadRecentRuns(track.key),
    ]);
    // Another stage was chosen meanwhile.
    if (stage !== this.parts.stage) return;
    await allMarks.restore(tiles);
    await this.catchUpCrew();
    this.setBest(best);
    hud.showBest(best?.timeSeconds ?? null);
    this.showRecentRuns(recent);
  }

  /** Loads this track's shared records from the server, and keeps them from now on. */
  async loadShared(shared: SharedRecords): Promise<void> {
    const view = await shared.load();
    // Another stage was chosen meanwhile.
    if (shared.track !== this.parts.stage.track.key) return;
    this.shared = shared;
    this.parts.hud.showShared(true);
    this.parts.hud.showPlayerName(shared.player?.name ?? '');
    this.showShared(view);
    this.setBest(view.best);
    this.parts.hud.showBest(view.best?.timeSeconds ?? null);
    this.showRecentRuns(view.recent);
    // The player is here from the moment the game opens, in the foyer or racing.
    shared.startHeartbeat();
  }

  /** True in a race, false in the foyer. */
  get racing(): boolean {
    return this.mode === 'race';
  }

  /** Starts a race from the foyer. */
  race(): void {
    if (this.mode === 'race' || this.namingOpen || this.loadingStage) return;
    const { hud, controls, carView, look } = this.parts;
    const sound = this.parts.audio();
    this.beep ??= new CountdownBeep(sound.context, sound.destination);
    this.carSound ??= new CarSound(sound.context, sound.destination);
    this.mode = 'race';
    look.enabled = false;
    hud.showFoyer(false);
    carView.setVisible(true);
    controls.active = true;
    controls.hideCursor();
    this.resetRun();
  }

  /** Leaves the race for the foyer, sending its marks as a restart does. */
  toFoyer(): void {
    if (this.mode !== 'race') return;
    const { hud, controls, carView, look } = this.parts;
    this.endRun('left');
    this.resetRun();
    this.mode = 'foyer';
    controls.active = false;
    controls.showCursor();
    carView.setVisible(false);
    hud.showFoyer(true);
    look.enabled = true;
    look.showHome(this.parts.camera.startView(this.run.car));
  }

  /** Enter or Space: a race from the foyer, or back to the foyer from a finished race. */
  private done(): void {
    if (this.mode === 'foyer') {
      this.race();
      return;
    }
    const sinceFinish = this.finishedAt === null ? 0 : performance.now() - this.finishedAt;
    if (this.finishedAt !== null && sinceFinish >= RUN_CONFIG.finishKeysDelaySeconds * 1000) {
      this.toFoyer();
    }
  }

  restart(): void {
    const { controls } = this.parts;
    // The mouse arrow comes back at the finish (see `finish`); hide it again for the new run.
    if (controls.active) controls.hideCursor();
    this.endRun('restarted');
    this.resetRun();
  }

  /** Logs the run as it ends and sends its marks (with shared records) or saves them. */
  private endRun(ending: RunEnding): void {
    this.logRunEnded(ending);
    if (this.shared) void this.refreshShared();
    else this.scheduleSave(0);
  }

  /** Puts the car back on the start line for a new run, before its countdown. */
  private resetRun(): void {
    const { camera, hud, controls } = this.parts;
    const { track, gatesView } = this.parts.stage;
    this.run = startRun(track, this.settings());
    this.finishedAt = null;
    this.thrown = false;
    controls.startRun();
    this.recorder = newMarkRecorder();
    this.runSegments = [];
    this.runSplits = [];
    this.splitShownAt = null;
    hud.showSplits([]);
    this.effectEmitter = newEffectEmitter();
    this.spawns = [];
    this.parts.effects.clear();
    this.shownCountdown = 0;
    this.stepAccumulator = 0;
    camera.snap(this.run.car);
    gatesView.show(0);
    hud.showGates(0, track.gates.length);
    hud.hideMessage();
  }

  async clearRecords(): Promise<void> {
    const { store, hud } = this.parts;
    const { track, allMarks, bestMarks, recordMarks } = this.parts.stage;
    if (this.shared) await this.shared.clear();
    else await store.clear(track.key);
    allMarks.clear();
    bestMarks.clear();
    recordMarks.clear();
    this.best = null;
    this.recordLine = null;
    this.recordSplits = null;
    this.holdsRecord = false;
    hud.showBest(null);
    // The server keeps its run logs through a clear; the browser's go with the rest.
    if (!this.shared) this.showRecentRuns([]);
    if (this.shared) this.showShared(await this.shared.refreshBoard());
    if (this.mode === 'race') this.restart();
  }

  /**
   * Dev menu: the track crew visits now, on the local records server or the browser's picture.
   * Rejects if the server refuses (the deployed one always does).
   */
  async runCrewNow(): Promise<void> {
    if (this.shared) {
      this.showShared(await this.shared.runCrew());
      return;
    }
    this.parts.stage.allMarks.maintain(1);
    localStorage.setItem(this.crewVisitKey(), String(Date.now()));
    await this.saveMarks();
  }

  /** Where the browser keeps when the crew last visited its picture of this track. */
  private crewVisitKey(): string {
    return `game002.crewVisit.${this.parts.stage.track.key}`;
  }

  /**
   * The browser's picture catches up on the track crew's visits missed since the last one (one,
   * the first time), and is saved.
   */
  private async catchUpCrew(): Promise<void> {
    const kept = localStorage.getItem(this.crewVisitKey());
    const now = Date.now();
    const visits = crewVisitsDue(kept === null ? undefined : Number(kept), now, TRACK_CREW_CONFIG);
    if (visits === 0) return;
    this.parts.stage.allMarks.maintain(visits);
    localStorage.setItem(this.crewVisitKey(), String(now));
    await this.saveMarks();
  }

  /** Dev menu: throws the car into a slide test. False if there is no such ground near it. */
  throwCar(where: SlideTest['where']): boolean {
    const car = slideTestCar(this.run.car, this.parts.stage.track, CAR_CONFIG, {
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
    const { controls, carView, camera, look, hud } = this.parts;
    const { allMarks, bestMarks, track } = this.parts.stage;
    const racing = this.mode === 'race';
    const dt = Math.min(frameSeconds, RUN_CONFIG.maxFrameSeconds);
    const input = controls.read(dt);
    hud.showSteering(controls.steer);

    if (racing) {
      const step = 1 / RUN_CONFIG.physicsStepsPerSecond;
      this.stepAccumulator += dt;
      while (this.stepAccumulator >= step) {
        this.stepAccumulator -= step;
        this.physicsStep(input, step);
      }
    }

    const number = countdownNumber(this.run);
    if (racing && number !== this.shownCountdown) {
      if (number > 0) {
        hud.showCountdown(String(number));
        this.beep?.play('count');
      } else {
        hud.showCountdown(TEXTS.go);
        this.beep?.play('go');
      }
      this.shownCountdown = number;
    }

    this.playSound(input, dt);
    carView.update(this.run.car);
    this.parts.stage.gatesView.showBollards(this.run.bollards);
    this.parts.effects.show(this.spawns);
    this.spawns = [];
    if (racing) {
      camera.update(this.run.car, dt);
    } else {
      camera.showLook(look.update(dt));
    }
    allMarks.flush();
    bestMarks.flush();
    this.parts.stage.recordMarks.flush();
    hud.showTime(this.run.finishTime ?? this.run.elapsed);
    hud.showGates(this.run.nextGate, track.gates.length);
    if (this.splitShownAt !== null) {
      const age = (performance.now() - this.splitShownAt) / 1000;
      hud.fadeSplits(splitOpacity(age, SPLITS_CONFIG));
    }
    this.showGateArrow();
  }

  /**
   * The engine and tyres. The engine runs free in the countdown, where the throttle revs it, and
   * settles to idle after the finish while the handbrake stops the car.
   */
  private playSound(input: CarInput, dt: number): void {
    if (!this.carSound) return;
    // The car is put away in the foyer, so it is silent there, and idles again for the next race.
    if (this.mode !== 'race') {
      this.carSound.silence();
      this.engine = engineAtIdle(AUDIO_CONFIG.engine);
      return;
    }
    const { car, phase } = this.run;
    const throttle = phase === 'finished' ? false : car.reversing ? input.brake : input.accelerate;
    this.engine = stepEngine(
      this.engine,
      { speedMps: car.forwardSpeed, throttle, inGear: phase === 'running' },
      AUDIO_CONFIG.engine,
      dt,
    );
    const speed = Math.hypot(car.forwardSpeed, car.sideSpeed);
    this.carSound.play(soundMix(this.engine, throttle, speed, this.wheels, AUDIO_CONFIG));
  }

  /** Points to the next gate when it is off screen. */
  private showGateArrow(): void {
    const { camera, hud } = this.parts;
    const { track } = this.parts.stage;
    const gate = track.gates[this.run.nextGate];
    if (this.mode !== 'race' || !gate || this.run.phase === 'finished') {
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
    const { track, gatesView, allMarks } = this.parts.stage;
    const wasFinished = this.run.phase === 'finished';
    const step = stepRun(this.run, input, track, this.settings(), dt);
    this.run = step.run;
    this.axles = step.axles;
    this.wheels = step.wheels;
    const effects = emitEffects(
      this.effectEmitter,
      this.run.car,
      step.wheels,
      EFFECTS_CONFIG.kinds,
      this.parts.effects.rateShare(),
      dt,
      this.effectRandom,
    );
    this.effectEmitter = effects.emitter;
    for (const spawn of effects.spawns) this.spawns.push(spawn);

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
    if (step.clearedGate !== null && step.clearedAt !== null) {
      this.passedGate(step.clearedGate, step.clearedAt);
    }
    if (!wasFinished && this.run.phase === 'finished' && this.run.finishTime !== null) {
      this.finish(this.run.finishTime);
    }
  }

  /** Keeps the gate's split, and shows how it compares with the best and the record. */
  private passedGate(gate: number, time: number): void {
    this.runSplits = addSplit(this.runSplits, gate, time);
    const gates = this.parts.stage.track.gates.length;
    const shown = compareSplit(gate, time, {
      best: splitsForGates(this.best?.splits ?? null, gates),
      record: splitsForGates(this.recordSplits, gates),
      holdsRecord: this.holdsRecord,
    });
    if (shown.length === 0) return;
    this.parts.hud.showSplits(shown);
    this.splitShownAt = performance.now();
  }

  private finish(time: number): void {
    const { hud, store, controls } = this.parts;
    const { track } = this.parts.stage;
    const tuned = this.tuned();
    this.finishedAt = performance.now();
    // A tuned car's time is never a best, wherever records are kept (decision 23), nor is a
    // time with the car thrown by the dev menu.
    const newBest = !tuned && isNewBest(time, this.best?.timeSeconds ?? null);
    this.logRunEnded('finished', false, newBest);
    if (newBest) {
      const best = { timeSeconds: time, segments: this.runSegments, splits: this.runSplits };
      this.setBest(best);
      hud.showBest(time);
      if (!this.shared) void store.saveBest(track.key, best);
    }
    hud.showFinish(time, newBest, tuned);
    // Show the mouse arrow, so the finish message can be clicked to go to the foyer.
    controls.showCursor();
    if (this.shared) {
      void this.sendFinish(this.shared, time, newBest);
      this.askNameAfterFirstFinish(this.shared);
    }
  }

  /**
   * Logs the run as it ends, if it is one to log (see `endedRunLog`): to the server with shared
   * records, and into the player's recent runs either way.
   */
  private logRunEnded(ending: RunEnding, pageClosing = false, newBest = false): void {
    const log = endedRunLog(this.run, ending, this.tuned());
    if (!log) return;
    if (this.shared) this.shared.client.logRun(this.shared.track, log, pageClosing);
    this.addRecentRun(log, newBest);
  }

  /** Adds a run that has just ended to the recent runs: kept in the browser without the server. */
  private addRecentRun(log: RunLogRequest, newBest: boolean): void {
    const { store } = this.parts;
    const { track } = this.parts.stage;
    const run: RecentRun = {
      endedAt: Date.now(),
      ending: log.ending,
      timeSeconds: log.ending === 'finished' ? log.elapsedSeconds : null,
      gatesCleared: log.gatesCleared,
      gatesTotal: track.gates.length,
      tuned: log.tuned,
      newBest,
    };
    this.showRecentRuns(addRecentRun(this.recentRuns, run, RECENT_RUNS_CONFIG.shown));
    if (!this.shared) void store.saveRecentRuns(track.key, this.recentRuns);
  }

  private showRecentRuns(runs: RecentRun[]): void {
    this.recentRuns = runs;
    this.parts.hud.showRecentRuns(runs);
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
    controls.showCursor();
    openNameDialog({
      name: shared.player?.name ?? '',
      firstTime,
      save: async (name) => {
        try {
          const player = await shared.client.rename(name);
          if (!player) return TEXTS.nameRefused;
          shared.player = player;
          hud.showPlayerName(player.name);
          void shared.refreshBoard().then((view) => {
            if (shared === this.shared) this.showShared(view);
          });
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

  /** Sends a finished run's marks, and the run itself if it is a new best, then the board. */
  private async sendFinish(shared: SharedRecords, time: number, newBest: boolean): Promise<void> {
    try {
      void shared.outbox.endRun();
      if (newBest) await shared.submitRun(time, this.runSegments, this.runSplits);
      const view = await shared.refreshBoard();
      // Shown only if the player is still on the same stage.
      if (shared === this.shared) this.showShared(view);
    } catch {
      // The server is unreachable for now: play carries on, and the marks are sent later.
    }
  }

  /** After a run: sends its marks and shows what others have done meanwhile. */
  private async refreshShared(): Promise<void> {
    try {
      const shared = this.shared!;
      const view = await shared.refresh();
      // Shown only if the player is still on the same stage.
      if (shared === this.shared) this.showShared(view);
    } catch {
      // The server is unreachable for now: play carries on with what is shown.
    }
  }

  /** Shows the shared picture's changed tiles, the board and the record line. */
  private showShared(view: Partial<SharedView>): void {
    const { hud } = this.parts;
    const { allMarks } = this.parts.stage;
    if (view.wipe) allMarks.clear();
    for (const tile of view.tiles ?? []) allMarks.setTile(tile.index, tile.pixels);
    if (view.board) {
      hud.showBoard(view.board);
      this.recordSplits = recordSplits(view.board);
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
    this.drawLine(this.parts.stage.recordMarks, this.recordLine, MARKS_CONFIG.recordLine);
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
    this.drawLine(this.parts.stage.bestMarks, this.best?.segments ?? null, style);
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

  private async saveMarks(stage = this.parts.stage): Promise<void> {
    const { store } = this.parts;
    const { allMarks, track } = stage;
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
