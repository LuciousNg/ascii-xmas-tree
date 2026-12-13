// Step 1: the ground and grass that spread with the ripples, and the pine sprout.

import { mulberry32 } from './random';
import { TREE_BASE_Y, TREE_HEIGHT } from './treeLayer';

/** Ground disc radius in world units (the tree's widest tier is about 86). */
export const GROUND_RADIUS = 200;
export const GROUND_COUNT = 900;

export const GROUND_GLYPHS = ['.', '_', '-', ':', ',', "'", '"', 'v', 'w', '/', '\\', '|'] as const;
const SOIL_GLYPHS = [0, 0, 1, 2, 3] as const;
const GRASS_GLYPHS = [4, 5, 6, 7, 8, 9, 10, 11] as const;
export const SOIL_COLORS = ['#1E2A44', '#2A3A5C', '#3E5480', '#8EA6D2'] as const;
export const GRASS_COLORS = ['#1D5A3F', '#2C7A55', '#49A877', '#7CE0A3'] as const;

export interface GroundParticles {
  count: number;
  x: Float32Array;
  z: Float32Array;
  /** Distance from the drop's impact, 0..1 of GROUND_RADIUS. */
  r01: Float32Array;
  /** Grass blade height in world units, 0 for soil. */
  blade: Float32Array;
  size: Float32Array;
  phase: Float32Array;
  glyph: Uint8Array;
  /** Index into SOIL_COLORS or GRASS_COLORS depending on `blade`. */
  color: Uint8Array;
}

export function buildGround(seed = 31, count = GROUND_COUNT): GroundParticles {
  const rng = mulberry32(seed);
  const g: GroundParticles = {
    count,
    x: new Float32Array(count),
    z: new Float32Array(count),
    r01: new Float32Array(count),
    blade: new Float32Array(count),
    size: new Float32Array(count),
    phase: new Float32Array(count),
    glyph: new Uint8Array(count),
    color: new Uint8Array(count),
  };
  for (let i = 0; i < count; i++) {
    // Denser near the tree.
    const r01 = Math.pow(rng(), 0.75);
    const a = rng() * Math.PI * 2;
    g.x[i] = Math.cos(a) * r01 * GROUND_RADIUS;
    g.z[i] = Math.sin(a) * r01 * GROUND_RADIUS;
    g.r01[i] = r01;
    g.phase[i] = rng() * Math.PI * 2;
    const grass = rng() < 0.38 * (1 - 0.6 * r01);
    if (grass) {
      g.glyph[i] = GRASS_GLYPHS[Math.floor(rng() * GRASS_GLYPHS.length)];
      g.blade[i] = 1.5 + rng() * 2.5;
      g.color[i] = Math.min(3, Math.floor(rng() * 3.4));
      g.size[i] = 2.6 + rng() * 1.1;
    } else {
      g.glyph[i] = SOIL_GLYPHS[Math.floor(rng() * SOIL_GLYPHS.length)];
      g.blade[i] = 0;
      g.color[i] = rng() < 0.08 ? 3 : Math.floor(rng() * 3);
      g.size[i] = 3.2 + rng() * 1.2;
    }
  }
  return g;
}

/** About 5% of the screen height once the tree scale gives 70% to TREE_HEIGHT. */
export const SPROUT_HEIGHT = (0.05 / 0.7) * TREE_HEIGHT;

export interface SproutGlyph {
  x: number;
  y: number;
  z: number;
  char: string;
  size: number;
  color: string;
}

/** A tiny pine: a stem and three small tiers of needles. Coordinates relative to the ground. */
export function buildSprout(): SproutGlyph[] {
  const out: SproutGlyph[] = [];
  const h = SPROUT_HEIGHT;
  for (let i = 0; i < 3; i++) {
    out.push({ x: 0, y: TREE_BASE_Y + i * h * 0.12, z: 0, char: '|', size: 3.6, color: '#6E8F5A' });
  }
  const tiers = [
    { y: 0.3, r: 0.34 },
    { y: 0.55, r: 0.26 },
    { y: 0.78, r: 0.16 },
  ];
  for (const t of tiers) {
    const n = 6;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + t.y * 3;
      out.push({
        x: Math.cos(a) * t.r * h,
        y: TREE_BASE_Y + (t.y - 0.06) * h,
        z: Math.sin(a) * t.r * h,
        char: k % 2 === 0 ? '^' : '*',
        size: 3.4,
        color: '#7CE0A3',
      });
    }
    out.push({ x: 0, y: TREE_BASE_Y + t.y * h, z: 0, char: '^', size: 4, color: '#A8F0C4' });
  }
  out.push({ x: 0, y: TREE_BASE_Y + h * 0.97, z: 0, char: '^', size: 3.6, color: '#D6FBE4' });
  return out;
}
