/** A small seeded pseudo-random generator (mulberry32). Returns numbers in [0, 1). */
export type Random = () => number;

export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh seed for createRandom, different every time: any whole number from 0 to 2^32 - 1. */
export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}
