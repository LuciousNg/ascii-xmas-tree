// Step 1: the ground disc that spreads with the ripples, and the pine sprout.
// The ground is soft earth drawn as rings of glyphs ('=' '+' '-' '.') in pale sand tones,
// with a few small grass tufts; it lies flat around the tree's foot.

import { hash01, valueNoise } from './cellGrid';
import { TREE_HEIGHT } from './treeLayer';

/** Ground disc radius in world units (the tree's widest tier is about 96). */
export const GROUND_RADIUS = 300;

/** Ground glyphs from faint to bright, then the grass tuft glyphs. */
export const GROUND_GLYPHS = ['.', '-', '+', '='] as const;
export const GROUND_COLORS = ['#3E3F44', '#66624F', '#948B6A', '#C2B585'] as const;
export const TUFT_GLYPHS = ['"', 'v', 'w', "'"] as const;
export const TUFT_COLORS = ['#55775A', '#6F9A6A'] as const;
/** Distance between ground rings, world units. */
const RING_GAP = 24;

export interface GroundSample {
  /** Index into GROUND_GLYPHS, -1 for an empty cell. */
  level: number;
  /** Index into TUFT_GLYPHS for a grass tuft, else -1. */
  tuft: number;
}

/**
 * The ground at world point (x, z): concentric rings around the tree broken up by noise, so it
 * reads as raked earth in rows of glyphs. `front` is how far the ground has spread (fraction of
 * GROUND_RADIUS), `crest` adds a bright ring at that radius (the ripples of step 1).
 */
export function groundSample(x: number, z: number, front = 2, crests: readonly number[] = []): GroundSample {
  const r = Math.hypot(x, z);
  const r01 = r / GROUND_RADIUS;
  const edge = 0.9 + 0.12 * valueNoise(x * 0.02, z * 0.02, 9);
  if (r01 > edge || r01 > front) return { level: -1, tuft: -1 };
  const warp = valueNoise(x * 0.012, z * 0.012, 3) + 0.5 * valueNoise(x * 0.03, z * 0.03, 4);
  const band = 0.5 + 0.5 * Math.cos((2 * Math.PI * r) / RING_GAP + warp * 5);
  const breakup = 0.65 * valueNoise(x * 0.045, z * 0.11, 5) + 0.35 * valueNoise(x * 0.16, z * 0.3, 6);
  let v = band * 0.6 + breakup * 0.6 - 0.12;
  // Fainter toward the rim and in the freshly reached band.
  v *= 1 - 0.45 * Math.pow(r01 / edge, 3);
  v *= Math.min(1, (front - r01) / 0.12);
  for (const c of crests) {
    const dist = Math.abs(r01 - c);
    if (dist < 0.05) v = Math.max(v, 0.95 - dist * 6);
  }
  const tuft = r01 > 0.32 && hash01(Math.round(x / 7), Math.round(z / 5), 11) < 0.035 ? Math.floor(hash01(Math.round(x), 3) * 4) : -1;
  if (v > 0.8) return { level: 3, tuft };
  if (v > 0.62) return { level: 2, tuft };
  if (v > 0.47) return { level: 1, tuft };
  if (v > 0.36) return { level: 0, tuft };
  return { level: -1, tuft };
}

/** About 5% of the screen height once the tree scale gives 70% to TREE_HEIGHT. */
export const SPROUT_HEIGHT = (0.05 / 0.7) * TREE_HEIGHT;

/** The sprout as ASCII art, top row first; '|' is the stem. */
export const SPROUT_ART = ['^', '/^\\', '//^\\\\', '///^\\\\\\', '|'] as const;
export const SPROUT_COLORS = ['#D6FBE4', '#A8F0C4', '#7CE0A3', '#4FB57D'] as const;
export const SPROUT_STEM_COLOR = '#8A6A44';
