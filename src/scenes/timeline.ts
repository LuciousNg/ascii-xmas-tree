// Pure time curves for steps 1 and 2. Every function takes the step's own timeline
// (0 when the step starts, 1 when its animation is done) and returns 0..1.

export const SPROUT_SECONDS = 3;
export const GROWTH_SECONDS = 4;

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(x: number): number {
  const t = 1 - clamp01(x);
  return 1 - t * t * t;
}

/** Overshoots a little before settling on 1. */
export function easeOutBack(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const t = x - 1;
  const c = 1.7;
  return 1 + (c + 1) * t * t * t + c * t * t;
}

// ---------- Step 1: drop, ripples, ground and grass, sprout ----------

/** The drop touches the ground at this point of the step 1 timeline. */
export const DROP_END = 0.3;
export const RIPPLE_COUNT = 3;
const RIPPLE_GAP = 0.1;
const RIPPLE_LENGTH = 0.5;
const GROUND_FRONT_MAX = 1.45;
const GROUND_FRONT_LENGTH = 0.6;
const GROUND_EDGE = 0.15;
const GRASS_LAG = 0.15;
const GRASS_LENGTH = 0.25;
const SPROUT_START = 0.55;
const SPROUT_LENGTH = 0.4;

/** 0 at the top of the screen, 1 on the ground; falls with gravity. */
export function dropFall(t: number): number {
  const x = clamp01(t / DROP_END);
  return x * x;
}

/** Local 0..1 age of ripple `ring`, or -1 before it starts. */
function rippleAge(t: number, ring: number): number {
  const start = DROP_END + ring * RIPPLE_GAP;
  if (t < start) return -1;
  return clamp01((t - start) / RIPPLE_LENGTH);
}

/** Ripple radius as a fraction of the ground radius. */
export function rippleRadius(t: number, ring: number): number {
  const age = rippleAge(t, ring);
  return age < 0 ? 0 : easeOutCubic(age) * 1.1;
}

export function rippleAlpha(t: number, ring: number): number {
  const age = rippleAge(t, ring);
  if (age <= 0 || age >= 1) return 0;
  return Math.min(1, age * 10) * Math.pow(1 - age, 1.4);
}

/** Where the ground has reached, as a fraction of the ground radius (goes past 1). */
export function groundFront(t: number): number {
  return GROUND_FRONT_MAX * easeOutCubic((t - DROP_END) / GROUND_FRONT_LENGTH) * (t > DROP_END ? 1 : 0);
}

/** A ground point at normalized radius r01 fades in once the front has passed it. */
export function groundReveal(t: number, r01: number): number {
  return clamp01((groundFront(t) - r01) / GROUND_EDGE);
}

/** Grass grows a little behind the ground front. */
export function grassGrowth(t: number, r01: number): number {
  return clamp01((groundFront(t) - r01 - GRASS_LAG) / GRASS_LENGTH);
}

/** Sprout height scale; overshoots slightly, ends on 1. */
export function sproutGrowth(t: number): number {
  if (t <= SPROUT_START) return 0;
  return easeOutBack((t - SPROUT_START) / SPROUT_LENGTH);
}

// ---------- Step 2: spiral sweep, then baubles one after another ----------

/** The sweep reaches the tip at this point of the step 2 timeline. */
export const SWEEP_END = 0.7;
/** Height band (fraction of the tree) over which a particle fades in behind the sweep. */
export const REVEAL_BAND = 0.06;
const ORNAMENT_FIRST = SWEEP_END + 0.04;
const ORNAMENT_LAST = 0.92;
const ORNAMENT_POP = 0.07;

/** Height of the sweep front, as a fraction of the tree height (ends past 1). */
export function sweepHeight(g: number): number {
  // Nearly steady climb: eases in and out only at the ends.
  const x = clamp01(g / SWEEP_END);
  return (0.75 * x + 0.25 * smoothstep(0, 1, x)) * (1 + REVEAL_BAND);
}

/** Foliage at normalized height hN (0 ground, 1 tip): 0 before the sweep, 1 after. */
export function foliageReveal(g: number, hN: number): number {
  return clamp01((sweepHeight(g) - hN) / REVEAL_BAND);
}

/** How strongly the glowing spiral shows: fades in, then out as it reaches the tip. */
export function sweepGlow(g: number): number {
  return smoothstep(0, 0.06, g) * (1 - smoothstep(SWEEP_END - 0.04, SWEEP_END + 0.06, g));
}

/** Bauble number `order` (0-based) of `total` pops in after the foliage is complete. */
export function ornamentReveal(g: number, order: number, total: number): number {
  const start = ORNAMENT_FIRST + (total > 1 ? order / (total - 1) : 0) * (ORNAMENT_LAST - ORNAMENT_FIRST);
  return easeOutBack((g - start) / ORNAMENT_POP);
}
