// Step 6: the aurora. Two parts:
//  - a soft curtain of light, computed per pixel on a small canvas (1/8 of the window or less)
//    and stretched over the upper sky with smoothing, drawn right after the sky backdrop, so the
//    stars, the moon and the tree (all in the glyph layer, drawn later) stay in front of it;
//  - a few glyph sparkles in the character grid, set behind the stars (a star always wins its cell).
// Filling the curtain with glyph cells instead would take thousands of cells a frame and would
// fight the stars for their cells; the small canvas costs a few thousand pixels a frame.

import { mulberry32 } from './random';

/** Screen fractions (y from the top): the aurora stays above this line. */
export const AURORA_BOTTOM = 0.5;
/** An ellipse of sky (window fractions) where the curtain fades out softly. */
export interface ClearArea {
  x: number;
  y: number;
  rx: number;
  ry: number;
}
/**
 * Default clear patch, left of the tree's top. The renderer replaces the list with one ellipse
 * per patch of sky kept for the step 7 figures (`constellationSlots`).
 */
export const AURORA_CLEAR: ClearArea = { x: 0.34, y: 0.2, rx: 0.17, ry: 0.19 };
/** Strongest opacity of the curtain: the stars behind must still show through. */
export const AURORA_MAX_ALPHA = 0.6;

/** Green lower edge, turquoise middle, violet top; soft, not neon. */
const GREEN: readonly [number, number, number] = [104, 222, 150];
const TEAL: readonly [number, number, number] = [72, 202, 204];
const VIOLET: readonly [number, number, number] = [164, 122, 238];

export interface AuroraBand {
  /** Ends of the band across the screen, and the height of its lower edge at both ends. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Size and count of the slow waves along the edge. */
  amp: number;
  waves: number;
  /** Speed of the waves, radians a second. */
  speed: number;
  phase: number;
  /** How far the curtain rises above its edge (screen fraction). */
  height: number;
  strength: number;
}

export const AURORA_BANDS: readonly AuroraBand[] = [
  { x0: -0.08, x1: 0.46, y0: 0.31, y1: 0.43, amp: 0.028, waves: 1.3, speed: 0.22, phase: 0.4, height: 0.17, strength: 0.9 },
  { x0: 0.47, x1: 1.08, y0: 0.42, y1: 0.27, amp: 0.034, waves: 1.6, speed: 0.18, phase: 2.1, height: 0.21, strength: 1 },
  { x0: 0.56, x1: 1.06, y0: 0.15, y1: 0.09, amp: 0.018, waves: 2.2, speed: 0.26, phase: 4.0, height: 0.08, strength: 0.55 },
  { x0: -0.06, x1: 0.2, y0: 0.15, y1: 0.11, amp: 0.016, waves: 2.4, speed: 0.24, phase: 5.2, height: 0.08, strength: 0.45 },
];

/** Share of the curtain left inside a clear area: dimmed behind the figures, not cut out. */
export const AURORA_CLEAR_FLOOR = 0.3;

/** AURORA_CLEAR_FLOOR inside a clear area, 0 below AURORA_BOTTOM, 1 where the aurora may show fully. */
export function auroraMask(x: number, y: number, clears: readonly ClearArea[] = [AURORA_CLEAR]): number {
  let clear = 1;
  for (const c of clears) {
    const e = Math.hypot((x - c.x) / c.rx, (y - c.y) / c.ry);
    clear = Math.min(clear, e <= 0.7 ? 0 : e >= 1.15 ? 1 : (e - 0.7) / 0.45);
  }
  const low = y >= AURORA_BOTTOM ? 0 : y <= AURORA_BOTTOM - 0.1 ? 1 : (AURORA_BOTTOM - y) / 0.1;
  return (AURORA_CLEAR_FLOOR + (1 - AURORA_CLEAR_FLOOR) * clear * clear * (3 - 2 * clear)) * low;
}

/** Fades the band in and out at its two ends. */
export function bandEnvelope(b: AuroraBand, x: number): number {
  const a = Math.min(1, Math.max(0, (x - b.x0) / 0.14));
  const z = Math.min(1, Math.max(0, (b.x1 - x) / 0.14));
  return a * a * (3 - 2 * a) * z * z * (3 - 2 * z);
}

/** Height of the band's lower edge at x and time t (seconds). */
export function bandEdge(b: AuroraBand, x: number, t: number): number {
  const k = (x - b.x0) / (b.x1 - b.x0);
  const w = b.waves * Math.PI * 2 * x;
  return b.y0 + (b.y1 - b.y0) * k + b.amp * Math.sin(w + b.phase + t * b.speed) + 0.45 * b.amp * Math.sin(2.3 * w - t * b.speed * 1.7 + 2 * b.phase);
}

/** Brightness across the curtain: vertical rays drifting slowly, and broad folds. */
function bandShimmer(b: AuroraBand, x: number, t: number): number {
  const rays = 0.5 + 0.5 * Math.sin(x * 71 + t * 0.21 + b.phase) * Math.sin(x * 29 - t * 0.13 + 2 * b.phase);
  const folds = 0.6 + 0.4 * Math.sin(x * 8.5 + t * 0.11 + b.phase);
  return rays * folds;
}

/**
 * Brightness of the curtain at a height: a sharp lower edge, then fading out upward.
 * `d` is the distance below the edge (negative above it), in screen fractions.
 */
function curtain(d: number, height: number): number {
  if (d >= 0) {
    const k = 1 - d / 0.022;
    return k > 0 ? k * k : 0;
  }
  const u = -d / height;
  if (u >= 1) return 0;
  const k = 1 - u;
  return k * (0.4 + 0.6 * k * k);
}

function mix(a: readonly number[], b: readonly number[], t: number, out: number[]): void {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

/** Curtain color at fraction u of its height (0 lower edge, 1 top). */
export function auroraColor(u: number, out: number[]): void {
  if (u < 0.22) mix(GREEN, TEAL, u / 0.22, out);
  else mix(TEAL, VIOLET, Math.min(1, (u - 0.22) / 0.5), out);
}

export interface AuroraSparkle {
  band: number;
  x: number;
  /** Fraction of the curtain's height above its edge. */
  u: number;
  phase: number;
  speed: number;
}

/** Seeded glyph sparkles spread over the bands, more on the stronger ones. */
export function createAuroraSparkles(count: number, seed = 6061): AuroraSparkle[] {
  const rng = mulberry32(seed);
  const total = AURORA_BANDS.reduce((s, b) => s + b.strength * (b.x1 - b.x0), 0);
  const out: AuroraSparkle[] = [];
  while (out.length < count) {
    let pick = rng() * total;
    let band = 0;
    while (band < AURORA_BANDS.length - 1 && pick > AURORA_BANDS[band].strength * (AURORA_BANDS[band].x1 - AURORA_BANDS[band].x0)) {
      pick -= AURORA_BANDS[band].strength * (AURORA_BANDS[band].x1 - AURORA_BANDS[band].x0);
      band++;
    }
    const b = AURORA_BANDS[band];
    out.push({
      band,
      x: b.x0 + 0.08 + rng() * (b.x1 - b.x0 - 0.16),
      u: Math.pow(rng(), 1.6) * 0.8,
      phase: rng() * Math.PI * 2,
      speed: 0.8 + 1.6 * rng(),
    });
  }
  return out;
}

/** The curtain, painted on a small canvas that the renderer stretches over the upper sky. */
export class AuroraCurtain {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private image: ImageData | null = null;
  private colEdge = new Float32Array(0);
  private colLight = new Float32Array(0);
  private readonly rgb = [0, 0, 0];

  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d')!;
  }

  /** Patches of sky the curtain keeps clear. */
  public clears: readonly ClearArea[] = [AURORA_CLEAR];

  /** Size for a window of width x height CSS px, one curtain pixel per `div` px. */
  public resize(width: number, height: number, div: number): void {
    const w = Math.max(8, Math.ceil(width / div));
    const h = Math.max(4, Math.ceil((height * AURORA_BOTTOM) / div));
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.image = this.ctx.createImageData(w, h);
    this.colEdge = new Float32Array(w * AURORA_BANDS.length);
    this.colLight = new Float32Array(w * AURORA_BANDS.length);
  }

  /** Paints the curtain at time t (seconds) with overall strength 0..1. */
  public paint(t: number, strength: number): void {
    const img = this.image;
    if (!img) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const nb = AURORA_BANDS.length;
    // Everything that depends on x only, once per column.
    for (let c = 0; c < w; c++) {
      const x = (c + 0.5) / w;
      for (let b = 0; b < nb; b++) {
        const band = AURORA_BANDS[b];
        const env = bandEnvelope(band, x);
        this.colLight[c * nb + b] = env > 0 ? env * band.strength * bandShimmer(band, x, t) : 0;
        this.colEdge[c * nb + b] = bandEdge(band, x, t);
      }
    }
    const data = img.data;
    const rgb = this.rgb;
    const yScale = AURORA_BOTTOM / h;
    for (let r = 0; r < h; r++) {
      const y = (r + 0.5) * yScale;
      for (let c = 0; c < w; c++) {
        let sum = 0;
        let cr = 0;
        let cg = 0;
        let cb = 0;
        for (let b = 0; b < nb; b++) {
          const light = this.colLight[c * nb + b];
          if (light <= 0) continue;
          const band = AURORA_BANDS[b];
          const d = y - this.colEdge[c * nb + b];
          const v = light * curtain(d, band.height);
          if (v <= 0.002) continue;
          auroraColor(d >= 0 ? 0 : -d / band.height, rgb);
          sum += v;
          cr += rgb[0] * v;
          cg += rgb[1] * v;
          cb += rgb[2] * v;
        }
        const k = (r * w + c) * 4;
        if (sum <= 0.002) {
          data[k + 3] = 0;
          continue;
        }
        const alpha = Math.min(1, sum * 1.35) * AURORA_MAX_ALPHA * strength * auroraMask((c + 0.5) / w, y, this.clears);
        data[k] = cr / sum;
        data[k + 1] = cg / sum;
        data[k + 2] = cb / sum;
        data[k + 3] = alpha * 255;
      }
    }
    this.ctx.putImageData(img, 0, 0);
  }
}
