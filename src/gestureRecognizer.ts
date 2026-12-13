import { GESTURE_CONFIG, GestureConfig } from './config';

/** MediaPipe landmark, normalized to the camera frame (x right, y down, not mirrored). */
export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export type Hand = readonly Landmark[];

export interface Point2D {
  x: number;
  y: number;
}

export interface HandFeatures {
  /** Wrist to middle-finger knuckle; every distance below is divided by this. */
  palm: number;
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
  extendedCount: number;
  /** Fingers (thumb excluded) whose tip is farther from the wrist than their middle joint. */
  looseCount: number;
  /** Same, measured in 3D (with MediaPipe's depth), so fingers aimed at the camera still count. */
  loose3D: number;
  /**
   * How flat the palm lies, from the palm's 3D normal: 1 = palm facing straight up or down,
   * 0 = palm facing the camera or sideways. 0 when the landmarks carry no depth.
   */
  palmFlat: number;
  pinchDist: number;
  /** Vertical part of the unit vector wrist -> middle knuckle. Negative = fingers up. */
  dirY: number;
  /** Wrist-to-tip divided by wrist-to-middle-joint for index, middle, ring, pinky. Below 1 = folded. */
  tipPipRatio: [number, number, number, number];
  wrist: Landmark;
}

const FINGERS: ReadonlyArray<readonly [number, number, number]> = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
];

export function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dist3D(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
}

function palmFlatness(lm: Hand): number {
  const w = lm[0];
  const ax = lm[5].x - w.x, ay = lm[5].y - w.y, az = (lm[5].z ?? 0) - (w.z ?? 0);
  const bx = lm[17].x - w.x, by = lm[17].y - w.y, bz = (lm[17].z ?? 0) - (w.z ?? 0);
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  const n = Math.hypot(nx, ny, nz);
  return n > 1e-9 ? Math.abs(ny) / n : 0;
}

export function palmSize(lm: Hand): number {
  return Math.max(0.02, dist2D(lm[0], lm[9]));
}

export function analyzeHand(lm: Hand, cfg: GestureConfig = GESTURE_CONFIG): HandFeatures {
  const palm = palmSize(lm);
  const wrist = lm[0];

  const ratios = FINGERS.map(([, pip, tip]) => dist2D(wrist, lm[tip]) / Math.max(1e-6, dist2D(wrist, lm[pip])));
  const extended = FINGERS.map(
    ([mcp, , tip], i) => ratios[i] > cfg.extendRatio && dist2D(lm[mcp], lm[tip]) > palm * cfg.extendMinPalm
  );
  const looseCount = ratios.filter((r) => r > 1).length;
  const loose3D = FINGERS.filter(([, pip, tip]) => dist3D(wrist, lm[tip]) > dist3D(wrist, lm[pip])).length;

  const thumb =
    dist2D(lm[4], lm[17]) > dist2D(lm[3], lm[17]) * 1.07 && dist2D(lm[4], lm[5]) > palm * 0.4;

  const [index, middle, ring, pinky] = extended;
  const extendedCount = [thumb, index, middle, ring, pinky].filter(Boolean).length;

  return {
    palm,
    thumb,
    index,
    middle,
    ring,
    pinky,
    extendedCount,
    looseCount,
    loose3D,
    palmFlat: palmFlatness(lm),
    pinchDist: dist2D(lm[4], lm[8]) / palm,
    dirY: (lm[9].y - lm[0].y) / palm,
    tipPipRatio: [ratios[0], ratios[1], ratios[2], ratios[3]],
    wrist,
  };
}

// ---------- Single-hand poses ----------

export function isOpenHand(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return f.index && f.middle && f.ring && f.extendedCount >= 4 && f.pinchDist > cfg.pinchMaxPalm;
}

export function isIndexPointing(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return f.index && !f.middle && !f.ring && !f.pinky && f.pinchDist > cfg.pinchMaxPalm;
}

export function isPinch(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return f.pinchDist < cfg.pinchMaxPalm;
}

export function isVictory(lm: Hand, f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  if (!f.index || !f.middle || f.ring || f.pinky) return false;
  return dist2D(lm[8], lm[12]) / f.palm > cfg.victorySpreadPalm;
}

/** Step 6, horns: index and pinky extended, middle and ring folded. Thumb is not checked. */
export function isHorns(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return hornsFailures(f, cfg).length === 0;
}

/** Why a hand is not horns; empty when it is. */
export function hornsFailures(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): string[] {
  const out: string[] = [];
  const [, middleRatio, ringRatio] = f.tipPipRatio;
  if (!f.index) out.push('index not extended');
  if (!f.pinky) out.push('pinky not extended');
  if (!(middleRatio < cfg.hornsCurlMaxRatio)) {
    out.push(`middle not folded (ratio ${middleRatio.toFixed(2)}, needs < ${cfg.hornsCurlMaxRatio})`);
  }
  if (!(ringRatio < cfg.hornsCurlMaxRatio)) {
    out.push(`ring not folded (ratio ${ringRatio.toFixed(2)}, needs < ${cfg.hornsCurlMaxRatio})`);
  }
  return out;
}

/**
 * Hand raised, not a fist, and either the fingers point down or the palm faces down (fingers
 * then often aim at the camera, which hides their direction in 2D).
 */
export function isSprinklePose(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return sprinkleFailures(f, cfg).length === 0;
}

/** Why a hand is not the sprinkle pose; empty when it is. */
export function sprinkleFailures(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): string[] {
  const out: string[] = [];
  if (!(f.wrist.y < cfg.sprinkleWristMaxY)) {
    out.push(`hand not raised (wrist ${f.wrist.y.toFixed(2)}, needs < ${cfg.sprinkleWristMaxY})`);
  }
  if (Math.max(f.looseCount, f.loose3D) < cfg.sprinkleLooseMin) out.push('fingers are curled into a fist');
  const down = f.dirY > cfg.sprinkleDownMin;
  // A flat palm hides the finger direction in 2D (it may even look up), so it is enough alone.
  const palmDown = f.palmFlat > cfg.sprinkleFlatMin;
  if (!down && !palmDown) {
    out.push(
      `fingers not pointing down (${f.dirY.toFixed(2)}, needs > ${cfg.sprinkleDownMin}) and palm not facing down (${f.palmFlat.toFixed(2)}, needs > ${cfg.sprinkleFlatMin})`
    );
  }
  return out;
}

/** Fingers loosely open (or slightly curled) and pointing up. */
export function isSpinPose(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return f.looseCount >= 3 && f.dirY < -cfg.spinUpMin;
}

// ---------- Two-hand poses ----------

export interface HeartMetrics {
  indexGap: number;
  thumbGap: number;
  indexAbove: number;
}

export function heartMetrics(a: Hand, b: Hand): HeartMetrics {
  const avgPalm = (palmSize(a) + palmSize(b)) / 2;
  const avgIndexY = (a[8].y + b[8].y) / 2;
  const avgThumbY = (a[4].y + b[4].y) / 2;
  return {
    indexGap: dist2D(a[8], b[8]) / avgPalm,
    thumbGap: dist2D(a[4], b[4]) / avgPalm,
    indexAbove: (avgThumbY - avgIndexY) / avgPalm,
  };
}

/** Index tips touch at the top, thumb tips touch at the bottom. Purely geometric, no handedness. */
export function isHeart(a: Hand, b: Hand, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  const m = heartMetrics(a, b);
  return (
    m.indexGap < cfg.heartTipMaxPalm &&
    m.thumbGap < cfg.heartTipMaxPalm &&
    m.indexAbove > cfg.heartIndexAboveThumbPalm
  );
}

function boundingBox(lm: Hand): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of lm) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, maxX, minY, maxY };
}

/** Shared bounding-box area divided by the smaller box: 0 = apart, 1 = one hand covers the other. */
export function handOverlap(a: Hand, b: Hand): number {
  const ba = boundingBox(a);
  const bb = boundingBox(b);
  const w = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
  const h = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
  if (w <= 0 || h <= 0) return 0;
  const area = (box: typeof ba) => Math.max(1e-9, (box.maxX - box.minX) * (box.maxY - box.minY));
  return (w * h) / Math.min(area(ba), area(bb));
}

/** Distance between the two palm centers (point 9), in palm units. */
export function handGapPalm(a: Hand, b: Hand): number {
  return dist2D(a[9], b[9]) / ((palmSize(a) + palmSize(b)) / 2);
}

/** Step 5: both hands open and not overlapping. No height requirement. */
export function isTwoOpenHands(a: Hand, b: Hand, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return (
    isOpenHand(analyzeHand(a, cfg), cfg) &&
    isOpenHand(analyzeHand(b, cfg), cfg) &&
    handOverlap(a, b) <= cfg.handOverlapMax
  );
}

/** Index of the pointing hand when one hand is open and the other points, else -1. */
export function findOpenPlusPointing(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): number {
  if (hands.length !== 2) return -1;
  const fa = analyzeHand(hands[0], cfg);
  const fb = analyzeHand(hands[1], cfg);
  if (isOpenHand(fa, cfg) && isIndexPointing(fb, cfg)) return 1;
  if (isOpenHand(fb, cfg) && isIndexPointing(fa, cfg)) return 0;
  return -1;
}

// ---------- Diagnostics (debug panel and recordings) ----------

export interface Diagnosis {
  ok: boolean;
  /** Conditions that are not met, in plain words. */
  failures: string[];
  info: Record<string, string>;
}

const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
const f2 = (v: number) => v.toFixed(2);

export function fingerSummary(f: HandFeatures): string {
  const states = [f.thumb, f.index, f.middle, f.ring, f.pinky];
  return states.map((s, i) => `${FINGER_NAMES[i]} ${s ? 'out' : 'folded'}`).join(', ');
}

/** Why a hand is not "open"; empty when it is. Mirrors isOpenHand. */
export function openHandFailures(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): string[] {
  const out: string[] = [];
  const missing = [
    ['index', f.index],
    ['middle', f.middle],
    ['ring', f.ring],
  ]
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (missing.length > 0) out.push(`${missing.join(', ')} not extended`);
  if (f.extendedCount < 4) out.push(`only ${f.extendedCount}/5 fingers extended, needs 4`);
  if (f.pinchDist <= cfg.pinchMaxPalm) out.push('thumb is touching the index');
  return out;
}

/** Landmarks outside the camera frame. Left/right are given as seen on the mirrored screen. */
export function outOfFrame(lm: Hand): string {
  const edges = new Set<string>();
  let count = 0;
  for (const p of lm) {
    const hit = [
      [p.y < 0, 'top'],
      [p.y > 1, 'bottom'],
      [p.x < 0, 'screen right'],
      [p.x > 1, 'screen left'],
    ] as const;
    let out = false;
    for (const [cond, name] of hit) {
      if (cond) {
        edges.add(name);
        out = true;
      }
    }
    if (out) count++;
  }
  return count === 0 ? '' : `${count} points (${[...edges].join(', ')})`;
}

/** Step 3. Same rule as the controller: any visible hand with thumb and index tips together. */
export function diagnosePinch(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): Diagnosis {
  const info: Record<string, string> = { 'Hands': String(hands.length) };
  if (hands.length === 0) return { ok: false, failures: ['No hands seen'], info };

  const failures: string[] = [];
  let ok = false;
  hands.forEach((h, i) => {
    const f = analyzeHand(h, cfg);
    const tag = `Hand ${i + 1}`;
    info[`${tag}: thumb-index (hand sizes)`] = `${f2(f.pinchDist)} (needs < ${cfg.pinchMaxPalm})`;
    info[`${tag}: fingers`] = fingerSummary(f);
    const off = outOfFrame(h);
    if (off) info[`${tag}: out of frame`] = off;
    if (isPinch(f, cfg)) ok = true;
    else failures.push(`${tag}: thumb and index tips ${f2(f.pinchDist)} apart, needs < ${cfg.pinchMaxPalm}`);
  });
  return { ok, failures: ok ? [] : failures, info };
}

/** Step 5. Same conditions as isTwoOpenHands, spelled out one by one. */
export function diagnoseTwoOpen(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): Diagnosis {
  const info: Record<string, string> = { 'Hands': String(hands.length) };
  const failures: string[] = [];
  if (hands.length !== 2) failures.push(`needs exactly 2 hands, seeing ${hands.length}`);

  hands.slice(0, 2).forEach((h, i) => {
    const f = analyzeHand(h, cfg);
    const tag = `Hand ${i + 1}`;
    const openFails = openHandFailures(f, cfg);
    info[`${tag}: open`] = openFails.length === 0 ? 'yes' : 'no';
    info[`${tag}: fingers`] = fingerSummary(f);
    const off = outOfFrame(h);
    if (off) info[`${tag}: out of frame`] = off;
    for (const msg of openFails) failures.push(`${tag} not open: ${msg}`);
  });

  if (hands.length >= 2) {
    const overlap = handOverlap(hands[0], hands[1]);
    info['Distance between hand centers (hand sizes)'] = f2(handGapPalm(hands[0], hands[1]));
    info['Hands overlap'] = `${Math.round(overlap * 100)}% (max ${Math.round(cfg.handOverlapMax * 100)}%)`;
    if (overlap > cfg.handOverlapMax) {
      failures.push(`hands overlap ${Math.round(overlap * 100)}%, max ${Math.round(cfg.handOverlapMax * 100)}%`);
    }
  }
  return { ok: failures.length === 0, failures, info };
}

/** Step 6. Any visible hand making horns; lists what each hand is missing. */
export function diagnoseHorns(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): Diagnosis {
  const info: Record<string, string> = { 'Hands': String(hands.length) };
  if (hands.length === 0) return { ok: false, failures: ['No hands seen'], info };

  const failures: string[] = [];
  let ok = false;
  hands.forEach((h, i) => {
    const f = analyzeHand(h, cfg);
    const tag = `Hand ${i + 1}`;
    info[`${tag}: fingers`] = fingerSummary(f);
    info[`${tag}: tip/middle-joint ratio (index, middle, ring, pinky)`] = f.tipPipRatio.map(f2).join(', ');
    const off = outOfFrame(h);
    if (off) info[`${tag}: out of frame`] = off;
    const fails = hornsFailures(f, cfg);
    if (fails.length === 0) ok = true;
    for (const msg of fails) failures.push(`${tag}: ${msg}`);
  });
  return { ok, failures: ok ? [] : failures, info };
}

// ---------- Debug label ----------

function singleHandName(lm: Hand, cfg: GestureConfig): string {
  const f = analyzeHand(lm, cfg);
  if (isPinch(f, cfg)) return 'pinch';
  if (isVictory(lm, f, cfg)) return 'V sign';
  if (isHorns(f, cfg)) return 'horns';
  if (isSprinklePose(f, cfg)) return 'sprinkle pose';
  if (isIndexPointing(f, cfg)) return 'index pointing';
  if (isOpenHand(f, cfg)) return f.dirY < -cfg.spinUpMin ? 'open, fingers up' : 'open';
  if (isSpinPose(f, cfg)) return 'cupped, fingers up';
  return 'unclear';
}

/** Everything the raw classifiers see this frame, independent of the current step. */
export function describeHands(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): string {
  if (hands.length === 0) return 'No hands seen';
  if (hands.length >= 2) {
    const [a, b] = hands;
    if (isHeart(a, b, cfg)) return 'Two hands: heart';
    if (isTwoOpenHands(a, b, cfg)) return 'Two hands: open';
    if (findOpenPlusPointing(hands, cfg) >= 0) return 'One hand open, one pointing';
    return `Hand 1: ${singleHandName(a, cfg)} | Hand 2: ${singleHandName(b, cfg)}`;
  }
  return `One hand: ${singleHandName(hands[0], cfg)}`;
}
