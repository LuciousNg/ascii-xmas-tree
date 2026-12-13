import { Landmark } from '../src/gestureRecognizer';

/**
 * Builds a synthetic 21-point MediaPipe hand. Local frame: v runs from the wrist
 * toward the fingers, u runs sideways toward the thumb; wrist to middle knuckle = 1.
 */
export type FingerShape = 'ext' | 'curl' | 'bent';

export interface HandSpec {
  x?: number;
  y?: number;
  /** Palm size in normalized frame units. */
  scale?: number;
  /** Finger direction in radians: 0 = up, PI = down, PI/2 = right. */
  angle?: number;
  mirror?: boolean;
  thumb?: 'ext' | 'curl';
  index?: FingerShape;
  middle?: FingerShape;
  ring?: FingerShape;
  pinky?: FingerShape;
  /** Thumb tip touches index tip. */
  pinch?: boolean;
  /** Spread index and middle apart (V sign). */
  vSpread?: boolean;
}

type Local = [number, number];

const MCP: Record<'index' | 'middle' | 'ring' | 'pinky', Local> = {
  index: [0.3, 0.95],
  middle: [0, 1],
  ring: [-0.25, 0.93],
  pinky: [-0.48, 0.82],
};

const SPREAD = { index: 0.1, middle: 0, ring: -0.08, pinky: -0.15 };

function finger(mcp: Local, shape: FingerShape, spread: number): Local[] {
  const at = (s: number, v: number): Local => [mcp[0] + s, mcp[1] + v];
  if (shape === 'ext') {
    return [mcp, at(spread * 0.45, 0.45), at(spread * 0.75, 0.75), at(spread, 1)];
  }
  if (shape === 'bent') {
    return [mcp, at(0, 0.4), at(0, 0.55), at(0, 0.5)];
  }
  return [mcp, at(0, 0.35), at(0, 0.2), at(0, 0)];
}

export function makeHand(spec: HandSpec = {}): Landmark[] {
  const {
    x = 0.5,
    y = 0.7,
    scale = 0.12,
    angle = 0,
    mirror = false,
    thumb = 'ext',
    index = 'ext',
    middle = 'ext',
    ring = 'ext',
    pinky = 'ext',
    pinch = false,
    vSpread = false,
  } = spec;

  const local: Local[] = [[0, 0]];

  if (pinch) {
    local.push([0.25, 0.25], [0.5, 0.7], [0.7, 1.1], [0.64, 1.38]);
  } else if (thumb === 'ext') {
    local.push([0.25, 0.25], [0.5, 0.45], [0.7, 0.65], [0.85, 0.85]);
  } else {
    local.push([0.25, 0.25], [0.4, 0.4], [0.45, 0.55], [0.2, 0.6]);
  }

  if (pinch) {
    local.push(MCP.index, [0.35, 1.35], [0.5, 1.5], [0.62, 1.42]);
  } else {
    local.push(...finger(MCP.index, index, vSpread ? 0.3 : SPREAD.index));
  }
  local.push(...finger(MCP.middle, middle, vSpread ? -0.15 : SPREAD.middle));
  local.push(...finger(MCP.ring, ring, SPREAD.ring));
  local.push(...finger(MCP.pinky, pinky, SPREAD.pinky));

  const dir = { x: Math.sin(angle), y: -Math.cos(angle) };
  const lat = { x: Math.cos(angle), y: Math.sin(angle) };
  const flip = mirror ? -1 : 1;

  return local.map(([u, v]) => ({
    x: x + scale * (u * flip * lat.x + v * dir.x),
    y: y + scale * (u * flip * lat.y + v * dir.y),
    z: 0,
  }));
}

export const openHand = (spec: HandSpec = {}) => makeHand(spec);
export const fist = (spec: HandSpec = {}) =>
  makeHand({ thumb: 'curl', index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl', ...spec });
export const pointing = (spec: HandSpec = {}) =>
  makeHand({ thumb: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl', ...spec });
export const victory = (spec: HandSpec = {}) =>
  makeHand({ thumb: 'curl', ring: 'curl', pinky: 'curl', vSpread: true, ...spec });
export const pinchHand = (spec: HandSpec = {}) =>
  makeHand({ pinch: true, middle: 'curl', ring: 'curl', pinky: 'curl', ...spec });
export const sprinkleHand = (spec: HandSpec = {}) => makeHand({ y: 0.3, angle: Math.PI, ...spec });
export const cuppedUp = (spec: HandSpec = {}) =>
  makeHand({ index: 'bent', middle: 'bent', ring: 'bent', pinky: 'bent', ...spec });

/** Two hands forming a heart: index tips meet above, thumb tips meet below. */
export function heartPair(cx = 0.5, cy = 0.5, scale = 0.12): [Landmark[], Landmark[]] {
  const a = makeHand({ x: cx - scale * 0.9, y: cy + scale * 1.2, angle: 0.5, scale, ring: 'curl', pinky: 'curl', middle: 'curl' });
  const b = makeHand({
    x: cx + scale * 0.9,
    y: cy + scale * 1.2,
    angle: -0.5,
    mirror: true,
    scale,
    ring: 'curl',
    pinky: 'curl',
    middle: 'curl',
  });
  const indexTip = { x: cx, y: cy - scale * 0.4, z: 0 };
  const thumbTip = { x: cx, y: cy + scale * 0.6, z: 0 };
  a[8] = { ...indexTip, x: cx - scale * 0.05 };
  b[8] = { ...indexTip, x: cx + scale * 0.05 };
  a[4] = { ...thumbTip, x: cx - scale * 0.05 };
  b[4] = { ...thumbTip, x: cx + scale * 0.05 };
  return [a, b];
}

/** Step 6 horns: index and pinky up, middle and ring folded. */
export const horns = (spec: HandSpec = {}) => makeHand({ thumb: 'curl', middle: 'curl', ring: 'curl', ...spec });

/** Deterministic small noise on every landmark, `amount` in palm units. */
export function jitter(hand: Landmark[], amount: number, seed = 1, scale = 0.12): Landmark[] {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };
  return hand.map((p) => ({ x: p.x + rand() * amount * scale, y: p.y + rand() * amount * scale, z: p.z }));
}
