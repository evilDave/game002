import { describe, expect, it } from 'vitest';
import type { RunState } from './run';
import { endedRunLog } from './runLog';

const car = {} as RunState['car'];
const run = (over: Partial<RunState>): RunState => ({
  phase: 'running',
  countdownRemaining: 0,
  elapsed: 20,
  nextGate: 3,
  finishTime: null,
  car,
  bollards: [],
  ...over,
});

describe('endedRunLog', () => {
  it('logs a run finished, with its finish time and gates', () => {
    expect(
      endedRunLog(
        run({ phase: 'finished', finishTime: 74.2, elapsed: 74.3, nextGate: 9 }),
        'finished',
        false,
      ),
    ).toEqual({ ending: 'finished', elapsedSeconds: 74.2, gatesCleared: 9, tuned: false });
  });

  it('logs a run restarted or left mid-way, with the time driven so far', () => {
    expect(endedRunLog(run({}), 'restarted', true)).toEqual({
      ending: 'restarted',
      elapsedSeconds: 20,
      gatesCleared: 3,
      tuned: true,
    });
    expect(endedRunLog(run({}), 'left', false)?.ending).toBe('left');
  });

  it('logs nothing for a run that never reached go', () => {
    expect(endedRunLog(run({ phase: 'countdown', elapsed: 0 }), 'restarted', false)).toBeNull();
    expect(endedRunLog(run({ phase: 'countdown', elapsed: 0 }), 'left', false)).toBeNull();
  });

  it('logs nothing more for a finished run that is then restarted or left', () => {
    const finished = run({ phase: 'finished', finishTime: 70 });
    expect(endedRunLog(finished, 'restarted', false)).toBeNull();
    expect(endedRunLog(finished, 'left', false)).toBeNull();
  });
});
