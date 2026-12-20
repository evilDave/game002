// Looks for the fastest line through a stage, and keeps the best found in tools/racer/lines/.
//
//   npm run racer -- <stage> [--iterations <tries>] [--searches <count>] [--seed <n>] [--fresh]
//
// Several searches run at once, each in its own process, carrying on from the stage's saved line
// if it has one (unless --fresh). It prints their progress every few seconds, saves each new best
// as it is found, and ends with the predicted time. Stop it at any time: the best so far is saved.

import { fork, type ChildProcess } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomSeed } from '../../src/random';
import { bestLineFile, readBestLine, writeBestLine } from './bestLine';
import { RACER_CONFIG } from './config';
import type { Solution } from './line';
import { predictedTime, scoreSolution, type Score } from './search';
import type { SearchReport, SearchTask } from './searchProcess';
import { loadStage, stageIds } from './stage';

const USAGE =
  'Usage: npm run racer -- <stage> [--iterations <tries>] [--searches <count>] [--seed <n>] [--fresh]';

interface Options {
  stageId: string;
  iterations: number;
  searches: number;
  seed: number;
  fresh: boolean;
}

function parseOptions(args: string[]): Options {
  const s = RACER_CONFIG.search;
  const options: Options = {
    stageId: '',
    iterations: s.iterations,
    searches: Math.min(s.searches, Math.max(1, availableParallelism() - 1)),
    seed: randomSeed(),
    fresh: false,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const number = () => {
      const value = Number(args[++i]);
      if (!Number.isFinite(value) || value <= 0)
        throw new Error(`${arg} needs a number.\n${USAGE}`);
      return value;
    };
    if (arg === '--iterations') options.iterations = Math.floor(number());
    else if (arg === '--searches') options.searches = Math.floor(number());
    else if (arg === '--seed') options.seed = Math.floor(number());
    else if (arg === '--fresh') options.fresh = true;
    else if (!arg.startsWith('--') && !options.stageId) options.stageId = arg;
    else throw new Error(`Unknown option ${arg}.\n${USAGE}`);
  }
  if (!options.stageId) throw new Error(`Which stage? One of: ${stageIds().join(', ')}.\n${USAGE}`);
  return options;
}

const seconds = (t: number | null) => (t === null ? 'DNF' : `${t.toFixed(2)} s`);
const timingName = ({ fps, jitter }: { fps: number; jitter: number }) =>
  jitter ? `${fps} fps ±${Math.round(jitter * 100)}%` : `${fps} fps`;

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`;
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const stage = loadStage(options.stageId);
  console.log(
    `Stage "${stage.id}" (track ${stage.track.key}): ${options.searches} searches of ` +
      `${options.iterations} tries, seed ${options.seed}.`,
  );

  // The saved line, if usable, is the one to beat, even when starting afresh.
  let best: { solution: Solution; score: Score } | null = null;
  const saved = readBestLine(stage);
  if (saved.file) {
    best = { solution: saved.file.solution, score: scoreSolution(stage, saved.file.solution) };
    console.log(
      `The saved line: ${seconds(best.score.score)} now ` +
        `(${seconds(saved.file.timeS)} when saved, ${saved.file.saved}).`,
    );
  } else {
    console.log(`No saved line to carry on from: ${saved.reason}.`);
  }
  const starts: SearchTask['start'][] = [];
  if (best && !options.fresh) {
    for (let i = 0; i < options.searches; i++) starts.push({ solution: best.solution });
  } else {
    console.log('Starting from smoothed lines.');
    const shapes = RACER_CONFIG.startingLines.shapes;
    for (let i = 0; i < options.searches; i++) starts.push({ shape: shapes[i % shapes.length] });
  }
  const savedScore = best?.score.score ?? Infinity;

  // Saves run one after another, so a slow one is never overtaken by an older best.
  let saving = Promise.resolve();
  let savedPath = '';
  const save = (solution: Solution, score: Score) => {
    saving = saving.then(async () => {
      savedPath = await writeBestLine(bestLineFile(stage, solution, score, new Date()));
    });
  };

  const latest: (Score | null)[] = starts.map(() => null);
  const tries: number[] = starts.map(() => 0);
  const began = Date.now();
  const status = () => {
    const each = latest.map((s) => (s ? s.score.toFixed(2) : ' ... ')).join(' ');
    const total = tries.reduce((a, b) => a + b, 0);
    console.log(
      `${clock(Date.now() - began)}  tries ${total}/${options.iterations * starts.length}  ` +
        `searches: ${each}  best ${best ? seconds(best.score.score) : '-'}`,
    );
  };
  const timer = setInterval(status, RACER_CONFIG.search.printEverySeconds * 1000);

  const children: ChildProcess[] = [];
  const stop = () => {
    for (const child of children) child.kill();
  };
  process.once('SIGINT', () => {
    clearInterval(timer);
    stop();
    console.log('\nStopped.');
    void saving.then(() => {
      if (savedPath)
        console.log(`Best so far, ${seconds(best!.score.score)}, saved to ${savedPath}.`);
      process.exit(130);
    });
  });

  const worker = fileURLToPath(new URL('./searchProcess.ts', import.meta.url));
  await Promise.all(
    starts.map(
      (start, i) =>
        new Promise<void>((resolve, reject) => {
          const child = fork(worker, [], { execArgv: ['--import', 'tsx'] });
          children.push(child);
          child.on('message', (report: SearchReport) => {
            if (report.kind === 'done') return;
            latest[i] = report.score;
            tries[i] = report.iteration;
            if (report.solution && (!best || report.score.score < best.score.score)) {
              best = { solution: report.solution, score: report.score };
              save(report.solution, report.score);
            }
          });
          child.on('exit', (code, signal) =>
            code === 0 || signal
              ? resolve()
              : reject(new Error(`Search ${i + 1} stopped (${code}).`)),
          );
          const task: SearchTask = {
            stageId: stage.id,
            start,
            seed: options.seed + i * 7919,
            iterations: options.iterations,
          };
          child.send(task);
        }),
    ),
  );
  clearInterval(timer);
  status();
  await saving;

  if (!best) throw new Error('No search reported a line.');
  const final: { solution: Solution; score: Score } = best;
  const times = RACER_CONFIG.timings
    .map((t, i) => `${timingName(t)} ${seconds(final.score.timesS[i])}`)
    .join(', ');
  const predicted = seconds(predictedTime(final.score));
  if (final.score.score < savedScore) {
    console.log(`\nPredicted time ${predicted} (${times}).`);
    console.log(`Saved to ${savedPath}.`);
  } else {
    console.log(
      `\nNo faster line found: the saved line stands, predicted ${predicted} (${times}).`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
