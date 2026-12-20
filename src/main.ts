import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { API_BASE } from '../shared/protocol';
import { SurfaceMap } from '../shared/surfaceMap';
import { adminSession } from './admin/session';
import { TRACK_CREW_CONFIG } from './config/crew';
import { GROUND_CONFIG } from './config/ground';
import { MARKS_CONFIG } from './config/marks';
import { RENDERING_CONFIG } from './config/rendering';
import { TRACK_CONFIG } from './config/track';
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
import { parseTrack } from './level/parseTrack';
import { CarView } from './render/carView';
import { createFenceView } from './render/fenceView';
import { EffectsView } from './render/effectsView';
import { FollowCamera } from './render/followCamera';
import { GatesView } from './render/gatesView';
import { KerbView } from './render/kerbView';
import { createGroundView } from './render/groundView';
import { MarkLayer } from './render/markLayer';
import { createGroundSampler, surfaceShares } from './rules/ground';
import { buildTrack } from './rules/track';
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

const track = buildTrack(parseTrack((await devTrack(devGate)).text), TRACK_CONFIG);
const layerOptions = {
  widthM: track.widthM,
  heightM: track.heightM,
  pixelsPerMetre: MARKS_CONFIG.pixelsPerMetre,
  tileSizePx: MARKS_CONFIG.tileSizePx,
  tyreWidthM: MARKS_CONFIG.tyreWidthM,
};
// Where the tarmac and gravel are, for the track crew: recorded as the ground is painted, or,
// should the ground's pixels not line up with the marks', worked out per tile when needed.
const ground = createGroundSampler(track, GROUND_CONFIG);
const surfaces = new SurfaceMap(layerOptions, (x, y) => surfaceShares(ground(x, y)));
createGroundView(scene, track, surfaces);
createFenceView(scene, track);
const allMarks = new MarkLayer(
  scene,
  { ...layerOptions, name: 'all-marks', heightAboveGroundM: 0.02 },
  { surfaces, settings: TRACK_CREW_CONFIG },
);
// The kerbs show above every run's marks, and under the best and record lines.
const kerbs = new KerbView(scene, track, 0.025);
// The player's own best goes under the record's line, which is the brighter of the two.
const bestMarks = new MarkLayer(scene, {
  ...layerOptions,
  name: 'best-marks',
  heightAboveGroundM: 0.03,
});
const recordMarks = new MarkLayer(scene, {
  ...layerOptions,
  name: 'record-marks',
  heightAboveGroundM: 0.04,
});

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
  track,
  hud,
  controls,
  carView: new CarView(scene),
  effects: new EffectsView(scene),
  gatesView: new GatesView(scene, track),
  camera: new FollowCamera(scene, engine),
  look: new LookControls(canvas, track),
  audio: () => sound.start(),
  allMarks,
  bestMarks,
  recordMarks,
  store: browserStore,
  carTuned: isCarTuned,
});
hud.onEditName = () => game.editName();
void loadRecords();

/**
 * Plays with the shared records when the records server answers, and with the records kept in
 * the browser otherwise (for example on GitHub Pages, or with no connection).
 */
async function loadRecords(): Promise<void> {
  const client = await ServerClient.connect(playerKey());
  if (!client) {
    await game.loadRecords();
    return;
  }
  try {
    await sendBrowserBestOnce(client);
    await game.loadShared(new SharedRecords(client, track.key));
  } catch (error) {
    console.warn('Shared records could not be loaded; playing with the browser’s', error);
    await game.loadRecords();
  }
}

/** A best kept in the browser before records were shared is sent to the server, once. */
async function sendBrowserBestOnce(client: ServerClient): Promise<void> {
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
    showMarks: (visible) => {
      for (const layer of [allMarks, bestMarks, recordMarks]) layer.visible = visible;
    },
    onTuned: (tunable) => {
      if (tunable.section === LINES_SECTION) game.redrawLines();
      if (tunable.section === CREW_SECTION) kerbs.build();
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
if (import.meta.env.DEV) Object.assign(window, { game002: { scene, engine, game, track } });
