import { describe, expect, it } from 'vitest';
import { CAR_CONFIG } from '../config/car';
import type { Surface } from '../config/surfaces';
import { carAtRest, wheelPositions } from './car';
import { slideTestCar, type SlideTest } from './slideTest';

/** A straight road running east along y = 0, with a 2 m gravel shoulder and grass beyond. */
const road = {
  centreline: Array.from({ length: 201 }, (_, i) => ({ x: i - 100, y: 0 })),
  surfaceAt: (_x: number, y: number): Surface =>
    Math.abs(y) <= 3.5 ? 'tarmac' : Math.abs(y) <= 5.5 ? 'gravel' : 'grass',
};
const test = (overrides: Partial<SlideTest>): SlideTest => ({
  where: 'here',
  speedMps: 18,
  slideAngleRad: 0,
  ...overrides,
});
const surfacesUnder = (car: ReturnType<typeof carAtRest>) =>
  wheelPositions(car, CAR_CONFIG).map((p) => road.surfaceAt(p.x, p.y));

describe('slideTestCar', () => {
  it('sets the car going where it points, at the chosen speed, when not sliding', () => {
    const car = slideTestCar(carAtRest(5, 1, 0.3), road, CAR_CONFIG, test({ speedMps: 12 }))!;
    expect(car.x).toBe(5);
    expect(car.y).toBe(1);
    expect(car.heading).toBeCloseTo(0.3);
    expect(car.forwardSpeed).toBeCloseTo(12);
    expect(car.sideSpeed).toBeCloseTo(0);
    expect(car.yawRate).toBe(0);
  });

  it('turns the nose left of the way the car is going by the slide angle', () => {
    const car = slideTestCar(
      carAtRest(0, 0, 0),
      road,
      CAR_CONFIG,
      test({ slideAngleRad: Math.PI / 2 }),
    )!;
    expect(car.heading).toBeCloseTo(Math.PI / 2);
    expect(car.forwardSpeed).toBeCloseTo(0);
    expect(car.sideSpeed).toBeCloseTo(-18);
  });

  it('keeps going the way the car was already going, if it was moving', () => {
    const moving = { ...carAtRest(0, 0, 0), forwardSpeed: 10, sideSpeed: 10 };
    const car = slideTestCar(moving, road, CAR_CONFIG, test({ slideAngleRad: 0 }))!;
    expect(car.heading).toBeCloseTo(Math.PI / 4);
  });

  for (const surface of ['grass', 'gravel'] as const) {
    it(`puts the whole car on ${surface} beside the road, on the side it was on`, () => {
      const car = slideTestCar(carAtRest(0, -1, 2), road, CAR_CONFIG, test({ where: surface }))!;
      expect(car.y).toBeLessThan(0);
      expect(surfacesUnder(car)).toEqual([surface, surface, surface, surface]);
    });
  }

  it('sends the car along the road, the way the road runs', () => {
    const car = slideTestCar(carAtRest(0, 2, 2), road, CAR_CONFIG, test({ where: 'grass' }))!;
    expect(car.heading).toBeCloseTo(0);
    expect(car.forwardSpeed).toBeCloseTo(18);
  });

  it('gives up when there is no such ground near the road', () => {
    const allTarmac = { ...road, surfaceAt: (): Surface => 'tarmac' };
    expect(slideTestCar(carAtRest(0, 0, 0), allTarmac, CAR_CONFIG, test({ where: 'grass' }))).toBe(
      null,
    );
  });
});
