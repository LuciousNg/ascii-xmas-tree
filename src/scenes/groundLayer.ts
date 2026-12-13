// Step 1: the patch of earth that spreads with the ripples, and the pine sprout.
// The ground is soft earth seen at a low angle: rows of short furrows ('-' '~' '+' '=') in
// pale earth tones, brightest near the tree (lit by it), a soft shadow on the tree's right,
// a few pebbles, and grass growing in clumps toward the patch's ragged rim.

import { hash01, valueNoise } from './cellGrid';
import { TREE_HEIGHT } from './treeLayer';

/** Ground patch radius in world units (the tree's widest tier is about 96). */
export const GROUND_RADIUS = 300;

/** Earth glyphs from faint to bright; the last one is a pebble. */
export const GROUND_GLYPHS = ['.', '-', '~', '+', '=', 'o'] as const;
export const GROUND_COLORS = ['#36342F', '#4F4A40', '#6E6552', '#958869', '#BBAA83', '#8E8B84'] as const;
const PEBBLE = GROUND_GLYPHS.length - 1;
export const TUFT_GLYPHS = ['"', 'v', 'w', "'"] as const;
export const TUFT_COLORS = ['#55775A', '#6F9A6A'] as const;

export interface GroundSample {
  /** Index into GROUND_GLYPHS, -1 for an empty cell. */
  level: number;
  /** Index into TUFT_GLYPHS for a grass tuft, else -1. */
  tuft: number;
}

/** Where the patch ends at this angle, as a fraction of GROUND_RADIUS: ragged, not a circle. */
function rimAt(x: number, z: number): number {
  const a = Math.atan2(z, x);
  return 0.82 + 0.1 * Math.sin(3 * a + 0.7) * 0.5 + 0.16 * valueNoise(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5, 9);
}

/**
 * The ground at world point (x, z). `front` is how far the ground has spread (fraction of
 * GROUND_RADIUS), `crests` adds bright rings at those radii (the ripples of step 1).
 */
export function groundSample(x: number, z: number, front = 2, crests: readonly number[] = []): GroundSample {
  const r01 = Math.hypot(x, z) / GROUND_RADIUS;
  const rim = rimAt(x, z);
  if (r01 > rim || r01 > front) return { level: -1, tuft: -1 };
  const edge = r01 / rim;
  // Furrows run left to right (long in x, short in z), so on screen they read as rows of dashes.
  const furrow = valueNoise(x * 0.05, z * 0.22, 5);
  const clod = valueNoise(x * 0.06, z * 0.06, 6);
  const grain = hash01(Math.round(x * 0.5), Math.round(z * 0.5), 7);
  // Lit by the tree: bright near its foot, darker toward the rim; the tree's shadow falls right.
  const lit = 1 - 0.6 * Math.pow(edge, 1.2);
  const shadow = Math.max(0, 1 - Math.hypot(x - 55, z + 15) / 80) * 0.35;
  let v = lit * (0.25 + 0.6 * furrow + 0.25 * clod) + 0.14 * (grain - 0.5) - shadow;
  // The rim breaks up into loose crumbs instead of ending on a hard line.
  if (edge > 0.8 && grain < (edge - 0.8) * 3.5) v -= 0.4;
  v *= Math.min(1, (front - r01) / 0.12);
  for (const c of crests) {
    const dist = Math.abs(r01 - c);
    if (dist < 0.05) v = Math.max(v, 0.95 - dist * 6);
  }
  // Grass in clumps toward the rim, never right under the tree.
  const clump = valueNoise(x * 0.035, z * 0.035, 11);
  const tuftOk = edge > 0.55 && clump > 0.62 && hash01(Math.round(x / 6), Math.round(z / 4), 12) < 0.3;
  const tuft = tuftOk ? Math.floor(hash01(Math.round(x), Math.round(z), 3) * TUFT_GLYPHS.length) : -1;
  if (v > 0.25 && edge < 0.9 && hash01(Math.round(x / 4), Math.round(z / 3), 13) < 0.01) return { level: PEBBLE, tuft };
  if (v > 0.74) return { level: 4, tuft };
  if (v > 0.6) return { level: 3, tuft };
  if (v > 0.46) return { level: 2, tuft };
  if (v > 0.33) return { level: 1, tuft };
  if (v > 0.22) return { level: 0, tuft };
  return { level: -1, tuft };
}

/** About 5% of the screen height once the tree scale gives 70% to TREE_HEIGHT. */
export const SPROUT_HEIGHT = (0.05 / 0.7) * TREE_HEIGHT;

/** The sprout as ASCII art, top row first; '|' is the stem. */
export const SPROUT_ART = ['^', '/^\\', '//^\\\\', '///^\\\\\\', '|'] as const;
export const SPROUT_COLORS = ['#D6FBE4', '#A8F0C4', '#7CE0A3', '#4FB57D'] as const;
export const SPROUT_STEM_COLOR = '#8A6A44';
