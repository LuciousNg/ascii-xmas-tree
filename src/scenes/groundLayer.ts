// Step 1: the patch of earth that spreads with the ripples, and the pine sprout.
// The ground is soft earth seen at a low angle: rows of short furrows ('-' '~' '+' '=') in
// pale earth tones, brightest near the tree (lit by it), a soft shadow on the tree's right,
// a few pebbles, and grass growing in clumps toward the patch's ragged rim.

import { hash01, valueNoise } from './cellGrid';
import { TREE_HEIGHT } from './treeLayer';

/** Ground patch radius in world units (the tree's widest tier is about 96). */
export const GROUND_RADIUS = 300;

/** Earth glyphs from faint to bright; the last one is a pebble. */
export const GROUND_GLYPHS = ['-', '~', '-', '+', '=', 'o'] as const;
/** Close steps from a dim earth to a pale one: the soil reads as one surface, not bright stripes on black. */
export const GROUND_COLORS = ['#3F3B33', '#4D483D', '#5E574A', '#726957', '#8D8268', '#8E8B84'] as const;
const PEBBLE = GROUND_GLYPHS.length - 1;
export const TUFT_GLYPHS = ['v', 'w', '"', 'V'] as const;
export const TUFT_COLORS = ['#6E9D63', '#8DBE76', '#5F8C58'] as const;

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

/** Distance between arcs and length of one arc piece, world units. */
const ARC_GAP = 9;
const ARC_PIECE = 13;

/** Value noise along the circle of ring `ring`, periodic so it has no seam. */
function ringNoise(a01: number, ring: number, r: number, seed: number): number {
  const pieces = Math.max(6, Math.round((2 * Math.PI * r) / ARC_PIECE));
  const x = a01 * pieces;
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const h0 = hash01(((i % pieces) + pieces) % pieces, ring, seed);
  const h1 = hash01((((i + 1) % pieces) + pieces) % pieces, ring, seed);
  return h0 + (h1 - h0) * u;
}

/** Concentric broken arcs: bright in the middle of each ring band, pieces switched on and off. */
function arcNoise(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const a01 = Math.atan2(z, x) / (2 * Math.PI) + 0.5;
  const pos = r / ARC_GAP;
  const ring = Math.floor(pos);
  const band = 1 - Math.abs(pos - ring - 0.5) * 2;
  const piece = ringNoise(a01, ring, Math.max(r, ARC_GAP), 5);
  return Math.pow(band, 0.6) * (0.25 + 0.75 * piece);
}

/** What the ground holds at a point, before the spreading of step 1 is applied. */
export interface GroundField {
  /** Brightness of the earth, -1 outside the patch. */
  v: number;
  /** Index into TUFT_GLYPHS for a grass tuft, else -1. */
  tuft: number;
  pebble: boolean;
}

/** The ground at world point (x, z) in the tree's own frame (it turns with the tree). */
export function groundField(x: number, z: number): GroundField {
  const r01 = Math.hypot(x, z) / GROUND_RADIUS;
  const rim = rimAt(x, z);
  if (r01 > rim) return { v: -1, tuft: -1, pebble: false };
  const edge = r01 / rim;
  // Broken arcs around the tree, like the video: rows of dashes that look the same from any
  // side, so the ground can turn with the tree without its pattern falling apart.
  const furrow = arcNoise(x, z);
  const clod = valueNoise(x * 0.06, z * 0.06, 6);
  const crumb = valueNoise(x * 0.18, z * 0.18, 7);
  // Lit by the tree: bright near its foot, darker toward the rim; the tree's shadow falls right.
  const lit = 1 - 0.6 * Math.pow(edge, 1.2);
  // No per-point grain: as the ground turns, grain would make cells flicker every frame.
  // Furrows and clods are gentle variations on a filled surface, so few cells are left empty.
  let v = lit * (0.42 + 0.38 * furrow + 0.24 * clod);
  // The rim breaks up into loose crumbs instead of ending on a hard line.
  if (edge > 0.8 && crumb < (edge - 0.8) * 3.5) v -= 0.4;
  // Grass in clumps toward the rim, never right under the tree.
  const clump = valueNoise(x * 0.035, z * 0.035, 11);
  const tuftOk = edge > 0.5 && clump > 0.58 && hash01(Math.round(x / 5), Math.round(z / 3), 12) < 0.4;
  const tuft = tuftOk ? Math.floor(hash01(Math.round(x), Math.round(z), 3) * TUFT_GLYPHS.length) : -1;
  const pebble = edge < 0.9 && hash01(Math.round(x / 4), Math.round(z / 3), 13) < 0.01;
  return { v: Math.max(0, v), tuft, pebble };
}

/** The tree's shadow on the ground, in the world (it does not turn): falls to the right. */
export function groundShadow(x: number, z: number): number {
  return Math.max(0, 1 - Math.hypot(x - 55, z + 15) / 80) * 0.35;
}

/**
 * Glyph level for a ground value at radius r01 (fraction of GROUND_RADIUS): -1 for an empty
 * cell. `front` is how far the ground has spread, `crests` adds bright rings at those radii
 * (the ripples of step 1).
 */
export function groundLevel(v: number, pebble: boolean, r01: number, front = 2, crests: readonly number[] = []): number {
  if (v < 0 || r01 > front) return -1;
  let w = v * Math.min(1, (front - r01) / 0.12);
  for (const c of crests) {
    const dist = Math.abs(r01 - c);
    if (dist < 0.05) w = Math.max(w, 0.95 - dist * 6);
  }
  if (pebble && w > 0.25) return PEBBLE;
  if (w > 0.74) return 4;
  if (w > 0.6) return 3;
  if (w > 0.46) return 2;
  if (w > 0.32) return 1;
  if (w > 0.14) return 0;
  return -1;
}

/** The ground at world point (x, z): the field and its level together. */
export function groundSample(x: number, z: number, front = 2, crests: readonly number[] = []): GroundSample {
  const f = groundField(x, z);
  if (f.v < 0) return { level: -1, tuft: -1 };
  const v = Math.max(0, f.v - groundShadow(x, z));
  return { level: groundLevel(v, f.pebble, Math.hypot(x, z) / GROUND_RADIUS, front, crests), tuft: f.tuft };
}

/** About 5% of the screen height once the tree scale gives 70% to TREE_HEIGHT. */
export const SPROUT_HEIGHT = (0.05 / 0.7) * TREE_HEIGHT;

/** The sprout as ASCII art, top row first; '|' is the stem. */
export const SPROUT_ART = ['^', '/^\\', '//^\\\\', '///^\\\\\\', '|'] as const;
export const SPROUT_COLORS = ['#D6FBE4', '#A8F0C4', '#7CE0A3', '#4FB57D'] as const;
export const SPROUT_STEM_COLOR = '#8A6A44';
