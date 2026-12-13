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
/** A bauble pops over this much of the tree's height, once the foliage under it is formed. */
const ORNAMENT_POP = 0.1;

/** Height of the bare trunk under the lowest tier, as a fraction of the tree height. */
export const TRUNK_SHOWING = 0.215;
/** The foliage starts forming once the trunk has grown this share of its bare height. */
export const TRUNK_LEAD = 2 / 3;

/** Top of the growing trunk, as a fraction of the tree height (ends past 1, like the sweep). */
export function trunkHeight(g: number): number {
  // Nearly steady climb: eases in and out only at the ends.
  const x = clamp01(g / SWEEP_END);
  return (0.75 * x + 0.25 * smoothstep(0, 1, x)) * (1 + REVEAL_BAND);
}

/**
 * Height of the sweep front (ring and foliage), as a fraction of the tree height (ends past 1).
 * It runs up the bare trunk faster than the trunk grows, reaching the lowest tier when the trunk is
 * TRUNK_LEAD of its height, so the foliage does not wait for the trunk; the trunk finishes under
 * the forming foliage. Both reach the tip together.
 */
export function sweepHeight(g: number): number {
  const t = trunkHeight(g);
  const lead = TRUNK_SHOWING * TRUNK_LEAD;
  const end = 1 + REVEAL_BAND;
  return t <= lead ? (t * TRUNK_SHOWING) / lead : TRUNK_SHOWING + ((t - lead) * (end - TRUNK_SHOWING)) / (end - lead);
}

/** Trunk at normalized height hN: 0 before the trunk has grown there, 1 after. */
export function trunkReveal(g: number, hN: number): number {
  return clamp01((trunkHeight(g) - hN) / REVEAL_BAND);
}

/** Foliage at normalized height hN (0 ground, 1 tip): 0 before the sweep, 1 after. */
export function foliageReveal(g: number, hN: number): number {
  return clamp01((sweepHeight(g) - hN) / REVEAL_BAND);
}

/** How strongly the glowing spiral shows: fades in, then out as it reaches the tip. */
export function sweepGlow(g: number): number {
  return smoothstep(0, 0.06, g) * (1 - smoothstep(SWEEP_END - 0.04, SWEEP_END + 0.06, g));
}

/** A bauble at normalized height hN pops in as the sweep climbs past it, with the foliage. */
export function ornamentReveal(g: number, hN: number): number {
  return easeOutBack((sweepHeight(g) - hN - REVEAL_BAND) / ORNAMENT_POP);
}

// ---------- Step 5: gift boxes, one after another ----------
// These take seconds since step 5 started, not a 0..1 timeline: the gap between boxes is fixed.

/** Seconds between two boxes. */
export const GIFT_STAGGER = 0.15;
/** Seconds a box takes to fall onto the ground. */
export const GIFT_FALL = 0.3;
/** Seconds of small bounces after it lands. */
export const GIFT_BOUNCE = 0.42;
/** Height the box drops from, as a fraction of its own height. */
export const GIFT_DROP = 1.6;

/** Seconds since the box with drop order `order` started (negative before). */
export function giftAge(seconds: number, order: number): number {
  return seconds - order * GIFT_STAGGER;
}

/** Seconds until every one of `count` boxes has settled. */
export function giftsDuration(count: number): number {
  return (count - 1) * GIFT_STAGGER + GIFT_FALL + GIFT_BOUNCE;
}

/**
 * Height of a box above the ground as a fraction of its own height: falls from GIFT_DROP, lands,
 * bounces twice, smaller each time, and rests at 0.
 */
export function giftLift(age: number): number {
  if (age <= 0) return GIFT_DROP;
  if (age < GIFT_FALL) {
    const x = age / GIFT_FALL;
    return GIFT_DROP * (1 - x * x);
  }
  const b = age - GIFT_FALL;
  if (b >= GIFT_BOUNCE) return 0;
  // Two hops in the bounce time: the first 0.18 high, the second 0.05.
  const first = 0.6 * GIFT_BOUNCE;
  if (b < first) {
    const x = b / first;
    return 0.18 * 4 * x * (1 - x);
  }
  const x = (b - first) / (GIFT_BOUNCE - first);
  return 0.05 * 4 * x * (1 - x);
}

/** A box fades in over its first moments in the air. */
export function giftAlpha(age: number): number {
  return clamp01(age / 0.08);
}

// ---------- Step 6: aurora ----------

export const AURORA_SECONDS = 3;

/** Aurora strength: 0 when step 6 starts, 1 after AURORA_SECONDS, then held. */
export function auroraReveal(seconds: number): number {
  return smoothstep(0, AURORA_SECONDS, seconds);
}

// ---------- Step 7: the constellation ----------

export const CONSTELLATION_SECONDS = 3;
/** The figure's stars brighten over this many seconds, then the lines run one after another. */
const CONSTELLATION_GLOW = 0.6;

/** How much the figure's stars have lit up, seconds after step 7. */
export function constellationGlow(seconds: number): number {
  return smoothstep(0, CONSTELLATION_GLOW, seconds);
}

/** How much of line `i` (of `count`) is drawn, 0..1; the last one ends at CONSTELLATION_SECONDS. */
export function constellationLine(seconds: number, i: number, count: number): number {
  const each = (CONSTELLATION_SECONDS - CONSTELLATION_GLOW + 0.2) / count;
  return clamp01((seconds - (CONSTELLATION_GLOW - 0.2) - i * each) / each);
}

// ---------- (+) Color change: from the tip down ----------

export const THEME_SPREAD_SECONDS = 1;
/** Half the height of the soft band where old and new colors mix (fraction of the tree). */
export const THEME_EDGE = 0.1;

/** Weight of the new colors at normalized height hN (0 foot, 1 tip), spread 0..1. */
export function themeSpreadWeight(spread: number, hN: number): number {
  if (spread >= 1) return 1;
  if (spread <= 0) return 0;
  const front = 1 + THEME_EDGE - (1 + 2 * THEME_EDGE) * spread;
  return smoothstep(front - THEME_EDGE, front + THEME_EDGE, hN);
}

// ---------- (+) Spin ----------

/** One turn in 20 s normally, one turn in 4 s at full spin. */
export const ROT_SPEED_BASE = (Math.PI * 2) / 20;
export const ROT_SPEED_FAST = (Math.PI * 2) / 4;
/** Time constants of the speed-up and the slow-down, seconds. */
const SPIN_UP = 0.9;
const SPIN_DOWN = 1.5;

/** Spin level 0..1 after dt seconds with the shake on or off; eases up and down. */
export function spinLevel(prev: number, active: boolean, dt: number): number {
  const target = active ? 1 : 0;
  const k = 1 - Math.exp(-dt / (active ? SPIN_UP : SPIN_DOWN));
  const next = prev + (target - prev) * k;
  return Math.abs(next - target) < 0.003 ? target : next;
}

/** Turning speed of the tree, radians a second, at a spin level. */
export function rotationSpeed(level: number): number {
  return ROT_SPEED_BASE + (ROT_SPEED_FAST - ROT_SPEED_BASE) * level;
}
