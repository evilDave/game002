import { describe, expect, it } from 'vitest';
import { CAR_CONFIG } from '../config/car';
import { SURFACE_CONFIG, type Surface } from '../config/surfaces';
import { carAtRest, stepCar, wheelPositions, type CarInput, type CarState } from './car';

const dt = 1 / 120;
const on = (surface: Surface) => ({ surfaceAt: () => surface, surfaces: SURFACE_CONFIG });
const input = (overrides: Partial<CarInput>): CarInput => ({
  accelerate: false,
  brake: false,
  handbrake: false,
  steer: 0,
  ...overrides,
});

function drive(
  car: CarState,
  what: Partial<CarInput>,
  seconds: number,
  surface: Surface = 'tarmac',
) {
  let state = car;
  for (let i = 0; i < seconds / dt; i++)
    state = stepCar(state, input(what), on(surface), CAR_CONFIG, dt).car;
  return state;
}

describe('stepCar', () => {
  it('stays still with nothing pressed', () => {
    const car = drive(carAtRest(0, 0, 0), {}, 2);
    expect(car.x).toBe(0);
    expect(car.y).toBe(0);
  });

  it('accelerates forward along its heading', () => {
    const car = drive(carAtRest(0, 0, Math.PI / 2), { accelerate: true }, 2);
    expect(car.forwardSpeed).toBeGreaterThan(8);
    expect(car.y).toBeGreaterThan(5);
    expect(Math.abs(car.x)).toBeLessThan(0.01);
  });

  it('brakes to a stop without rolling backwards', () => {
    let car = drive(carAtRest(0, 0, 0), { accelerate: true }, 3);
    car = drive(car, { brake: true }, 0.2);
    expect(car.forwardSpeed).toBeGreaterThanOrEqual(0);
    const stopped = (() => {
      let s = car;
      for (let i = 0; i < 1000 && s.forwardSpeed !== 0; i++) {
        s = stepCar(s, input({ brake: true }), on('tarmac'), CAR_CONFIG, dt).car;
      }
      return s;
    })();
    expect(stopped.forwardSpeed).toBe(0);
    expect(stopped.reversing).toBe(false);
  });

  it('stays stopped for a moment before reversing', () => {
    const car = drive(carAtRest(0, 0, 0), { brake: true }, CAR_CONFIG.reverseDelaySeconds * 0.8);
    expect(car.reversing).toBe(false);
    expect(car.x).toBe(0);
  });

  it('reverses when the brake is held after stopping', () => {
    const car = drive(carAtRest(0, 0, 0), { brake: true }, 2);
    expect(car.reversing).toBe(true);
    expect(car.forwardSpeed).toBeLessThan(-1);
    expect(car.x).toBeLessThan(0);
  });

  it('turns left when steered left', () => {
    let car = drive(carAtRest(0, 0, 0), { accelerate: true }, 2);
    car = drive(car, { accelerate: true, steer: 1 }, 1);
    expect(car.heading).toBeGreaterThan(0.3);
    expect(car.y).toBeGreaterThan(0);
  });

  it('is faster on tarmac than on grass', () => {
    const tarmac = drive(carAtRest(0, 0, 0), { accelerate: true }, 5, 'tarmac');
    const grass = drive(carAtRest(0, 0, 0), { accelerate: true }, 5, 'grass');
    expect(tarmac.forwardSpeed).toBeGreaterThan(grass.forwardSpeed);
  });

  it('slides in a hard turn at speed, and grips when driving straight', () => {
    let car = drive(carAtRest(0, 0, 0), { accelerate: true }, 4);
    const straight = stepCar(car, input({ accelerate: true }), on('tarmac'), CAR_CONFIG, dt);
    expect(straight.wheels[0].slipMps).toBe(0);
    car = drive(car, { steer: 1, handbrake: true }, 0.5);
    const sliding = stepCar(
      car,
      input({ steer: 1, handbrake: true }),
      on('tarmac'),
      CAR_CONFIG,
      dt,
    );
    expect(sliding.wheels[2].slipMps).toBeGreaterThan(1);
  });
});

describe('handling owner found wrong in play', () => {
  const atSpeed = (surface: Surface) => {
    let car = drive(carAtRest(0, 0, 0), { accelerate: true }, 3, 'tarmac');
    car = { ...car, forwardSpeed: 25 };
    return drive(car, {}, 0, surface);
  };

  it('still steers while braking hard on grass', () => {
    const car = drive(atSpeed('grass'), { brake: true, steer: 1 }, 1, 'grass');
    expect(car.heading).toBeGreaterThan(0.35);
  });

  it('still steers while braking hard on tarmac', () => {
    const car = drive(atSpeed('tarmac'), { brake: true, steer: 1 }, 1, 'tarmac');
    expect(car.heading).toBeGreaterThan(0.35);
  });

  it('can still be steered out of a slide', () => {
    let car = drive(atSpeed('gravel'), { steer: 1, handbrake: true }, 0.6, 'gravel');
    const before = car.yawRate;
    car = drive(car, { steer: -1 }, 0.4, 'gravel');
    expect(car.yawRate).toBeLessThan(before - 0.5);
  });

  it('holds a steady corner at speed on the throttle without spinning', () => {
    const car = drive(atSpeed('gravel'), { accelerate: true, steer: 0.5 }, 2, 'gravel');
    expect(Math.abs(car.sideSpeed)).toBeLessThan(8);
    expect(car.yawRate).toBeGreaterThan(0.2);
    expect(car.yawRate).toBeLessThan(1);
  });

  it('straightens out of a slide when the steering is centred', () => {
    let car = drive(atSpeed('gravel'), { steer: 1, handbrake: true }, 0.6, 'gravel');
    const before = car.yawRate;
    car = drive(car, {}, 1, 'gravel');
    expect(Math.abs(car.yawRate)).toBeLessThan(before / 2);
  });

  it('slows down noticeably on tarmac with the accelerator released', () => {
    const car = drive(atSpeed('tarmac'), {}, 3, 'tarmac');
    expect(car.forwardSpeed).toBeLessThan(21);
  });

  it('slows down quickly on grass with the accelerator released', () => {
    const car = drive(atSpeed('grass'), {}, 3, 'grass');
    expect(car.forwardSpeed).toBeLessThan(12);
  });

  it('cannot go fast across grass even at full throttle', () => {
    const car = drive(carAtRest(0, 0, 0), { accelerate: true }, 15, 'grass');
    expect(car.forwardSpeed).toBeLessThan(22);
  });
});

describe('wheelPositions', () => {
  it('puts the front wheels ahead and the left wheels to the left', () => {
    const [frontLeft, frontRight, rearLeft] = wheelPositions(
      carAtRest(0, 0, Math.PI / 2),
      CAR_CONFIG,
    );
    expect(frontLeft.y).toBeCloseTo(CAR_CONFIG.cgToFrontAxleM);
    expect(frontLeft.x).toBeLessThan(0);
    expect(frontRight.x).toBeGreaterThan(0);
    expect(rearLeft.y).toBeCloseTo(-CAR_CONFIG.cgToRearAxleM);
  });
});
