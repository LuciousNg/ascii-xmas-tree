// Step 4: the string of lights that winds down the tree from the star.

import { TreeShape, Vec3 } from './treeLayer';

/** Bulb colors: far apart in hue so neighbors never look alike, soft enough to sit in the scene. */
export const LIGHT_PALETTE = ['#6A8FE0', '#A386DD', '#E595B9', '#E7AC74', '#E2CD7E', '#6CC6B6', '#97CD88'] as const;
export const LIGHT_TURNS = 5.5;
/** Bulbs per turn of the string; each bulb is a run of a few cells in one color. */
export const BULBS_PER_TURN = 22;

export interface LightPoint extends Vec3 {
  /** Angle in the tree's own frame. */
  angle: number;
  /** Index into LIGHT_PALETTE. */
  color: number;
}

/**
 * Point on the string at s (0 at the star, 1 at the lowest tier), just outside the foliage.
 * The string turns LIGHT_TURNS times on the way down.
 */
export function lightStringPoint(shape: TreeShape, s: number): LightPoint {
  const high = shape.topY - 0.05 * shape.height;
  const low = shape.foliageBottomY + 0.05 * shape.height;
  // Slower near the top, where the tree is narrow, so turns are evenly spaced on the surface.
  const y = high - Math.pow(s, 0.85) * (high - low);
  const angle = s * LIGHT_TURNS * Math.PI * 2;
  const p = shape.surfacePoint(y, angle, 1.05);
  const bulb = Math.floor(s * LIGHT_TURNS * BULBS_PER_TURN);
  return { ...p, angle, color: bulb % LIGHT_PALETTE.length };
}
