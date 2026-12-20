import { describe, expect, it } from 'vitest';
import { CONTROLS_CONFIG } from '../../../src/config/controls';
import { RUN_CONFIG } from '../../../src/config/run';
import { Steering } from '../../../src/input/steering';
import { createRandom } from '../../../src/random';
import { keySteering, physicsSteps } from './mirror';

describe('the page’s copy of what the game works out from the keys', () => {
  it('steers as the game’s own steering does', () => {
    const random = createRandom(7);
    const steering = new Steering();
    let copy = 0;
    for (let i = 0; i < 500; i++) {
      const left = random() < 0.4;
      const right = random() < 0.4;
      const dt = 0.005 + random() * 0.03;
      steering.keys(left, right, dt);
      copy = keySteering(copy, left, right, dt, CONTROLS_CONFIG);
      expect(copy).toBe(steering.value);
    }
  });

  it('counts the physics steps a frame runs, carrying the time left over', () => {
    const perSecond = RUN_CONFIG.physicsStepsPerSecond;
    const first = physicsSteps(0, 2.5 / perSecond, perSecond);
    expect(first.steps).toBe(2);
    const second = physicsSteps(first.accumulator, 0.6 / perSecond, perSecond);
    expect(second.steps).toBe(1);
    expect(second.accumulator * perSecond).toBeCloseTo(0.1);
  });
});
