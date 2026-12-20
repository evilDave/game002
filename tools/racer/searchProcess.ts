// One search, run in its own process by racer.ts so several run at once. It is sent its task once,
// and sends back its progress as it goes.

import { RACER_CONFIG } from './config';
import type { Solution } from './line';
import { search, startingSolution, type Score } from './search';
import { loadStage } from './stage';

/** What a search is asked to do. */
export interface SearchTask {
  stageId: string;
  /** Where to start: a solution, or a starting line of this shape. */
  start: { solution: Solution } | { shape: { corridorM: number; spanPoints: number } };
  seed: number;
  iterations: number;
}

/** What a search reports: its best so far, with the solution only when it changed; then that it is done. */
export type SearchReport =
  | { kind: 'progress'; iteration: number; score: Score; solution: Solution | null }
  | { kind: 'done' };

process.once('message', (task: SearchTask) => {
  const stage = loadStage(task.stageId);
  const start =
    'solution' in task.start
      ? task.start.solution
      : startingSolution(stage, task.start.shape.corridorM, task.start.shape.spanPoints);
  const send = (report: SearchReport) => process.send?.(report);
  search(
    stage,
    start,
    {
      iterations: task.iterations,
      seed: task.seed,
      reportEvery: RACER_CONFIG.search.reportEvery,
    },
    (p) =>
      send({
        kind: 'progress',
        iteration: p.iteration,
        score: p.score,
        solution: p.improved ? p.best : null,
      }),
  );
  send({ kind: 'done' });
  process.disconnect?.();
});
