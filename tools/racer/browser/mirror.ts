// What the game works out each frame from the keys held, which the page cannot read, so the bot
// keeps its own copy in step: the arrow keys' steering, and how many physics steps ran.

/** The arrow keys' steering after a frame of `dt` seconds with these keys held (as `Steering.keys`). */
export function keySteering(
  value: number,
  left: boolean,
  right: boolean,
  dt: number,
  rates: { keySteerRatePerS: number; keyReturnRatePerS: number },
): number {
  if (left !== right) {
    return Math.max(-1, Math.min(1, value + (left ? 1 : -1) * rates.keySteerRatePerS * dt));
  }
  const step = rates.keyReturnRatePerS * dt;
  return Math.abs(value) <= step ? 0 : value - Math.sign(value) * step;
}

/** The physics steps a frame of `dt` seconds runs, and the time left over (as `Game.frame`). */
export function physicsSteps(
  accumulator: number,
  dt: number,
  stepsPerSecond: number,
): { steps: number; accumulator: number } {
  const step = 1 / stepsPerSecond;
  let left = accumulator + dt;
  let steps = 0;
  while (left >= step) {
    left -= step;
    steps++;
  }
  return { steps, accumulator: left };
}
