import { describe, expect, it } from 'vitest';
import { AUDIO_CONFIG } from '../config/audio';
import type { Surface } from '../config/surfaces';
import type { WheelState } from './car';
import {
  engineAtIdle,
  roadRpm,
  soundMix,
  stepEngine,
  type EngineInput,
  type EngineState,
} from './carSound';

const E = AUDIO_CONFIG.engine;
const dt = 1 / 60;

/** Steps the engine for `seconds` with the same input. */
function run(state: EngineState, input: EngineInput, seconds: number): EngineState {
  for (let t = 0; t < seconds; t += dt) state = stepEngine(state, input, E, dt);
  return state;
}

const driving = (speedMps: number, throttle = true): EngineInput => ({
  speedMps,
  throttle,
  inGear: true,
});

describe('stepEngine', () => {
  it('idles with no throttle and no gear in', () => {
    const state = run(engineAtIdle(E), { speedMps: 0, throttle: false, inGear: false }, 1);
    expect(state.rpm).toBe(E.idleRpm);
  });

  it('revs up with the throttle and no gear in, and settles back to idle when it is released', () => {
    const revved = run(engineAtIdle(E), { speedMps: 0, throttle: true, inGear: false }, 2);
    expect(revved.rpm).toBe(E.freeRevRpm);
    const halfSecond = run(revved, { speedMps: 0, throttle: false, inGear: false }, 0.5);
    expect(halfSecond.rpm).toBeGreaterThan(E.idleRpm);
    const settled = run(halfSecond, { speedMps: 0, throttle: false, inGear: false }, 2);
    expect(settled.rpm).toBe(E.idleRpm);
  });

  it('holds the pull-away speed while the car is slow with the throttle down', () => {
    const state = run(engineAtIdle(E), driving(1), 1);
    expect(state.gear).toBe(1);
    expect(state.rpm).toBe(E.pullAwayRpm);
  });

  it('follows the road speed in gear', () => {
    const speed = E.gearTopSpeedsMps[0] * 0.8;
    const state = run(engineAtIdle(E), driving(speed), 1);
    expect(state.gear).toBe(1);
    expect(state.rpm).toBeCloseTo(roadRpm(speed, 1, E));
    expect(roadRpm(E.gearTopSpeedsMps[0], 1, E)).toBe(E.redlineRpm);
  });

  it('changes up as the engine passes the change-up speed, and the note drops', () => {
    const justUnder = (E.gearTopSpeedsMps[0] * E.shiftUpRpm) / E.redlineRpm - 0.1;
    const first = run(engineAtIdle(E), driving(justUnder), 1);
    expect(first.gear).toBe(1);
    const second = run(first, driving(justUnder + 0.2), 1);
    expect(second.gear).toBe(2);
    expect(second.rpm).toBeLessThan(first.rpm);
    expect(second.rpm).toBeGreaterThan(E.shiftDownRpm);
  });

  it('changes down as the car slows, without going below first', () => {
    const fast = run(engineAtIdle(E), driving(35), 3);
    expect(fast.gear).toBe(4);
    const slow = run(fast, driving(2, false), 1);
    expect(slow.gear).toBe(1);
  });

  it('stays in top gear and never passes the red line', () => {
    const state = run(engineAtIdle(E), driving(80), 3);
    expect(state.gear).toBe(E.gearTopSpeedsMps.length);
    expect(state.rpm).toBe(E.redlineRpm);
  });

  it('idles off the throttle at a standstill in gear', () => {
    const state = run(engineAtIdle(E), driving(0, false), 1);
    expect(state.rpm).toBe(E.idleRpm);
  });

  it('drops out of gear back to first, so the next start pulls away in first', () => {
    const fast = run(engineAtIdle(E), driving(35), 3);
    const neutral = run(fast, { speedMps: 35, throttle: false, inGear: false }, 3);
    expect(neutral.gear).toBe(1);
    expect(neutral.rpm).toBe(E.idleRpm);
  });

  it('rises no faster than the engine can', () => {
    const state = stepEngine(engineAtIdle(E), driving(0), E, 0.01);
    expect(state.rpm).toBeCloseTo(E.idleRpm + E.riseRpmPerS * 0.01);
  });
});

const wheel = (surface: Surface, slipMps = 0): WheelState => ({ x: 0, y: 0, surface, slipMps });
const four = (surface: Surface, slipMps = 0) => [0, 1, 2, 3].map(() => wheel(surface, slipMps));

describe('soundMix', () => {
  const idle = engineAtIdle(E);

  it('gives the engine note its pitch from the engine speed', () => {
    const mix = soundMix(idle, false, 0, four('tarmac'), AUDIO_CONFIG);
    expect(mix.engine.hz).toBeCloseTo((E.idleRpm / 60) * E.pulsesPerRev);
  });

  it('is louder and brighter at the red line than at idle, and on the throttle than off it', () => {
    const redline = { gear: 1, rpm: E.redlineRpm };
    const idleOff = soundMix(idle, false, 0, four('tarmac'), AUDIO_CONFIG).engine;
    const redOn = soundMix(redline, true, 0, four('tarmac'), AUDIO_CONFIG).engine;
    const redOff = soundMix(redline, false, 0, four('tarmac'), AUDIO_CONFIG).engine;
    expect(redOn.volume).toBeCloseTo(E.volume);
    expect(redOn.filterHz).toBeCloseTo(E.filterRedlineHz);
    expect(idleOff.volume).toBeLessThan(redOff.volume);
    expect(redOff.volume).toBeLessThan(redOn.volume);
    expect(idleOff.filterHz).toBeLessThan(redOff.filterHz);
    expect(redOff.filterHz).toBeLessThan(redOn.filterHz);
  });

  it('makes no tyre sound standing still', () => {
    for (const surface of ['tarmac', 'gravel', 'grass'] as const) {
      const mix = soundMix(idle, false, 0, four(surface), AUDIO_CONFIG);
      expect(mix.squeal.volume).toBe(0);
      expect(mix.gravel.volume).toBe(0);
      expect(mix.grass.volume).toBe(0);
    }
  });

  it('squeals on tarmac only once the tyres slide hard enough, louder and higher as they slide more', () => {
    const S = AUDIO_CONFIG.squeal;
    const gripping = soundMix(idle, false, 20, four('tarmac'), AUDIO_CONFIG).squeal;
    expect(gripping.volume).toBe(0);
    const under = soundMix(idle, false, 20, four('tarmac', S.startSlipMps), AUDIO_CONFIG).squeal;
    expect(under.volume).toBe(0);
    const mid = (S.startSlipMps + S.fullSlipMps) / 2;
    const some = soundMix(idle, false, 20, four('tarmac', mid), AUDIO_CONFIG).squeal;
    const full = soundMix(idle, false, 20, four('tarmac', S.fullSlipMps * 2), AUDIO_CONFIG).squeal;
    expect(some.volume).toBeCloseTo(S.volume / 2);
    expect(full.volume).toBeCloseTo(S.volume);
    expect(some.hz).toBeGreaterThan(S.startHz);
    expect(full.hz).toBeCloseTo(S.fullHz);
  });

  it('squeals only for the wheels on tarmac', () => {
    const S = AUDIO_CONFIG.squeal;
    const wheels = [
      wheel('tarmac', 20),
      wheel('tarmac', 20),
      wheel('grass', 20),
      wheel('grass', 20),
    ];
    const mix = soundMix(idle, false, 20, wheels, AUDIO_CONFIG);
    // Two of four wheels sliding at 20 m/s average 10 m/s over the car: still the loudest.
    expect(mix.squeal.volume).toBeCloseTo(S.volume);
    // One wheel sliding at 3 m/s averages 0.75 m/s over the car: not yet a squeal.
    const one = [wheel('tarmac', 3), wheel('grass', 8), wheel('grass', 8), wheel('grass', 8)];
    expect(soundMix(idle, false, 20, one, AUDIO_CONFIG).squeal.volume).toBe(0);
  });

  it('crunches on gravel while rolling, more with speed and more again when sliding', () => {
    const G = AUDIO_CONFIG.gravel;
    const slow = soundMix(idle, false, G.fullSpeedMps / 2, four('gravel'), AUDIO_CONFIG).gravel;
    const fast = soundMix(idle, false, G.fullSpeedMps, four('gravel'), AUDIO_CONFIG).gravel;
    const slide = soundMix(
      idle,
      false,
      G.fullSpeedMps,
      four('gravel', G.fullSlipMps),
      AUDIO_CONFIG,
    );
    expect(slow.volume).toBeCloseTo(G.rollVolume / 2);
    expect(fast.volume).toBeCloseTo(G.rollVolume);
    expect(slide.gravel.volume).toBeCloseTo(G.rollVolume + G.slideVolume);
    expect(fast.rate).toBeGreaterThan(slow.rate);
    expect(slide.squeal.volume).toBe(0);
    expect(slide.grass.volume).toBe(0);
  });

  it('crunches only as much as the share of wheels on gravel', () => {
    const G = AUDIO_CONFIG.gravel;
    const wheels = [wheel('gravel'), wheel('tarmac'), wheel('gravel'), wheel('tarmac')];
    const mix = soundMix(idle, false, G.fullSpeedMps, wheels, AUDIO_CONFIG);
    expect(mix.gravel.volume).toBeCloseTo(G.rollVolume / 2);
  });

  it('swishes on grass, brighter with speed', () => {
    const R = AUDIO_CONFIG.grass;
    const slow = soundMix(idle, false, 5, four('grass'), AUDIO_CONFIG).grass;
    const fast = soundMix(idle, false, R.fullSpeedMps, four('grass', R.fullSlipMps), AUDIO_CONFIG);
    expect(slow.volume).toBeGreaterThan(0);
    expect(fast.grass.volume).toBeCloseTo(R.rollVolume + R.slideVolume);
    expect(fast.grass.filterHz).toBeGreaterThan(slow.filterHz);
    expect(fast.gravel.volume).toBe(0);
  });
});
