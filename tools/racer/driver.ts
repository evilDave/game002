// The bot: steers along a racing line and keeps to the line's speed plan, by pressing the game's
// keys. It runs both in the offline copy of the game and in the browser, served as it is, so it
// imports nothing.

/** A racing line: points a metre or so apart, with the speed planned at each. */
export interface Line {
  /** Points along the line, metres east and north. */
  x: number[];
  y: number[];
  /** Distance along the line to each point, metres. */
  s: number[];
  /** Speed planned at each point, metres per second. */
  v: number[];
  /** The handbrake at each point: on where above 0. */
  hb: number[];
}

/** The bot's own settings, tuned by the search with the line. */
export interface BotSettings {
  /** How far ahead along the line the bot aims when stopped, metres. */
  lookAheadM: number;
  /** How much further ahead it aims for each metre per second of speed, seconds. */
  lookAheadPerMps: number;
  /** How hard the bot reckons the car can brake, metres per second squared. */
  brakeDecelMps2: number;
  /** How hard it steers towards where it aims, times the geometric steering angle. */
  steerGain: number;
  /** How far the steering may be from what the bot wants before it presses a key, share of full lock. */
  steerDeadband: number;
  /** How far ahead the bot predicts the car's position, for the steering's lag, seconds. */
  predictS: number;
  /** How hard the bot steers back to the line when off it, radians per metre per metre per second. */
  crossTrackGain: number;
}

/** What the bot sees of the car after each frame. */
export interface Observation {
  x: number;
  y: number;
  /** Radians anticlockwise from east. */
  heading: number;
  /** Velocity, metres per second east and north. */
  vx: number;
  vy: number;
  /** Turning rate, radians per second anticlockwise. */
  yaw: number;
  /** The steering the arrow keys have set, -1 (full right) to 1 (full left). */
  keySteer: number;
  /** The front wheels' furthest turn at this speed, radians. */
  maxAngle: number;
}

/** The keys the bot holds for the next frame. */
export interface Keys {
  accelerate: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

/** How many points ahead of the last nearest point the bot looks for the nearest one, points. */
const NEAREST_SEARCH_POINTS = 60;
/** Every how many points the speed plan ahead is checked, points. */
const PLAN_CHECK_STRIDE = 2;
/** How far beyond its braking distance the bot checks the speed plan, metres. */
const PLAN_MARGIN_M = 5;
/** How far over the planned speed the bot still accelerates, metres per second. */
const ACCELERATE_MARGIN_MPS = 0.5;
/** Least distance to the aim point used for the steering, so it stays sane close up, metres. */
const MIN_AIM_DISTANCE_M = 1;
/** Speed added when weighing cross-track error, so it stays sane at a standstill, metres per second. */
const CROSS_TRACK_SPEED_MPS = 2;

export interface Driver {
  /** Index of the line's point nearest the car, as last found. */
  readonly index: number;
  decide(observation: Observation): Keys;
}

/** A bot for this line, for a car whose axles are `wheelbaseM` apart. */
export function makeDriver(line: Line, bot: BotSettings, wheelbaseM: number): Driver {
  let index = 0;
  const n = line.x.length;
  return {
    get index() {
      return index;
    },
    decide(o: Observation): Keys {
      // The nearest point, looking only forward from the last one.
      let nearest = index;
      let nearestD2 = Infinity;
      for (let i = index; i < Math.min(n, index + NEAREST_SEARCH_POINTS); i++) {
        const d2 = (line.x[i] - o.x) ** 2 + (line.y[i] - o.y) ** 2;
        if (d2 < nearestD2) {
          nearestD2 = d2;
          nearest = i;
        }
      }
      index = nearest;
      const speed = Math.hypot(o.vx, o.vy);

      // Steering: pure pursuit from where the car will be once the steering catches up, plus a
      // pull back towards the line.
      const px = o.x + o.vx * bot.predictS;
      const py = o.y + o.vy * bot.predictS;
      const ph = o.heading + o.yaw * bot.predictS;
      const lookAhead = bot.lookAheadM + bot.lookAheadPerMps * speed;
      let aim = index;
      while (aim < n - 1 && line.s[aim] - line.s[index] < lookAhead) aim++;
      const ax = line.x[aim] - px;
      const ay = line.y[aim] - py;
      const alpha = wrapAngle(Math.atan2(ay, ax) - ph);
      const curvature = (2 * Math.sin(alpha)) / Math.max(Math.hypot(ax, ay), MIN_AIM_DISTANCE_M);
      const crossTrack = crossTrackError(line, index, px, py);
      const angle =
        Math.atan(wheelbaseM * curvature) * bot.steerGain -
        Math.atan((bot.crossTrackGain * crossTrack) / (speed + CROSS_TRACK_SPEED_MPS));
      const want = Math.max(-1, Math.min(1, angle / o.maxAngle));
      const left = o.keySteer < want - bot.steerDeadband;
      const right = o.keySteer > want + bot.steerDeadband;

      // Speed: brake when the plan somewhere ahead needs it, from here at the bot's braking rate.
      let brake = false;
      const v2 = speed * speed;
      const reach = v2 / (2 * bot.brakeDecelMps2) + PLAN_MARGIN_M;
      for (let k = index; k < n; k += PLAN_CHECK_STRIDE) {
        const ds = line.s[k] - line.s[index];
        if (ds > reach) break;
        if (v2 > line.v[k] ** 2 + 2 * bot.brakeDecelMps2 * ds) {
          brake = true;
          break;
        }
      }
      const handbrake = line.hb[index] > 0;
      const accelerate = !brake && !handbrake && speed < line.v[index] + ACCELERATE_MARGIN_MPS;
      return { accelerate, brake, left, right, handbrake };
    },
  };
}

/** How far the point is to the left of the line at `index`, metres (negative to its right). */
function crossTrackError(line: Line, index: number, x: number, y: number): number {
  const n = line.x.length;
  const i2 = Math.min(n - 1, index + 1);
  const i1 = Math.max(0, i2 - 1);
  const hx = line.x[i2] - line.x[i1];
  const hy = line.y[i2] - line.y[i1];
  const length = Math.hypot(hx, hy) || 1;
  return ((x - line.x[i1]) * -hy + (y - line.y[i1]) * hx) / length;
}

/** The same angle, between -π and π. */
function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
