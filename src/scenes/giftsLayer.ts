// Step 5: gift boxes around the foot of the tree. The layout is fixed by a seed and lives in the
// tree's own frame, so the boxes turn with the tree and the ground and stay put relative to them.

import { mulberry32 } from './random';
import { TREE_BASE_Y, TreeShape } from './treeLayer';

export const GIFT_SEED = 1205;
export const GIFT_MIN = 6;
export const GIFT_MAX = 8;
/** Space kept between two boxes (their bounding circles), world units. */
export const GIFT_GAP = 3;
/** Space kept between a box and the trunk, world units. */
export const GIFT_TRUNK_GAP = 8;

/**
 * Box colors: muted, warm and cool tones that sit together on a night scene (no neon), each with a
 * ribbon that stands out from it. Lit and shaded tones are mixed from these per face.
 */
export const GIFT_PALETTE: ReadonlyArray<{ box: string; ribbon: string }> = [
  { box: '#B4453F', ribbon: '#EBCB7A' },
  { box: '#2F7F78', ribbon: '#F0E2C4' },
  { box: '#47639E', ribbon: '#DDE4EE' },
  { box: '#7D4E90', ribbon: '#EDB3CB' },
  { box: '#C99A3E', ribbon: '#9C3340' },
  { box: '#E3D7C3', ribbon: '#C0463F' },
  { box: '#6B9A68', ribbon: '#E9C46A' },
  { box: '#D27A5E', ribbon: '#F4E9D2' },
];

export interface Gift {
  /** Center of the box's footprint in the tree's frame. */
  x: number;
  z: number;
  /** Width (local x), depth (local z) and height, world units. */
  w: number;
  d: number;
  h: number;
  /** Turn of the box around its own vertical axis. */
  yaw: number;
  /** Index into GIFT_PALETTE. */
  color: number;
  /** Order in which the boxes drop in (0 first). */
  order: number;
}

/** Radius of the circle around the footprint, used to keep boxes apart. */
export function giftRadius(g: Gift): number {
  return Math.hypot(g.w, g.d) / 2;
}

/**
 * 6-8 boxes around the trunk for a seed. Boxes stand on a ring under and just past the lowest
 * tier, never on the trunk nor on each other, and are at most half as tall as the bare trunk, so
 * a box in front of it never hides it whole. Sizes go small, middle, large in turn.
 */
export function buildGifts(shape: TreeShape, seed = GIFT_SEED): Gift[] {
  const rng = mulberry32(seed);
  const count = GIFT_MIN + Math.floor(rng() * (GIFT_MAX - GIFT_MIN + 1));
  const bottom = shape.tiers[0].radius;
  const maxH = 0.5 * (shape.foliageBottomY - TREE_BASE_Y);
  const colors = Array.from({ length: GIFT_PALETTE.length }, (_, i) => i);
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [colors[i], colors[j]] = [colors[j], colors[i]];
  }
  const gifts: Gift[] = [];
  const turn0 = rng() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const size = i % 3; // 0 small, 1 middle, 2 large
    for (let attempt = 0; attempt < 400; attempt++) {
      // Spread evenly around the trunk, with some play; the play grows if a place keeps failing.
      const play = 0.35 + attempt / 400;
      const angle = turn0 + ((i + (rng() - 0.5) * play) / count) * Math.PI * 2;
      const base = 16 + size * 7;
      const w = base + rng() * 5;
      const d = base * (0.75 + 0.35 * rng());
      const h = Math.min(maxH, (0.75 + 0.3 * rng()) * (14 + size * 6));
      const gift: Gift = { x: 0, z: 0, w, d, h, yaw: rng() * Math.PI, color: colors[i % colors.length], order: 0 };
      const rMin = shape.trunkRadius + GIFT_TRUNK_GAP + giftRadius(gift);
      const r = Math.max(rMin, bottom * (0.5 + 0.35 * rng()));
      gift.x = Math.cos(angle) * r;
      gift.z = Math.sin(angle) * r;
      if (gifts.every((o) => Math.hypot(o.x - gift.x, o.z - gift.z) >= giftRadius(o) + giftRadius(gift) + GIFT_GAP)) {
        gifts.push(gift);
        break;
      }
    }
  }
  // Drop order: around the circle, so the boxes appear one after another around the foot.
  const byAngle = gifts.map((g, i) => [Math.atan2(g.z, g.x), i] as const).sort((a, b) => a[0] - b[0]);
  byAngle.forEach(([, i], k) => (gifts[i].order = k));
  return gifts;
}

/** True when two boxes' footprints (as turned rectangles) overlap. */
export function giftsOverlap(a: Gift, b: Gift): boolean {
  // Separating axis test on the two rectangles' four edge directions.
  const corners = (g: Gift) => {
    const c = Math.cos(g.yaw);
    const s = Math.sin(g.yaw);
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) => [g.x + (u * g.w * c) / 2 - (v * g.d * s) / 2, g.z + (u * g.w * s) / 2 + (v * g.d * c) / 2]);
  };
  const ca = corners(a);
  const cb = corners(b);
  for (const g of [a, b]) {
    for (const ang of [g.yaw, g.yaw + Math.PI / 2]) {
      const ax = Math.cos(ang);
      const az = Math.sin(ang);
      const pa = ca.map(([x, z]) => x * ax + z * az);
      const pb = cb.map(([x, z]) => x * ax + z * az);
      if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
    }
  }
  return true;
}
