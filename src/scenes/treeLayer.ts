// The pine tree: a seeded generator for its shape and its glyph particles.
// World units: the ground is at TREE_BASE_Y, the tip at TREE_TOP_Y, y points up.
// The renderer scales the world so the tree is about 70% of the screen height.

import { gaussian, mulberry32, Rng } from './random';

export const TREE_SEED = 1225;
export const TREE_HEIGHT = 240;
export const TREE_BASE_Y = -120;
export const TREE_TOP_Y = TREE_BASE_Y + TREE_HEIGHT;
/** Particles generated for the tree, foliage and trunk together. */
export const TREE_PARTICLES_MAX = 5200;
/** The renderer never draws fewer than this, however slow the machine. */
export const TREE_PARTICLES_FLOOR = 1600;

/** Glyphs the tree is made of; particle `glyph` values index this list. */
export const TREE_GLYPHS = ['#', '*', 'o', '+', '.', '^'] as const;
const G_HASH = 0;
const G_STAR = 1;
const G_O = 2;
const G_PLUS = 3;
const G_DOT = 4;
const G_CARET = 5;

export const TREE_MAX_RADIUS = 0.4 * TREE_HEIGHT;
const MAX_RADIUS = TREE_MAX_RADIUS;
/** Tier radii vary by up to this fraction. */
export const TIER_RADIUS_JITTER = 0.08;
/** A branch tip hangs this fraction of the branch length below where it starts. */
const DROOP = 0.32;
/** Branches leave the trunk slightly upward before they bend down. */
const LIFT = 0.1;
/** Height of trunk showing under the lowest tier, as a fraction of the tree height. */
const TRUNK_SHOWING = 0.075;
const TRUNK_RADIUS = 0.032 * TREE_HEIGHT;
const TIER_SPAN = 1.25;
const TRUNK_SHARE = 0.035;
/** About 5% of the foliage sits at branch tips and is snow white. */
const SNOW_TIP = 0.8;
const SNOW_CHANCE = 0.33;

export interface TreeTier {
  index: number;
  /** Height where the tier's lowest branches leave the trunk. */
  yBottom: number;
  /** Height of the tier's own tip (the tier is a drooping cone). */
  yTop: number;
  /** Length of the tier's longest branches. */
  radius: number;
  /** The tier's axis is shifted a little so the tree is not perfectly symmetric. */
  offsetX: number;
  offsetZ: number;
  /** Phases of the ragged edge. */
  edge: readonly [number, number, number];
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Tree outline for anything that sits on the foliage (baubles now, the light string in G4).
 * Angles are in the tree's own frame (before it rotates), 0 along +x, PI/2 along +z.
 */
export interface TreeShape {
  readonly seed: number;
  readonly baseY: number;
  readonly topY: number;
  readonly height: number;
  /** Lowest point of the foliage (the drooping rim of the bottom tier). */
  readonly foliageBottomY: number;
  readonly trunkRadius: number;
  readonly tiers: readonly TreeTier[];
  /** Outer radius of the foliage at height y and angle, measured from the tier's axis; 0 outside the foliage. */
  radiusAt(y: number, angle: number): number;
  /** Point on the outer surface; `outset` pushes it outward (1 = on the branch tips). */
  surfacePoint(y: number, angle: number, outset?: number): Vec3;
  /** Highest point of the tree, where the star sits. */
  tip(): Vec3;
}

export interface TreeParticles {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** 0 deep inside (dark), 1 at the branch tip (light). */
  shade: Float32Array;
  /** Normalized height, 0 on the ground, 1 at the tip. */
  h: Float32Array;
  /** Glyph size in world units. */
  size: Float32Array;
  phase: Float32Array;
  /** Index into TREE_GLYPHS. */
  glyph: Uint8Array;
  /** 1 for the snow-white tips. */
  snow: Uint8Array;
  /** 1 for trunk particles. */
  trunk: Uint8Array;
}

export interface TreeModel {
  shape: TreeShape;
  particles: TreeParticles;
}

function edgeFactor(tier: TreeTier, angle: number): number {
  const [a, b, c] = tier.edge;
  return 1 + 0.05 * Math.sin(5 * angle + a) + 0.035 * Math.sin(9 * angle + b) + 0.025 * Math.sin(14 * angle + c);
}

function branchLength(tier: TreeTier, u: number): number {
  return tier.radius * Math.pow(1 - u, 0.8);
}

/** Height reached by the tip of a branch that starts at fraction u of the tier. */
function tipHeight(tier: TreeTier, u: number): number {
  return tier.yBottom + u * (tier.yTop - tier.yBottom) - DROOP * branchLength(tier, u);
}

/** Radius of one tier at height y (0 outside it). The tip height grows with u, so bisect. */
function tierRadiusAt(tier: TreeTier, y: number, angle: number): number {
  if (y < tipHeight(tier, 0) || y > tier.yTop) return 0;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (tipHeight(tier, mid) < y) lo = mid;
    else hi = mid;
  }
  return branchLength(tier, (lo + hi) / 2) * edgeFactor(tier, angle);
}

function buildTiers(rng: Rng): { tiers: TreeTier[]; tierCount: number } {
  const tierCount = rng() < 0.5 ? 6 : 7;
  const r0 = MAX_RADIUS * (1 + (rng() * 2 - 1) * TIER_RADIUS_JITTER);
  const y0 = TREE_BASE_Y + TRUNK_SHOWING * TREE_HEIGHT + DROOP * r0;
  const step = (TREE_TOP_Y - y0) / (tierCount - 1 + TIER_SPAN);
  const tiers: TreeTier[] = [];
  for (let i = 0; i < tierCount; i++) {
    const yBottom = y0 + i * step;
    const yTop = Math.min(TREE_TOP_Y, yBottom + TIER_SPAN * step);
    const taper = Math.pow((TREE_TOP_Y - yBottom) / (TREE_TOP_Y - y0), 0.95);
    const jitter = i === 0 ? r0 / MAX_RADIUS : 1 + (rng() * 2 - 1) * TIER_RADIUS_JITTER;
    // Upper tiers keep a minimum so the top does not turn into a needle.
    const radius = Math.max(0.1 * MAX_RADIUS, MAX_RADIUS * taper * jitter);
    const shift = 0.012 * TREE_HEIGHT * (1 - i / tierCount);
    tiers.push({
      index: i,
      yBottom,
      yTop,
      radius,
      offsetX: (rng() * 2 - 1) * shift,
      offsetZ: (rng() * 2 - 1) * shift,
      edge: [rng() * 6.283, rng() * 6.283, rng() * 6.283],
    });
  }
  return { tiers, tierCount };
}

function createShape(seed: number, tiers: TreeTier[]): TreeShape {
  const top = tiers[tiers.length - 1];
  const bestTier = (y: number, angle: number): [TreeTier | null, number] => {
    let best: TreeTier | null = null;
    let bestR = 0;
    for (const tier of tiers) {
      const r = tierRadiusAt(tier, y, angle);
      if (r > bestR) {
        bestR = r;
        best = tier;
      }
    }
    return [best, bestR];
  };
  return {
    seed,
    baseY: TREE_BASE_Y,
    topY: TREE_TOP_Y,
    height: TREE_HEIGHT,
    foliageBottomY: tipHeight(tiers[0], 0),
    trunkRadius: TRUNK_RADIUS,
    tiers,
    radiusAt: (y, angle) => bestTier(y, angle)[1],
    surfacePoint: (y, angle, outset = 1) => {
      const [tier, r] = bestTier(y, angle);
      const ox = tier ? tier.offsetX : 0;
      const oz = tier ? tier.offsetZ : 0;
      const radius = Math.max(r, y < TREE_TOP_Y ? TRUNK_RADIUS : 0) * outset;
      return { x: ox + Math.cos(angle) * radius, y, z: oz + Math.sin(angle) * radius };
    },
    tip: () => ({ x: top.offsetX, y: TREE_TOP_Y, z: top.offsetZ }),
  };
}

function allocParticles(count: number): TreeParticles {
  return {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    shade: new Float32Array(count),
    h: new Float32Array(count),
    size: new Float32Array(count),
    phase: new Float32Array(count),
    glyph: new Uint8Array(count),
    snow: new Uint8Array(count),
    trunk: new Uint8Array(count),
  };
}

function foliageGlyph(s: number, rng: Rng): number {
  if (s < 0.35) return G_HASH;
  if (s < 0.6) return rng() < 0.5 ? G_STAR : G_O;
  if (s < 0.82) return G_PLUS;
  return rng() < 0.6 ? G_CARET : G_DOT;
}

/**
 * Builds the tree for a seed. The particle order is shuffled, so drawing only the first N
 * particles gives an even thinner tree (used when the frame rate drops).
 */
export function buildTree(seed = TREE_SEED, count = TREE_PARTICLES_MAX): TreeModel {
  const rng = mulberry32(seed);
  const { tiers } = buildTiers(rng);
  const shape = createShape(seed, tiers);
  const p = allocParticles(count);
  let n = 0;

  const put = (x: number, y: number, z: number, shade: number, size: number, glyph: number, snow: boolean, trunk: boolean) => {
    p.x[n] = x;
    p.y[n] = y;
    p.z[n] = z;
    p.shade[n] = shade;
    p.h[n] = (y - TREE_BASE_Y) / TREE_HEIGHT;
    p.size[n] = size;
    p.phase[n] = rng() * Math.PI * 2;
    p.glyph[n] = glyph;
    p.snow[n] = snow ? 1 : 0;
    p.trunk[n] = trunk ? 1 : 0;
    n++;
  };

  // Trunk: a short cylinder; most of it hides inside the lowest tiers.
  const trunkCount = Math.round(count * TRUNK_SHARE);
  const trunkTop = tiers[0].yBottom + 0.35 * (tiers[1].yBottom - tiers[0].yBottom);
  for (let i = 0; i < trunkCount; i++) {
    const a = rng() * Math.PI * 2;
    const y = TREE_BASE_Y + Math.pow(rng(), 1.4) * (trunkTop - TREE_BASE_Y);
    const r = TRUNK_RADIUS * (0.85 + 0.15 * rng());
    put(Math.cos(a) * r, y, Math.sin(a) * r, rng(), 4.4, G_HASH, false, true);
  }

  // Foliage: per tier, branches that leave the trunk, bend down and fan out.
  const weights = tiers.map((t) => t.radius * t.radius * (t.yTop - t.yBottom));
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const foliageCount = count - trunkCount;
  tiers.forEach((tier, ti) => {
    const tierCount = ti === tiers.length - 1 ? count - n : Math.round((foliageCount * weights[ti]) / weightSum);
    const branches = Math.max(8, Math.round(10 + 26 * (tier.radius / MAX_RADIUS)));
    const perBranch = Math.ceil(tierCount / branches);
    let left = tierCount;
    for (let b = 0; b < branches && left > 0; b++) {
      // Most branches leave from the bottom of the tier: that makes the drooping skirt.
      const u = Math.pow((b + rng()) / branches, 2);
      const angle = b * 2.39996 + rng() * 0.3 + ti;
      const yA = tier.yBottom + u * (tier.yTop - tier.yBottom);
      const len = branchLength(tier, u) * edgeFactor(tier, angle) * (1 + 0.05 * gaussian(rng));
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const m = Math.min(perBranch, left);
      left -= m;
      for (let k = 0; k < m; k++) {
        // Denser toward the trunk.
        const s = Math.pow(rng(), 1.35);
        const along = s * len;
        const side = gaussian(rng) * (0.04 + 0.12 * s) * len;
        const lift = gaussian(rng) * (0.02 + 0.035 * s) * len;
        const y = yA + len * (LIFT * s - (LIFT + DROOP) * s * s) + lift;
        const x = tier.offsetX + ca * along - sa * side;
        const z = tier.offsetZ + sa * along + ca * side;
        const snow = s > SNOW_TIP && rng() < SNOW_CHANCE;
        // Darker toward the top of each tier, so the skirts read as separate layers.
        const shade = Math.min(1, Math.max(0, (s * 0.9 + 0.15 * (rng() - 0.3)) * (1 - 0.3 * u)));
        const glyph = snow ? (rng() < 0.5 ? G_STAR : G_DOT) : foliageGlyph(s, rng);
        put(x, y, z, shade, snow ? 3.6 : 4.3 + 1.6 * (1 - s), glyph, snow, false);
      }
    }
  });

  // Fisher-Yates over every column so any prefix is an even sample of the whole tree.
  const cols = [p.x, p.y, p.z, p.shade, p.h, p.size, p.phase, p.glyph, p.snow, p.trunk];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    for (const col of cols) {
      const tmp = col[i];
      col[i] = col[j];
      col[j] = tmp;
    }
  }
  p.count = n;
  return { shape, particles: p };
}

export interface Ornament extends Vec3 {
  /** 0-based order in which the bauble appears. */
  order: number;
}

export const ORNAMENT_COUNT = 18;
export const ORNAMENT_COLOR = '#D62839';

/** Red baubles spread over the surface, from low to high, in a seeded random order of appearance. */
export function buildOrnaments(shape: TreeShape, seed = TREE_SEED + 7, count = ORNAMENT_COUNT): Ornament[] {
  const rng = mulberry32(seed);
  const low = shape.foliageBottomY + 0.06 * shape.height;
  const high = shape.topY - 0.16 * shape.height;
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((ord, i) => {
    // Lower part gets more baubles, like the surface area.
    const t = Math.sqrt((i + 0.5) / count);
    const y = high - t * (high - low) + (rng() - 0.5) * 6;
    const angle = i * 2.39996 + rng() * 0.5;
    return { ...shape.surfacePoint(y, angle, 0.97), order: ord };
  });
}
