// The bot in the page: drives the running game by pressing its keys, along a stage's best line.
// Served by tools/racer/serve.ts; in the page's console:
//
//   const racer = await import('http://127.0.0.1:<port>/browser/racer.js');
//   const run = await racer.drive('first');   // then watch run.status
//
// It reads the car from Babylon's scene after each frame (the scene's before-render callbacks run
// right after `Game.frame`), keeps its own copy of the steering and the physics steps the game
// works out from the keys, and presses keys for the next frame.

import { makeDriver, type Keys } from '../driver';
import { findEngineStore, pageScripts, type NodeLike, type SceneLike } from './engineStore';
import { keySteering, physicsSteps } from './mirror';
import type { RacerPayload } from './payload';

/** How far the car may be from the line's start once the run is reset, metres. */
const START_TOLERANCE_M = 3;
/** Longest a drive goes on before the bot gives up, seconds after the start signal. */
const MAX_DRIVE_S = 90;
/** Points from the end of the line at which the bot lets go of the keys. */
const END_POINTS = 3;
/** Frames the page's frame rate is measured over before a drive, frames. */
const RATE_CHECK_FRAMES = 60;
/**
 * Least frame rate a drive starts at, frames per second. The line was tried at 60 frames a second
 * and up; a window the browser slows (hidden behind others) runs far slower and drives off the line.
 */
const MIN_FPS = 50;
/** A frame longer than this counts as slow, seconds. */
const SLOW_FRAME_S = 1 / 30;

export type DriveStatus = 'starting' | 'countdown' | 'driving' | 'done' | 'stopped' | 'failed';

export interface DriveState {
  status: DriveStatus;
  /** Why the drive failed, if it did. */
  error: string | null;
  /** The predicted time of the line being driven, seconds. */
  predictedS: number;
  /** Frames since the start longer than 1/30 s, which the line was not tried at. */
  slowFrames: number;
  /** After each frame from the start: seconds since the start signal, x, y and speed. */
  trace: [number, number, number, number][];
  /** Lets go of every key and stops driving. */
  stop(): void;
}

/** Fetches the stage's line from the racer's server and drives it, starting a run at once. */
export async function drive(stageId: string): Promise<DriveState> {
  const address = new URL(`../lines/${encodeURIComponent(stageId)}.json`, import.meta.url);
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${address}: ${response.status} ${await response.text()}`);
  const payload = (await response.json()) as RacerPayload;
  const store = await findEngineStore(pageScripts());
  const scene = store?.LastCreatedScene;
  if (!scene) throw new Error('Found no Babylon.js scene in this page.');
  const car = scene.transformNodes.find((node) => node.name === 'car');
  if (!car) throw new Error('Found no car in the scene.');
  const fps = await frameRate(scene);
  if (fps < MIN_FPS) {
    throw new Error(
      `The page runs at ${fps.toFixed(0)} frames a second, under ${MIN_FPS}: bring the game's window to the front, uncovered.`,
    );
  }
  return driveIn(scene, car, payload);
}

/** The page's frame rate now, frames per second, measured over a second or so. */
function frameRate(scene: SceneLike): Promise<number> {
  return new Promise((resolve) => {
    let frames = 0;
    const began = performance.now();
    const observer = scene.onBeforeRenderObservable.add(() => {
      if (++frames < RATE_CHECK_FRAMES) return;
      scene.onBeforeRenderObservable.remove(observer);
      resolve((frames * 1000) / (performance.now() - began));
    });
  });
}

function driveIn(scene: SceneLike, car: NodeLike, payload: RacerPayload): DriveState {
  const { game, line } = payload;
  const engine = scene.getEngine();
  const driver = makeDriver(line, payload.bot, game.wheelbaseM);
  const codes: Record<keyof Keys, string> = {
    accelerate: game.keys.accelerate,
    brake: game.keys.brake,
    left: game.keys.left,
    right: game.keys.right,
    handbrake: game.keys.handbrake,
  };
  const held = new Map<string, boolean>();
  const press = (code: string, down: boolean) => {
    if ((held.get(code) ?? false) === down) return;
    held.set(code, down);
    window.dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }),
    );
  };
  // The game lets go of every key when the window loses focus; so does the bot's record of them,
  // so it presses them again on the next frame, and its copy of the steering stays in step.
  const letGo = () => held.clear();
  window.addEventListener('blur', letGo);
  const tap = (code: string) => {
    press(code, true);
    press(code, false);
  };

  let keySteer = 0;
  let accumulator = 0;
  let steps = 0;
  let frames = 0;
  let previous: {
    x: number;
    y: number;
    heading: number;
    vx: number;
    vy: number;
    yaw: number;
  } | null = null;
  const startSteps = Math.round(
    (game.countdownSeconds - game.keysBeforeStartS) * game.physicsStepsPerSecond,
  );

  const state: DriveState = {
    status: 'starting',
    error: null,
    predictedS: payload.timeS,
    slowFrames: 0,
    trace: [],
    stop: () => finish('stopped'),
  };
  const finish = (status: DriveStatus, error: string | null = null) => {
    if (state.status === 'done' || state.status === 'stopped' || state.status === 'failed') return;
    for (const code of Object.values(codes)) press(code, false);
    scene.onBeforeRenderObservable.remove(observer);
    window.removeEventListener('blur', letGo);
    state.status = status;
    state.error = error;
  };

  const observer = scene.onBeforeRenderObservable.add(() => {
    frames++;
    if (frames === 1) {
      // From the foyer (the car put away) a race starts; in a race, it starts again. Either way
      // the game resets its physics clock now, so the copy here starts in step with it.
      tap(car.isEnabled() ? game.keys.restart : game.keys.race);
      state.status = 'countdown';
      return;
    }
    const x = car.position.x;
    const y = car.position.z;
    const heading = Math.PI / 2 - car.rotation.y;
    if (frames === 2 && !car.isEnabled()) {
      finish('failed', 'The race did not start (is a dialog open, or the stage still loading?).');
      return;
    }
    if (frames === 2 && Math.hypot(x - game.start.x, y - game.start.y) > START_TOLERANCE_M) {
      finish('failed', `The car is not on stage "${payload.stage}"'s start line.`);
      return;
    }

    const dt = Math.min(engine.getDeltaTime() / 1000, game.maxFrameSeconds);
    keySteer = keySteering(
      keySteer,
      held.get(codes.left) ?? false,
      held.get(codes.right) ?? false,
      dt,
      game,
    );
    const physics = physicsSteps(accumulator, dt, game.physicsStepsPerSecond);
    accumulator = physics.accumulator;
    steps += physics.steps;

    let vx = previous?.vx ?? 0;
    let vy = previous?.vy ?? 0;
    let yaw = previous?.yaw ?? 0;
    if (physics.steps > 0) {
      if (previous) {
        const seconds = physics.steps / game.physicsStepsPerSecond;
        vx = (x - previous.x) / seconds;
        vy = (y - previous.y) / seconds;
        yaw = (heading - previous.heading) / seconds;
      }
      previous = { x, y, heading, vx, vy, yaw };
    }
    if (steps < startSteps) return;

    state.status = 'driving';
    if (dt > SLOW_FRAME_S) state.slowFrames++;
    const forward = vx * Math.cos(heading) + vy * Math.sin(heading);
    const maxAngle = game.maxSteerAngleRad / (1 + Math.abs(forward) / game.steerHalvingSpeedMps);
    const keys = driver.decide({ x, y, heading, vx, vy, yaw, keySteer, maxAngle });
    for (const action of Object.keys(codes) as (keyof Keys)[]) press(codes[action], keys[action]);
    const sinceStart = steps / game.physicsStepsPerSecond - game.countdownSeconds;
    state.trace.push([round(sinceStart), round(x), round(y), round(Math.hypot(vx, vy))]);
    if (driver.index >= line.x.length - END_POINTS) finish('done');
    else if (sinceStart > MAX_DRIVE_S) finish('failed', 'The bot ran out of time.');
  });
  return state;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
