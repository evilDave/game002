import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { API_BASE } from '../shared/protocol';
import { adminSession } from './admin/session';
import { RENDERING_CONFIG } from './config/rendering';
import { DEV_MENU_ACCESS, DevGate } from './dev/devAccess';
import { createDevMenu } from './dev/devMenu';
import { applySavedDevSettings, hasSavedDevSettings } from './dev/devSettings';
import { devTrack } from './dev/devTrack';
import { FrameRateReadout } from './dev/frameRateReadout';
import { HandlingReadout } from './dev/handlingReadout';
import { SoundOut } from './audio/soundOut';
import { isCarTuned } from './dev/tunables';
import { CREW_SECTION, LINES_SECTION } from './dev/tunables';
import { Game } from './game';
import { Hud } from './hud/hud';
import { createMuteButton } from './hud/muteButton';
import { Controls } from './input/controls';
import { LookControls } from './input/lookControls';
import { PageZoomGuard } from './input/pageZoom';
import { chosenStage, playerStages, stepStage } from './level/stageChoice';
import { TRACKS, type TrackEntry } from './level/tracks';
import { CarView } from './render/carView';
import { EffectsView } from './render/effectsView';
import { FollowCamera } from './render/followCamera';
import { createStageView } from './render/stageView';
import type { Track } from './rules/track';
import { BrowserRecordStore } from './storage/browserRecords';
import { playerKey } from './storage/player';
import { ServerClient } from './storage/serverClient';
import { SharedRecords } from './storage/sharedRecords';

// Signed in as admin (at the admin page), the browser has the dev menu. Its kept settings go into
// the config objects first, before anything is built from them. The question waits only where
// this browser keeps dev settings; otherwise the game starts and the answer follows.
const devGate = new DevGate(DEV_MENU_ACCESS, adminSession(API_BASE));
if (hasSavedDevSettings() && (await devGate.check())) applySavedDevSettings();

const pageZoom = new PageZoomGuard();
const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(...RENDERING_CONFIG.clearColor);
scene.skipPointerMovePicking = true;
applyResolution();

/** Draws at the configured share of the device's pixels. */
function applyResolution(): void {
  const share = RENDERING_CONFIG.resolutionShare;
  engine.setHardwareScalingLevel(1 / (window.devicePixelRatio * share));
  engine.resize();
}

const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
sky.intensity = RENDERING_CONFIG.skyLightIntensity;
const sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.5), scene);
sun.intensity = RENDERING_CONFIG.sunIntensity;

/** The stage chosen in the foyer, remembered between visits. */
const STAGE_KEY = 'game002.stage';
// The dev menu's test bend, when chosen, is the only stage; otherwise the players' stages.
const testTrack = await devTrack(devGate);
const stages = testTrack ? [testTrack] : playerStages(TRACKS);
let stage = createStageView(scene, chosenStage(stages, localStorage.getItem(STAGE_KEY)));

const browserStore = new BrowserRecordStore();
const hud = new Hud();
const controls = new Controls(canvas, pageZoom);

/**
 * The page's sound, and its mute. Browsers let sound start only from a click, tap or key, so it
 * waits for one.
 */
const sound = new SoundOut();
createMuteButton(sound);
controls.onMute = () => (sound.muted = !sound.muted);
for (const type of ['pointerdown', 'keydown']) {
  window.addEventListener(type, () => sound.start(), { once: true, capture: true });
}

const game = new Game({
  stage,
  hud,
  controls,
  carView: new CarView(scene),
  effects: new EffectsView(scene),
  camera: new FollowCamera(scene, engine),
  look: new LookControls(canvas, stage.track),
  audio: () => sound.start(),
  store: browserStore,
  carTuned: isCarTuned,
});
hud.onEditName = () => game.editName();
hud.showStage(stage.entry.name, stages.length > 1);
hud.onStageStep = (step) => chooseStage(step);
controls.onStageStep = (step) => chooseStage(step);
/** The records server, or null when it does not answer at start. */
const connecting = ServerClient.connect(playerKey());
void loadRecords(stage.track);

/** A stage chosen in the foyer and still to be put in place, or null. */
let wanted: TrackEntry | null = null;

/**
 * In the foyer, chooses the previous or next stage. Its name shows at once, with the Race button
 * loading, and the stage itself follows (see `putWantedStage`). Choosing again before it is in
 * place moves on from the one chosen, and only the last is built.
 */
function chooseStage(step: 1 | -1): void {
  if (game.racing || stages.length < 2) return;
  const entry = stepStage(stages, (wanted ?? stage.entry).id, step);
  localStorage.setItem(STAGE_KEY, entry.id);
  hud.showStage(entry.name, true);
  const building = wanted !== null;
  wanted = entry;
  if (building) return;
  game.loadingStage = true;
  hud.showStageLoading(true);
  void putWantedStage();
}

/**
 * Puts the chosen stage in place of this one, without reloading: the stage left keeps its marks,
 * and the new one's records are loaded. Painting a stage's ground holds up the page for a moment,
 * so the loading sign is given two frames to show first.
 */
async function putWantedStage(): Promise<void> {
  await nextFrame();
  await nextFrame();
  const entry = wanted!;
  wanted = null;
  if (entry.id !== stage.entry.id) {
    const left = stage;
    stage = createStageView(scene, entry);
    if (!marksShown) showMarks(false);
    void game.setStage(stage).finally(() => left.dispose());
    void loadRecords(stage.track);
  }
  game.loadingStage = false;
  hud.showStageLoading(false);
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/** Whether the dev menu shows the tyre marks, which carries over to a stage chosen later. */
let marksShown = true;

function showMarks(visible: boolean): void {
  marksShown = visible;
  for (const layer of [stage.allMarks, stage.bestMarks, stage.recordMarks]) layer.visible = visible;
}

/**
 * Plays with the shared records when the records server answers, and with the records kept in
 * the browser otherwise (for example on GitHub Pages, or with no connection).
 */
async function loadRecords(track: Track): Promise<void> {
  const client = await connecting;
  if (!client) {
    await game.loadRecords();
    return;
  }
  try {
    await sendBrowserBestOnce(client, track);
    await game.loadShared(new SharedRecords(client, track.key));
  } catch (error) {
    console.warn('Shared records could not be loaded; playing with the browser’s', error);
    if (game.stage.track === track) await game.loadRecords();
  }
}

/** A best kept in the browser before records were shared is sent to the server, once. */
async function sendBrowserBestOnce(client: ServerClient, track: Track): Promise<void> {
  const sentKey = `game002.sentBrowserBest.${track.key}`;
  if (localStorage.getItem(sentKey)) return;
  const best = await browserStore.loadBest(track.key);
  if (best) {
    await client
      .submitRun(track.key, best.timeSeconds, best.segments, best.splits)
      .catch(() => undefined);
  }
  localStorage.setItem(sentKey, '1');
}

// The dev menu, and the foyer's Dev and Admin buttons, only for a browser signed in as admin.
const readout = DEV_MENU_ACCESS !== 'off' ? new HandlingReadout() : null;
const frameRate = DEV_MENU_ACCESS !== 'off' ? new FrameRateReadout(engine, scene) : null;
void devGate.check().then((admin) => {
  if (!admin || !readout || !frameRate) return;
  const devMenu = createDevMenu({
    clearRecords: () => game.clearRecords(),
    runCrew: () => game.runCrewNow(),
    throwCar: (where) => game.throwCar(where),
    showReadout: (visible) => readout.show(visible),
    showFrameRate: (visible) => frameRate.show(visible),
    setResolution: (share) => {
      RENDERING_CONFIG.resolutionShare = share;
      applyResolution();
    },
    showMarks,
    onTuned: (tunable) => {
      if (tunable.section === LINES_SECTION) game.redrawLines();
      if (tunable.section === CREW_SECTION) stage.kerbs.build();
    },
    onOpenChange: (open) => {
      controls.active = !open && game.racing;
      if (open) controls.showCursor();
      else if (controls.active) controls.hideCursor();
    },
  });
  hud.showAdminButtons(() => devMenu.toggle());
});

engine.runRenderLoop(() => {
  const frameStart = performance.now();
  game.frame(engine.getDeltaTime() / 1000);
  sound.update();
  if (readout) {
    const { car, axles } = game.handling();
    readout.update(car, axles, pageZoom.readout());
  }
  scene.render();
  frameRate?.update(engine.getDeltaTime(), performance.now() - frameStart);
});

window.addEventListener('resize', () => {
  engine.resize();
});

// For testing in the browser's console during development only.
if (import.meta.env.DEV) Object.assign(window, { game002: { scene, engine, game } });
