import type { CarConfig } from '../config/car';
import type { Surface } from '../config/surfaces';
import { wheelPositions, type CarState } from './car';
import type { Vec2 } from './geometry';

/** A dev-menu test: the car thrown at a speed and slide angle, where it is or beside the road. */
export interface SlideTest {
  /** Where the car is: where it is now, or on that ground beside the nearest stretch of road. */
  where: 'here' | Exclude<Surface, 'tarmac'>;
  /** Speed to set the car going at, metres per second. */
  speedMps: number;
  /** How far the nose is turned left of the way the car is going, radians (π/2 is sideways). */
  slideAngleRad: number;
}

/** What the test needs to know of the track. */
export interface SlideTestTrack {
  centreline: Vec2[];
  surfaceAt(x: number, y: number): Surface;
}

/** How far out from the road's middle to look for the chosen ground, metres. */
const SEARCH_LIMIT_M = 40;
/** Step when looking outwards for the chosen ground, metres. */
const SEARCH_STEP_M = 0.25;
/** Below this speed the car counts as still, so its heading sets the way it goes, m/s. */
const STILL_MPS = 1;

/**
 * The car thrown into a slide test: travelling at the test's speed with its nose turned by the
 * slide angle. Where it is now, it keeps going the way it was going (the way it points if still).
 * Beside the road, it is put on the nearest stretch of the chosen ground, all four wheels on it,
 * on the side of the road it was on, going the way the road runs. Null if there is no such ground.
 */
export function slideTestCar(
  car: CarState,
  track: SlideTestTrack,
  config: CarConfig,
  test: SlideTest,
): CarState | null {
  let place = { x: car.x, y: car.y, travel: travelDirection(car) };
  if (test.where !== 'here') {
    const beside = besideRoad(car, track, config, test.where);
    if (!beside) return null;
    place = beside;
  }
  return {
    ...car,
    x: place.x,
    y: place.y,
    heading: place.travel + test.slideAngleRad,
    forwardSpeed: test.speedMps * Math.cos(test.slideAngleRad),
    sideSpeed: -test.speedMps * Math.sin(test.slideAngleRad),
    yawRate: 0,
    steerAngle: 0,
    reversing: false,
    stoppedBrakeSeconds: 0,
  };
}

function travelDirection(car: CarState): number {
  if (Math.hypot(car.forwardSpeed, car.sideSpeed) < STILL_MPS) return car.heading;
  return car.heading + Math.atan2(car.sideSpeed, car.forwardSpeed);
}

function besideRoad(
  car: CarState,
  track: SlideTestTrack,
  config: CarConfig,
  surface: Surface,
): { x: number; y: number; travel: number } | null {
  const line = track.centreline;
  let nearest = 0;
  let nearestDistance = Infinity;
  line.forEach((p, i) => {
    const d = Math.hypot(p.x - car.x, p.y - car.y);
    if (d < nearestDistance) {
      nearest = i;
      nearestDistance = d;
    }
  });
  const from = line[Math.min(nearest, line.length - 2)];
  const to = line[Math.min(nearest, line.length - 2) + 1];
  const travel = Math.atan2(to.y - from.y, to.x - from.x);
  const left = { x: -Math.sin(travel), y: Math.cos(travel) };
  const middle = line[nearest];
  // The side of the road the car is on (the right, if it is on the middle line).
  const side = (car.x - middle.x) * left.x + (car.y - middle.y) * left.y > 0 ? 1 : -1;
  for (let out = 0; out <= SEARCH_LIMIT_M; out += SEARCH_STEP_M) {
    const x = middle.x + left.x * side * out;
    const y = middle.y + left.y * side * out;
    const pose = { ...car, x, y, heading: travel };
    if (wheelPositions(pose, config).every((w) => track.surfaceAt(w.x, w.y) === surface)) {
      return { x, y, travel };
    }
  }
  return null;
}
