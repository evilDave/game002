// Dev settings first: they write saved tuning into the config objects before anything reads them.
import './dev/devSettings';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { MARKS_CONFIG } from './config/marks';
import { RENDERING_CONFIG } from './config/rendering';
import { TRACK_CONFIG } from './config/track';
import { createDevMenu } from './dev/devMenu';
import { Game } from './game';
import { Hud } from './hud/hud';
import { Controls } from './input/controls';
import { parseTrack } from './level/parseTrack';
import { TRACKS } from './level/tracks';
import { CarView } from './render/carView';
import { FollowCamera } from './render/followCamera';
import { GatesView } from './render/gatesView';
import { createGroundView } from './render/groundView';
import { MarkLayer } from './render/markLayer';
import { buildTrack } from './rules/track';
import { BrowserRecordStore } from './storage/browserRecords';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(...RENDERING_CONFIG.clearColor);
scene.skipPointerMovePicking = true;

const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
sky.intensity = RENDERING_CONFIG.skyLightIntensity;
const sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.5), scene);
sun.intensity = RENDERING_CONFIG.sunIntensity;

const track = buildTrack(parseTrack(TRACKS[0].text), TRACK_CONFIG);
createGroundView(scene, track);
const layerOptions = {
  widthM: track.widthM,
  heightM: track.heightM,
  pixelsPerMetre: MARKS_CONFIG.pixelsPerMetre,
  tileSizePx: MARKS_CONFIG.tileSizePx,
  tyreWidthM: MARKS_CONFIG.tyreWidthM,
};
const allMarks = new MarkLayer(scene, {
  ...layerOptions,
  name: 'all-marks',
  heightAboveGroundM: 0.02,
});
const bestMarks = new MarkLayer(scene, {
  ...layerOptions,
  name: 'best-marks',
  heightAboveGroundM: 0.04,
});

const hud = new Hud();
const controls = new Controls(canvas);
const game = new Game({
  track,
  hud,
  controls,
  carView: new CarView(scene),
  gatesView: new GatesView(scene, track),
  camera: new FollowCamera(scene, engine),
  allMarks,
  bestMarks,
  store: new BrowserRecordStore(),
});
void game.loadRecords();

let audio: AudioContext | null = null;
hud.startScreen.addEventListener('click', () => {
  audio ??= new AudioContext();
  void audio.resume();
  hud.startScreen.classList.add('hidden');
  controls.active = true;
  controls.lockPointer();
  game.begin(audio);
});

createDevMenu(hud.title, {
  clearRecords: () => game.clearRecords(),
  onOpenChange: (open) => {
    controls.active = !open && hud.startScreen.classList.contains('hidden');
    if (open) document.exitPointerLock?.();
  },
});

engine.runRenderLoop(() => {
  game.frame(engine.getDeltaTime() / 1000);
  scene.render();
});

window.addEventListener('resize', () => {
  engine.resize();
});

// For testing in the browser's console during development only.
if (import.meta.env.DEV) Object.assign(window, { game002: { scene, engine, game, track } });
