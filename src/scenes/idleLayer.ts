// Step 0, the night sky that stays behind every later step: dark backdrop, glyph stars, glyph moon.

import { mulberry32, Rng } from './random';

export const SKY_TOP = '#0C0F16';
export const SKY_HORIZON = '#161A22';
export const SKY_SEED = 2412;
export const SKY_STAR_COUNT = 150;

/** Position in the viewport, 0..1 on both axes (y from the top). */
export interface StarPoint {
  x: number;
  y: number;
  /**
   * Only for stars of a constellation: 0..1, how much it stands out. Such a star is a little
   * bigger and brighter than most, and regular stars keep a small distance from it so the
   * figure is not lost among them.
   */
  mag?: number;
}

export interface SkyStar extends StarPoint {
  /** Radius in px at a 720 px tall window. */
  size: number;
  brightness: number;
  twinkleSpeed: number;
  phase: number;
}

/** Moon center and radius, as fractions of the viewport (radius of the smaller side). */
export const MOON = { x: 0.84, y: 0.17, radius: 0.072 } as const;

/** Every star, regular or added, gets its look from this one function. */
function makeStar(rng: Rng, x: number, y: number, mag?: number): SkyStar {
  const star = {
    x,
    y,
    size: 0.7 + Math.pow(rng(), 2.2) * 1.3,
    brightness: 0.35 + 0.55 * rng(),
    twinkleSpeed: 0.5 + 1.3 * rng(),
    phase: rng() * Math.PI * 2,
  };
  if (mag !== undefined) {
    star.size = Math.max(star.size, 1.2 + 0.55 * mag);
    star.brightness = Math.max(star.brightness, 0.72 + 0.2 * mag);
  }
  return star;
}

/** Regular stars stay this far (fraction of the window height) from a constellation star. */
const CONSTELLATION_CLEAR = 0.03;

/**
 * Seeded star field plus `extra` stars at fixed places (the stars of Orion for step 7).
 * Extra stars draw their size, brightness and twinkle from the same generator; with `mag` they
 * are only lifted a little (see StarPoint.mag). `aspect` is the window width over its height.
 */
export function createStarField(seed = SKY_SEED, extra: readonly StarPoint[] = [], count = SKY_STAR_COUNT, aspect = 16 / 9): SkyStar[] {
  const figure = extra.filter((p) => p.mag !== undefined);
  const rng = mulberry32(seed);
  const stars: SkyStar[] = [];
  while (stars.length < count) {
    const x = rng();
    const y = 0.02 + 0.6 * Math.pow(rng(), 1.25);
    // Keep the moon's disc clear (its halo may still have a few).
    const dx = (x - MOON.x) * 1.6;
    const dy = y - MOON.y;
    if (dx * dx + dy * dy < 0.085 * 0.085) continue;
    if (figure.some((p) => Math.hypot((p.x - x) * aspect, p.y - y) < CONSTELLATION_CLEAR)) continue;
    stars.push(makeStar(rng, x, y));
  }
  for (const p of extra) stars.push(makeStar(rng, p.x, p.y, p.mag));
  return stars;
}

/** Brightness of a star at time t (seconds); stars twinkle out of phase. */
export function starLight(star: SkyStar, t: number): number {
  return star.brightness * (0.6 + 0.4 * Math.sin(t * star.twinkleSpeed + star.phase));
}

/** Star glyph by size: big stars are '*', middle ones '+', small ones '.'. */
export function starGlyph(star: SkyStar): string {
  return star.size > 1.55 ? '*' : star.size > 1.0 ? '+' : '.';
}

/**
 * The crescent moon at a point given in moon radii from its center (x right, y down).
 * `body` is 0 outside the crescent and up to 1 on its brightest part; `halo` is the faint
 * glow ring around it, 0..1.
 */
export function moonShade(nx: number, ny: number): { body: number; halo: number } {
  const d = Math.hypot(nx, ny);
  const cut = Math.hypot(nx + 0.48, ny + 0.24);
  if (d <= 1 && cut > 0.9) {
    // Brightest in the middle of the crescent, darker toward both edges.
    const thick = Math.min(1 - d, cut - 0.9);
    return { body: Math.min(1, 0.35 + thick * 3.2 + 0.25 * Math.max(0, nx)), halo: 0 };
  }
  if (d > 1 && d < 2.3) return { body: 0, halo: Math.pow((2.3 - d) / 1.3, 1.6) };
  return { body: 0, halo: 0 };
}
