// The pine tree: a seeded generator for its shape, and its rasterizer onto the character grid.
// World units: the ground is at TREE_BASE_Y, the tip at TREE_TOP_Y, y points up.
// The renderer scales the world so the tree is about 70% of the screen height.

import { Camera, CellGrid, hash01, KIND_TREE, valueNoise } from './cellGrid';
import { mulberry32, Rng } from './random';
import { foliageReveal, smoothstep, themeSpreadWeight, TRUNK_SHOWING, trunkReveal } from './timeline';

export const TREE_SEED = 1225;
export const TREE_HEIGHT = 240;
export const TREE_BASE_Y = -120;
export const TREE_TOP_Y = TREE_BASE_Y + TREE_HEIGHT;
/** The renderer makes cells bigger on a slow machine, never past this many tree cells. */
export const TREE_CELLS_FLOOR = 1600;

/**
 * Foliage glyphs from dark to light; the rasterizer picks one by brightness. Only the deepest
 * shade uses thin glyphs; the rest are dense and have no closed holes ('o', '0', '8', '@' each
 * leave a black dot in the middle, which reads as noise over the whole tree).
 */
export const TREE_RAMP = ['+', '*', 'x', '%', 'X', '#', '%', '#', 'X', '#'] as const;
/** Foliage color levels from dark (in shadow) to light (lit tips). */
export const TREE_SHADE_LEVELS = 14;
export const TRUNK_COLORS = ['#24150D', '#3B2416', '#5A3820', '#7A4E2C'] as const;
/** Snow lying on the tiers, from its shaded side (cool blue, lit by the sky) to its lit side. */
export const SNOW_COLORS = ['#6E86A6', '#A3BAD3', '#D5E3EF', '#F3F8FC'] as const;
/** Snow glyphs: lighter flakes at the end of a drift, packed snow inside it (no closed holes, which show as dark dots). */
export const SNOW_GLYPHS = ['*', '%', '#', '#'] as const;

export const TREE_MAX_RADIUS = 0.4 * TREE_HEIGHT;
const MAX_RADIUS = TREE_MAX_RADIUS;
/** Tier radii vary by up to this fraction. */
export const TIER_RADIUS_JITTER = 0.08;
/** A branch tip hangs this fraction of the branch length below where it starts. */
const DROOP = 0.26;
const TRUNK_RADIUS = 0.04 * TREE_HEIGHT;
const TIER_SPAN = 1.22;

/** Light comes from the upper left, slightly in front: the left side is lit, the right in shade. */
export const LIGHT = (() => {
  const v = [-0.9, 0.35, 0.55];
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / l);
})();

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

export function edgeFactor(tier: TreeTier, angle: number): number {
  const [a, b, c] = tier.edge;
  return 1 + 0.05 * Math.sin(5 * angle + a) + 0.035 * Math.sin(9 * angle + b) + 0.025 * Math.sin(14 * angle + c);
}

const EDGE_BINS = 2048;
const edgeTables = new WeakMap<TreeTier, Float32Array>();

/**
 * edgeFactor from a table (built once per tier), interpolated: the same values to within 1e-5,
 * without three sines per sample. The edge repeats every turn, so the table wraps exactly.
 */
function edgeLookup(tier: TreeTier, angle: number): number {
  let t = edgeTables.get(tier);
  if (!t) {
    t = new Float32Array(EDGE_BINS + 1);
    for (let i = 0; i <= EDGE_BINS; i++) t[i] = edgeFactor(tier, (i / EDGE_BINS) * Math.PI * 2);
    edgeTables.set(tier, t);
  }
  let x = (angle / (Math.PI * 2)) * EDGE_BINS;
  x -= Math.floor(x / EDGE_BINS) * EDGE_BINS;
  const i = Math.floor(x);
  const f = x - i;
  return t[i] + (t[i + 1] - t[i]) * f;
}

function branchLength(tier: TreeTier, u: number): number {
  // A gentle skirt, its lowest rim rounded under instead of ending on a sharp corner.
  const round = u < 0.14 ? 1 - 0.12 * Math.pow(1 - u / 0.14, 2) : 1;
  return tier.radius * Math.pow(1 - u, 0.95) * round;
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

function buildTiers(rng: Rng): TreeTier[] {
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
  return tiers;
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

/** Builds the tree shape for a seed: 6 or 7 drooping, ragged tiers on a short trunk. */
export function buildTree(seed = TREE_SEED): TreeShape {
  return createShape(seed, buildTiers(mulberry32(seed)));
}

/** Atlas ids the rasterizer writes into the grid. */
export interface TreePalette {
  /** One id per TREE_RAMP glyph. */
  ramp: readonly number[];
  /** TREE_SHADE_LEVELS ids, dark to light. */
  shades: readonly number[];
  /** Ids for TRUNK_COLORS. */
  trunk: readonly number[];
  trunkChar: number;
  /** One id per SNOW_GLYPHS glyph. */
  snowChars: readonly number[];
  /** Ids for SNOW_COLORS. */
  snowShades: readonly number[];
  /** Glyphs and color of foliage that is just forming behind the sweep. */
  formChars: readonly number[];
  formColor: number;
}

export interface TreeRasterState {
  /** Step 2 timeline (1 = complete). */
  growth: number;
  /** Overall opacity. */
  presence: number;
  /** Colors the tree is turning away from, and how far the new ones have spread (1 = done). */
  from?: TreePalette;
  spread?: number;
}

/**
 * Draws the tree's visible surface into the grid: each tier is a drooping cone sampled
 * about twice per cell over its front half, lit from the upper left, with a needle texture
 * that turns with the tree. Returns the number of samples written.
 */
export function rasterTree(shape: TreeShape, cam: Camera, grid: CellGrid, pal: TreePalette, st: TreeRasterState): number {
  const g = st.growth;
  if (st.presence < 0.01) return 0;
  const cw = grid.cw;
  const ch = grid.ch;
  const rot = cam.rotY;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const ramp = pal.ramp;
  const nRamp = ramp.length;
  const shades = pal.shades;
  const nShade = shades.length;
  const [lx, ly, lz] = LIGHT;
  let written = 0;

  // Trunk: a cylinder from the ground to just inside the lowest tier, formed by the same climb
  // as the foliage, so the tree grows as one piece.
  const sweepT = g < 1;
  if (st.presence > 0.01) {
    const top = shape.foliageBottomY + 0.04 * TREE_HEIGHT;
    const hPx = (top - TREE_BASE_Y) * cam.unitPx;
    const nY = Math.max(2, Math.ceil((hPx / ch) * 2));
    const nA = Math.max(4, Math.ceil(((Math.PI * TRUNK_RADIUS * cam.unitPx) / cw) * 2));
    for (let i = 0; i < nY; i++) {
      const y = TREE_BASE_Y + ((i + 0.5) / nY) * (top - TREE_BASE_Y);
      const trunkAlpha = st.presence * (sweepT ? trunkReveal(g, (y - TREE_BASE_Y) / TREE_HEIGHT) : 1);
      if (trunkAlpha <= 0.01) continue;
      for (let j = 0; j <= nA; j++) {
        const phi = (j / nA) * Math.PI;
        const c = Math.cos(phi);
        const s = Math.sin(phi);
        if (!cam.projectView(c * TRUNK_RADIUS, y, s * TRUNK_RADIUS)) continue;
        if (!grid.accepts(cam.sx, cam.sy, cam.depth)) continue;
        const d = c * lx + s * lz;
        const b = Math.max(0, Math.min(0.999, 0.2 + 0.75 * d + 0.2 * (hash01(j, i, 77) - 0.5)));
        const color = pal.trunk[Math.floor(b * pal.trunk.length)];
        if (grid.plotAt(cam.sx, cam.sy, cam.depth, pal.trunkChar, color, trunkAlpha, 0, KIND_TREE)) written++;
      }
    }
  }

  const sweep = g < 1;
  const tiers = shape.tiers;
  for (const tier of tiers) {
    // Where the skirt of the tier above covers this one: the band just under that rim gets a
    // soft shadow, so each tier reads apart from the next without a hard dark line.
    const above = tiers[tier.index + 1];
    let uCover = 1;
    if (above) {
      const rimY = tipHeight(above, 0);
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2;
        if (tipHeight(tier, mid) < rimY) lo = mid;
        else hi = mid;
      }
      uCover = (lo + hi) / 2;
    }
    const tipY0 = tipHeight(tier, 0);
    const slantPx = Math.hypot(tier.radius, tier.yTop - tipY0) * cam.unitPx;
    const nU = Math.max(3, Math.ceil((slantPx / ch) * 1.9));
    // Tier offsets turn with the tree.
    const ox = tier.offsetX * cosR - tier.offsetZ * sinR;
    const oz = tier.offsetX * sinR + tier.offsetZ * cosR;
    for (let k = 0; k < nU; k++) {
      const u = (k + 0.5) / nU;
      const r = branchLength(tier, u);
      const y = tipHeight(tier, u);
      const hN = (y - TREE_BASE_Y) / TREE_HEIGHT;
      const reveal = sweep ? foliageReveal(g, hN) : 1;
      if (reveal <= 0) continue;
      // New colors coming down from the tip: above the band all new, below all old, and in the
      // band each sample picks one by a hash fixed to the tree, so the edge is soft and still.
      const wNew = st.from && st.spread !== undefined ? themeSpreadWeight(st.spread, hN) : 1;
      // Surface slope in the (radius, height) plane, for the normal.
      const du = 0.01;
      const u2 = Math.min(0.995, u + du);
      // From the unrounded profile: the rounded lip faces down and would turn into a dark seam.
      const dr = tier.radius * (Math.pow(1 - u2, 0.95) - Math.pow(1 - u, 0.95));
      const dy = u2 * (tier.yTop - tier.yBottom) - u * (tier.yTop - tier.yBottom) - DROOP * dr;
      const len = Math.hypot(dr, dy) || 1;
      const nr = dy / len;
      const ny = -dr / len;
      // A bright rim on each tier (the branch tips catch the light), and a clear shadow band
      // under the tier above: together they draw the line between two tiers.
      const rimLight = Math.pow(1 - u, 4) * 0.3;
      // The band reaches well down the tier: the part right under the rim is hidden by the
      // drooping skirt, so only a wide gradient shows as a lit edge falling into shade.
      const below = above ? smoothstep(0.1, 1, u / uCover) : 0;
      const rimShade = 0.52 * below * below;
      const nA = Math.max(4, Math.ceil(((Math.PI * r * cam.unitPx) / cw) * 1.7));
      const span = Math.PI + 0.3;
      for (let j = 0; j <= nA; j++) {
        const phi = -0.15 + (j / nA) * span;
        const theta = phi - rot;
        const re = r * edgeLookup(tier, theta);
        const c = Math.cos(phi);
        const s = Math.sin(phi);
        if (!cam.projectView(ox + c * re, y, oz + s * re)) continue;
        // Hidden by something nearer (a lower tier's front, a gift): skip the shading entirely.
        if (!grid.accepts(cam.sx, cam.sy, cam.depth)) continue;
        const d = nr * c * lx + ny * ly + nr * s * lz;
        // Needle texture fixed to the tree, so it turns with it.
        const ta = Math.floor((((theta % 6.2832) + 6.2832) % 6.2832) * (8 + 26 * (r / MAX_RADIUS)));
        const tex = hash01(ta, k, tier.index * 31 + 5);
        // Clumps of branches, also fixed to the tree: lighter and darker masses, not flat bands.
        const clump = valueNoise(theta * 2.6 + tier.index * 7.3, u * 3.2, 17) - 0.5;
        // Wrapped light: it reaches a little past the side facing away, so the tree turns from
        // lit (left) through the front into shade (right) as one smooth gradient, without a
        // hard line where the light ends. The curve keeps the shade side deep but still green.
        const lit = Math.pow(Math.min(1, Math.max(0, (d + 0.22) / 1.22)), 1.45);
        // The shadow is softer on the dark side, where there is little light to take away; the
        // lit side stays short of the top of the ramp, so only the lit tips reach the palest tone.
        const b =
          0.12 +
          0.86 * lit +
          rimLight * (0.45 + 0.55 * lit) -
          rimShade * (0.6 + 0.4 * lit) +
          0.26 * clump * (0.35 + lit) +
          0.1 * (tex - 0.5);
        // Snow lies along the rim of each tier, on the branch tips: a thin, mostly unbroken line
        // that thickens a little where it drifts, and caps the top tier; it never spreads over
        // the middle of a tier.
        const top = tier.index === tiers.length - 1;
        const sn = valueNoise(theta * 4.2 + tier.index * 5.1, tier.index * 1.7, 23);
        const drift = (sn - 0.3) / 0.7;
        const snowy = top ? u > 0.62 + 0.25 * (1 - sn) : drift > 0 && u < 0.022 + 0.08 * drift;
        let char: number;
        let color: number;
        let glow = 0;
        let alpha = st.presence;
        const pick = wNew >= 1 || (wNew > 0 && hash01(ta, k, 91 + tier.index) < wNew) ? pal : st.from!;
        const shades = pick.shades;
        if (reveal < 1) {
          // Just reached by the ring: the foliage fades in from dim, with a few sparkles.
          if (tex > 0.88) {
            char = pal.formChars[Math.floor(((tex - 0.88) / 0.12) * pal.formChars.length) % pal.formChars.length];
            color = pick.formColor;
            glow = 1;
            alpha *= 0.4 + 0.6 * (1 - reveal);
          } else {
            const bb = Math.max(0, Math.min(0.999, b * (0.45 + 0.55 * reveal)));
            char = ramp[Math.floor(bb * nRamp)];
            color = shades[Math.floor(bb * nShade)];
            alpha *= 0.2 + 0.8 * reveal;
          }
        } else if (snowy) {
          // Packed in the middle of a drift, lighter flakes at its ends.
          const depthIn = top ? 1 : Math.min(1, drift * 2.2);
          const sb = 0.22 + 0.78 * lit + 0.08 * (tex - 0.5);
          const si = sb < 0 ? 0 : sb > 0.999 ? 0.999 : sb;
          const gi = Math.floor(depthIn * (pal.snowChars.length - 0.01) + (tex - 0.5) * 0.8);
          char = pal.snowChars[gi < 0 ? 0 : gi >= pal.snowChars.length ? pal.snowChars.length - 1 : gi];
          color = pal.snowShades[Math.floor(si * pal.snowShades.length)];
          if (si > 0.97 && depthIn > 0.8) glow = 1;
        } else {
          const bb = b < 0 ? 0 : b > 0.999 ? 0.999 : b;
          // Neighboring glyphs vary a little around the brightness, like needles.
          const gi = Math.floor(bb * nRamp + (tex - 0.5) * 0.5);
          char = ramp[gi < 0 ? 0 : gi >= nRamp ? nRamp - 1 : gi];
          // No halo on the foliage itself: the lights, baubles and star are what glow.
          color = shades[Math.floor(bb * nShade)];
        }
        if (grid.plotAt(cam.sx, cam.sy, cam.depth, char, color, alpha, glow, KIND_TREE)) written++;
      }
    }
  }
  return written;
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
