export type Rng = () => number;

/** Small seeded generator (mulberry32): same seed, same sequence, in every browser. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roughly normal, mean 0, standard deviation 1 (sum of three uniforms). */
export function gaussian(rng: Rng): number {
  return (rng() + rng() + rng() - 1.5) * 2;
}
