// Step 4: the string of lights that winds down the tree from the star.

import { TreeShape, Vec3 } from './treeLayer';

/**
 * Bulb colors: warm gold, coral, soft blue, rose and warm white, far apart so neighbors never
 * look alike; no green, which would sink into the tree.
 */
export const LIGHT_PALETTE = ['#F2C45A', '#EE7A62', '#7FB2EC', '#EE9BC4', '#FFF0CF'] as const;
/** The wire: a thin dark line the bulbs hang on. */
export const WIRE_COLOR = '#5E513A';
export const LIGHT_TURNS = 5.5;
/** Bulbs per turn of the string; each bulb is one small glyph on the wire. */
export const BULBS_PER_TURN = 15;
/** The wire hangs in loose swags between the points where it rests on the branches. */
const SWAGS_PER_TURN = 5;
const SWAG_DEPTH = 0.022;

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
  const swag = Math.sin(Math.PI * ((s * LIGHT_TURNS * SWAGS_PER_TURN) % 1));
  const y = high - Math.pow(s, 0.85) * (high - low) - SWAG_DEPTH * shape.height * swag * Math.min(1, s * 8);
  const angle = s * LIGHT_TURNS * Math.PI * 2;
  const p = shape.surfacePoint(y, angle, 1.05);
  const bulb = Math.floor(s * LIGHT_TURNS * BULBS_PER_TURN);
  return { ...p, angle, color: bulb % LIGHT_PALETTE.length };
}
