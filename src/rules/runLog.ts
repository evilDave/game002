import type { RunEnding, RunLogRequest } from '../../shared/protocol';
import type { RunState } from './run';

/**
 * What to log about a run as it ends, or null when there is nothing to log: a run is logged once,
 * if it reached "go". The finish logs it, so a restart or the page closing after the finish logs
 * nothing more; a restart during the countdown was never a run.
 */
export function endedRunLog(
  run: RunState,
  ending: RunEnding,
  tuned: boolean,
): RunLogRequest | null {
  if (run.phase === 'countdown') return null;
  if (ending === 'finished') {
    if (run.finishTime === null) return null;
    return { ending, elapsedSeconds: run.finishTime, gatesCleared: run.nextGate, tuned };
  }
  if (run.phase === 'finished') return null;
  return { ending, elapsedSeconds: run.elapsed, gatesCleared: run.nextGate, tuned };
}
