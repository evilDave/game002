import { describe, expect, it } from 'vitest';
import { RACER_CONFIG } from './config';
import { makeDriver, type Line, type Observation } from './driver';

/** A straight line east along y = 0, a point a metre, planned at `speed` throughout. */
function straight(speed: (s: number) => number, handbrake = () => -1): Line {
  const x = Array.from({ length: 200 }, (_, i) => i);
  return { x, y: x.map(() => 0), s: x, v: x.map(speed), hb: x.map(handbrake) };
}

const bot = RACER_CONFIG.startingBot;
const at = (o: Partial<Observation>): Observation => ({
  x: 10,
  y: 0,
  heading: 0,
  vx: 10,
  vy: 0,
  yaw: 0,
  keySteer: 0,
  maxAngle: 0.4,
  ...o,
});

describe('the bot', () => {
  it('accelerates straight ahead on the line below the planned speed', () => {
    const keys = makeDriver(
      straight(() => 30),
      bot,
      2.5,
    ).decide(at({}));
    expect(keys).toEqual({
      accelerate: true,
      brake: false,
      left: false,
      right: false,
      handbrake: false,
    });
  });

  it('steers left when the car is to the right of the line, and right when to its left', () => {
    const line = straight(() => 30);
    expect(makeDriver(line, bot, 2.5).decide(at({ y: -2 })).left).toBe(true);
    expect(makeDriver(line, bot, 2.5).decide(at({ y: 2 })).right).toBe(true);
  });

  it('brakes when it could not slow in time for a slower point ahead', () => {
    const line = straight((s) => (s < 40 ? 40 : 8));
    const keys = makeDriver(line, bot, 2.5).decide(at({ vx: 30 }));
    expect(keys.brake).toBe(true);
    expect(keys.accelerate).toBe(false);
  });

  it('does not brake yet when the slower point is far enough ahead', () => {
    const line = straight((s) => (s < 150 ? 40 : 8));
    expect(makeDriver(line, bot, 2.5).decide(at({ vx: 20 })).brake).toBe(false);
  });

  it('pulls the handbrake, off the accelerator, where the line says', () => {
    const line = straight(
      () => 30,
      () => 1,
    );
    const keys = makeDriver(line, bot, 2.5).decide(at({}));
    expect(keys.handbrake).toBe(true);
    expect(keys.accelerate).toBe(false);
  });

  it('only looks forward along the line for the nearest point', () => {
    const driver = makeDriver(
      straight(() => 30),
      bot,
      2.5,
    );
    driver.decide(at({ x: 50 }));
    driver.decide(at({ x: 20 }));
    expect(driver.index).toBe(50);
  });
});
