// What the racer's server hands the page: the bot's modules, made into plain JavaScript, and a
// stage's line with the game settings the bot mirrors.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { CONTROLS_CONFIG } from '../../src/config/controls';
import { RUN_CONFIG } from '../../src/config/run';
import type { BestLineFile } from './bestLine';
import type { RacerPayload } from './browser/payload';
import { RACER_CONFIG } from './config';
import { buildLine } from './line';
import type { Stage } from './stage';

const RACER_DIR = dirname(fileURLToPath(import.meta.url));

/**
 * The modules the page may load, by the path they are served at. Only these, which import nothing
 * from the game, so the page loads no second copy of it.
 */
export const BROWSER_MODULES: Record<string, string> = {
  '/driver.js': 'driver.ts',
  '/browser/racer.js': 'browser/racer.ts',
  '/browser/engineStore.js': 'browser/engineStore.ts',
  '/browser/mirror.js': 'browser/mirror.ts',
};

/** A TypeScript module as JavaScript for the page, its relative imports given their `.js`. */
export function toBrowserModule(source: string): string {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  return outputText.replace(
    /(from\s+|import\s*\(\s*)(['"])(\.\.?\/[^'"]+?)(\.ts)?\2/g,
    '$1$2$3.js$2',
  );
}

/** The JavaScript served at `path`, or null if it is not one of the page's modules. */
export function browserModule(path: string): string | null {
  const file = BROWSER_MODULES[path];
  return file ? toBrowserModule(readFileSync(join(RACER_DIR, file), 'utf8')) : null;
}

/** What the page needs to drive a stage's best line. */
export function racerPayload(stage: Stage, best: BestLineFile): RacerPayload {
  const line = buildLine(stage, best.solution);
  const r = (values: number[]) => values.map((v) => Math.round(v * 1000) / 1000);
  const car = stage.settings.car;
  const keys = CONTROLS_CONFIG.keys;
  return {
    stage: stage.id,
    trackKey: stage.track.key,
    timeS: best.timeS,
    line: { x: r(line.x), y: r(line.y), s: r(line.s), v: r(line.v), hb: r(line.hb) },
    bot: best.solution.bot,
    game: {
      start: { x: stage.track.start.x, y: stage.track.start.y },
      wheelbaseM: car.cgToFrontAxleM + car.cgToRearAxleM,
      maxSteerAngleRad: car.maxSteerAngleRad,
      steerHalvingSpeedMps: car.steerHalvingSpeedMps,
      keySteerRatePerS: CONTROLS_CONFIG.keySteerRatePerS,
      keyReturnRatePerS: CONTROLS_CONFIG.keyReturnRatePerS,
      physicsStepsPerSecond: RUN_CONFIG.physicsStepsPerSecond,
      maxFrameSeconds: RUN_CONFIG.maxFrameSeconds,
      countdownSeconds: stage.settings.countdownSeconds,
      keysBeforeStartS: RACER_CONFIG.keysBeforeStartS,
      keys: {
        accelerate: keys.accelerate[0],
        brake: keys.brake[0],
        left: keys.left[0],
        right: keys.right[0],
        handbrake: keys.handbrake[0],
        race: keys.done[0],
        restart: keys.restart[0],
      },
    },
  };
}
