// Step 0, the night sky that stays behind every later step: gradient, stars, moon.

import { mulberry32, Rng } from './random';

export const SKY_TOP = '#070B1A';
export const SKY_HORIZON = '#131A2E';
export const SKY_SEED = 2412;
export const SKY_STAR_COUNT = 150;

/** Position in the viewport, 0..1 on both axes (y from the top). */
export interface StarPoint {
  x: number;
  y: number;
}

export interface SkyStar extends StarPoint {
  /** Radius in px at a 720 px tall window. */
  size: number;
  brightness: number;
  twinkleSpeed: number;
  phase: number;
}

/** Moon center and radius, as fractions of the viewport (radius of the smaller side). */
export const MOON = { x: 0.84, y: 0.16, radius: 0.042 } as const;

/** Every star, regular or added, gets its look from this one function. */
function makeStar(rng: Rng, x: number, y: number): SkyStar {
  return {
    x,
    y,
    size: 0.7 + Math.pow(rng(), 2.2) * 1.3,
    brightness: 0.35 + 0.55 * rng(),
    twinkleSpeed: 0.5 + 1.3 * rng(),
    phase: rng() * Math.PI * 2,
  };
}

/**
 * Seeded star field plus `extra` stars at fixed places (G4 adds the letter stars here).
 * Extra stars draw their size, brightness and twinkle from the same generator, so they
 * cannot be told apart from the others.
 */
export function createStarField(seed = SKY_SEED, extra: readonly StarPoint[] = [], count = SKY_STAR_COUNT): SkyStar[] {
  const rng = mulberry32(seed);
  const stars: SkyStar[] = [];
  while (stars.length < count) {
    const x = rng();
    const y = 0.02 + 0.6 * Math.pow(rng(), 1.25);
    // Keep the moon's disc clear (its halo may still have a few).
    const dx = (x - MOON.x) * 1.6;
    const dy = y - MOON.y;
    if (dx * dx + dy * dy < 0.06 * 0.06) continue;
    stars.push(makeStar(rng, x, y));
  }
  for (const p of extra) stars.push(makeStar(rng, p.x, p.y));
  return stars;
}

/** Brightness of a star at time t (seconds); stars twinkle out of phase. */
export function starLight(star: SkyStar, t: number): number {
  return star.brightness * (0.6 + 0.4 * Math.sin(t * star.twinkleSpeed + star.phase));
}

/** Pale yellow crescent with a soft halo, drawn once per size. */
export function drawMoonSprite(radius: number): HTMLCanvasElement {
  const halo = radius * 3.2;
  const size = Math.ceil(halo * 2);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const m = size / 2;

  const glow = ctx.createRadialGradient(m, m, radius * 0.6, m, m, halo);
  glow.addColorStop(0, 'rgba(255, 236, 170, 0.22)');
  glow.addColorStop(0.35, 'rgba(255, 236, 170, 0.08)');
  glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Crescent on its own layer: a disc minus a shifted disc.
  const layer = document.createElement('canvas');
  layer.width = size;
  layer.height = size;
  const l = layer.getContext('2d')!;
  const body = l.createRadialGradient(m - radius * 0.3, m - radius * 0.3, radius * 0.1, m, m, radius);
  body.addColorStop(0, '#FFF6D6');
  body.addColorStop(1, '#F3DE9C');
  l.fillStyle = body;
  l.beginPath();
  l.arc(m, m, radius, 0, Math.PI * 2);
  l.fill();
  l.globalCompositeOperation = 'destination-out';
  l.beginPath();
  l.arc(m - radius * 0.48, m - radius * 0.22, radius * 0.92, 0, Math.PI * 2);
  l.fill();

  ctx.shadowColor = 'rgba(255, 232, 163, 0.8)';
  ctx.shadowBlur = radius * 0.6;
  ctx.drawImage(layer, 0, 0);
  return c;
}
