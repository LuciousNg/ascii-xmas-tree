// Step 7: Orion, whose stars sit in the sky from step 0, joined by thin lines; and shooting
// stars from then on. Pure data and layout here; drawing is in asciiRenderer.ts.

import { mulberry32 } from './random';

export interface ConstellationStar {
  name: string;
  /** Degrees, x to the right (west on the sky), y down (south). */
  x: number;
  y: number;
  /** 0..1, how much it stands out among the stars (see StarPoint.mag). */
  mag: number;
  /** Faint tint once the figure lights up; the others take the plain star color. */
  tint?: string;
}

/** Orion as seen on the sky: the shoulders, the head, the belt, the feet, and two stars of the sword. */
export const ORION_STARS: readonly ConstellationStar[] = [
  { name: 'Betelgeuse', x: -3.7, y: -7.4, mag: 1, tint: '#FFD3A6' },
  { name: 'Bellatrix', x: 3.7, y: -6.3, mag: 0.7 },
  { name: 'Meissa', x: 1.3, y: -9.9, mag: 0.4 },
  { name: 'Alnitak', x: -0.2, y: 1.9, mag: 0.75 },
  { name: 'Alnilam', x: 1.0, y: 1.2, mag: 0.8 },
  { name: 'Mintaka', x: 2.0, y: 0.3, mag: 0.7 },
  { name: 'Saiph', x: -1.95, y: 9.7, mag: 0.7 },
  { name: 'Rigel', x: 6.4, y: 8.2, mag: 1, tint: '#D9E7FF' },
  { name: '42 Ori', x: 1.2, y: 4.8, mag: 0.2 },
  { name: 'Hatysa', x: 1.2, y: 5.9, mag: 0.3 },
];

const at = (name: string) => ORION_STARS.findIndex((s) => s.name === name);

/** Lines in the order they are drawn: head to shoulders, shoulders to belt, belt, belt to feet. */
export const ORION_LINES: ReadonlyArray<readonly [number, number]> = [
  [at('Meissa'), at('Betelgeuse')],
  [at('Meissa'), at('Bellatrix')],
  [at('Betelgeuse'), at('Alnitak')],
  [at('Bellatrix'), at('Mintaka')],
  [at('Alnitak'), at('Alnilam')],
  [at('Alnilam'), at('Mintaka')],
  [at('Alnitak'), at('Saiph')],
  [at('Mintaka'), at('Rigel')],
];

/** Height of the figure over the window height, and the center of its box (window fractions). */
export const ORION_HEIGHT = 0.22;
export const ORION_CENTER = { x: 0.4, y: 0.2 } as const;

/** Star positions in CSS px for a window; the figure keeps its shape whatever the window's shape. */
export function orionLayout(width: number, height: number): Array<{ x: number; y: number }> {
  const xs = ORION_STARS.map((s) => s.x);
  const ys = ORION_STARS.map((s) => s.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const scale = (ORION_HEIGHT * height) / (y1 - y0);
  const cx = ORION_CENTER.x * width;
  const cy = ORION_CENTER.y * height;
  return ORION_STARS.map((s) => ({
    x: cx + (s.x - (x0 + x1) / 2) * scale,
    y: cy + (s.y - (y0 + y1) / 2) * scale,
  }));
}

// ---------- Shooting stars ----------

export interface Meteor {
  /** Seconds after step 7 started. */
  start: number;
  duration: number;
  /** Start point, window fractions. */
  x: number;
  y: number;
  /** Fall angle below the horizontal, radians; dir is +1 to the right, -1 to the left. */
  angle: number;
  dir: number;
  /** Tail length, CSS px. */
  tail: number;
}

export const METEOR_FIRST = 2;
export const METEOR_GAP_MIN = 5;
export const METEOR_GAP_MAX = 10;
/** Never lower than this (fraction of the window height). */
export const METEOR_FLOOR = 0.55;
export const METEOR_SEED = 4417;

const schedules = new Map<number, Meteor[]>();

/** Shooting stars starting up to `until` seconds after step 7, the same for the same seed. */
export function meteorSchedule(until: number, seed = METEOR_SEED): Meteor[] {
  let list = schedules.get(seed);
  if (!list) {
    list = [];
    schedules.set(seed, list);
  }
  // Extend the cached list as far as needed (the generator is replayed from the start).
  if (list.length === 0 || list[list.length - 1].start < until) {
    const rng = mulberry32(seed);
    list.length = 0;
    let t = METEOR_FIRST + (rng() - 0.5) * 0.4;
    while (t <= until + METEOR_GAP_MAX) {
      const dir = rng() < 0.5 ? -1 : 1;
      list.push({
        start: t,
        duration: 0.7 + 0.4 * rng(),
        // Start on the side it flies away from, so it crosses the sky.
        x: dir > 0 ? 0.08 + 0.45 * rng() : 0.47 + 0.45 * rng(),
        y: 0.04 + 0.16 * rng(),
        angle: ((20 + 15 * rng()) * Math.PI) / 180,
        dir,
        tail: 80 + 60 * rng(),
      });
      t += METEOR_GAP_MIN + (METEOR_GAP_MAX - METEOR_GAP_MIN) * rng();
    }
  }
  return list.filter((m) => m.start <= until);
}

/** The shooting star in flight at `seconds` after step 7 and its age 0..1, or null. */
export function meteorAt(seconds: number, seed = METEOR_SEED): { meteor: Meteor; age: number } | null {
  if (seconds <= 0) return null;
  const list = meteorSchedule(seconds, seed);
  const m = list[list.length - 1];
  if (!m || seconds >= m.start + m.duration) return null;
  return { meteor: m, age: (seconds - m.start) / m.duration };
}
