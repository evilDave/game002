import type { Random } from '../random';

/** Plain noise, for the grass and the squeal's band of noise. */
export function whiteNoiseSamples(length: number, random: Random): Float32Array {
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) samples[i] = random() * 2 - 1;
  return samples;
}

/**
 * Gravel: short clicks of noise, each a stone, at random times and loudnesses, with quiet between.
 * Played faster, it sounds like more stones.
 */
export function crunchSamples(
  sampleRate: number,
  seconds: number,
  settings: { stonesPerSecond: number; stoneSeconds: number },
  random: Random,
): Float32Array {
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  const stoneLength = Math.max(1, Math.round(settings.stoneSeconds * sampleRate));
  const meanGap = sampleRate / settings.stonesPerSecond;
  let at = Math.floor(random() * meanGap);
  while (at < samples.length) {
    const loudness = 0.3 + 0.7 * random();
    for (let i = 0; i < stoneLength && at + i < samples.length; i++) {
      // Each click dies away over its length.
      const fade = 1 - i / stoneLength;
      samples[at + i] = (random() * 2 - 1) * loudness * fade * fade;
    }
    // Gaps spread around the mean (exponentially), as stones come at random.
    at += Math.max(1, Math.round(-Math.log(1 - random()) * meanGap));
  }
  return samples;
}

/**
 * A random wander between -1 and 1: a new random point `pointsPerSecond` times a second, eased
 * from one to the next, and back to the first at the end so it loops without a jump. Shakes the
 * squeal's pitch unevenly, as a tyre does, where a steady wobble sounds like a howl.
 */
export function jitterSamples(
  sampleRate: number,
  seconds: number,
  pointsPerSecond: number,
  random: Random,
): Float32Array {
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  const count = Math.max(2, Math.round(seconds * pointsPerSecond));
  const points = Array.from({ length: count }, () => random() * 2 - 1);
  points.push(points[0]);
  const perPoint = samples.length / count;
  for (let i = 0; i < samples.length; i++) {
    const at = i / perPoint;
    const n = Math.floor(at);
    const t = at - n;
    const ease = t * t * (3 - 2 * t);
    samples[i] = points[n] + (points[n + 1] - points[n]) * ease;
  }
  return samples;
}
