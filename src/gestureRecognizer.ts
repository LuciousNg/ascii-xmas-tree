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
  pinchDist: number;
  /** Vertical part of the unit vector wrist -> middle knuckle. Negative = fingers up. */
  dirY: number;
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

export function palmSize(lm: Hand): number {
  return Math.max(0.02, dist2D(lm[0], lm[9]));
}

export function analyzeHand(lm: Hand, cfg: GestureConfig = GESTURE_CONFIG): HandFeatures {
  const palm = palmSize(lm);
  const wrist = lm[0];

  const extended = FINGERS.map(([mcp, pip, tip]) => {
    const wristToTip = dist2D(wrist, lm[tip]);
    const wristToPip = dist2D(wrist, lm[pip]);
    return wristToTip > wristToPip * cfg.extendRatio && dist2D(lm[mcp], lm[tip]) > palm * cfg.extendMinPalm;
  });
  const looseCount = FINGERS.filter(([, pip, tip]) => dist2D(wrist, lm[tip]) > dist2D(wrist, lm[pip])).length;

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
    pinchDist: dist2D(lm[4], lm[8]) / palm,
    dirY: (lm[9].y - lm[0].y) / palm,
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

/** Hand raised, fingers loosely open and pointing down. */
export function isSprinklePose(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  return f.looseCount >= 3 && f.dirY > cfg.sprinkleDownMin && f.wrist.y < cfg.sprinkleWristMaxY;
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

export function isTwoOpenAtChest(a: Hand, b: Hand, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  const fa = analyzeHand(a, cfg);
  const fb = analyzeHand(b, cfg);
  const inBand = (y: number) => y >= cfg.chestWristMinY && y <= cfg.chestWristMaxY;
  return isOpenHand(fa, cfg) && isOpenHand(fb, cfg) && inBand(fa.wrist.y) && inBand(fb.wrist.y);
}

export function highSpread(a: Hand, b: Hand): number {
  const avgPalm = (palmSize(a) + palmSize(b)) / 2;
  return Math.abs(a[0].x - b[0].x) / avgPalm;
}

export function isTwoOpenHigh(a: Hand, b: Hand, cfg: GestureConfig = GESTURE_CONFIG): boolean {
  const fa = analyzeHand(a, cfg);
  const fb = analyzeHand(b, cfg);
  return (
    isOpenHand(fa, cfg) &&
    isOpenHand(fb, cfg) &&
    fa.wrist.y < cfg.highWristMaxY &&
    fb.wrist.y < cfg.highWristMaxY &&
    highSpread(a, b) > cfg.highSpreadPalm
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

const FINGER_NAMES = ['cái', 'trỏ', 'giữa', 'áp út', 'út'] as const;
const f2 = (v: number) => v.toFixed(2);

export function fingerSummary(f: HandFeatures): string {
  const states = [f.thumb, f.index, f.middle, f.ring, f.pinky];
  return states.map((s, i) => `${FINGER_NAMES[i]} ${s ? 'duỗi' : 'co'}`).join(', ');
}

/** Why a hand is not "open"; empty when it is. Mirrors isOpenHand. */
export function openHandFailures(f: HandFeatures, cfg: GestureConfig = GESTURE_CONFIG): string[] {
  const out: string[] = [];
  const missing = [
    ['trỏ', f.index],
    ['giữa', f.middle],
    ['áp út', f.ring],
  ]
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (missing.length > 0) out.push(`ngón ${missing.join(', ')} chưa duỗi`);
  if (f.extendedCount < 4) out.push(`mới ${f.extendedCount}/5 ngón duỗi, cần 4`);
  if (f.pinchDist <= cfg.pinchMaxPalm) out.push('ngón cái đang chạm ngón trỏ');
  return out;
}

/** Landmarks outside the camera frame. Left/right are given as seen on the mirrored screen. */
export function outOfFrame(lm: Hand): string {
  const edges = new Set<string>();
  let count = 0;
  for (const p of lm) {
    const hit = [
      [p.y < 0, 'trên'],
      [p.y > 1, 'dưới'],
      [p.x < 0, 'phải màn hình'],
      [p.x > 1, 'trái màn hình'],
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
  return count === 0 ? '' : `${count} điểm (${[...edges].join(', ')})`;
}

/** Step 3. Same rule as the controller: any visible hand with thumb and index tips together. */
export function diagnosePinch(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): Diagnosis {
  const info: Record<string, string> = { 'Số tay': String(hands.length) };
  if (hands.length === 0) return { ok: false, failures: ['Không thấy tay'], info };

  const failures: string[] = [];
  let ok = false;
  hands.forEach((h, i) => {
    const f = analyzeHand(h, cfg);
    const tag = `Tay ${i + 1}`;
    info[`${tag}: cái-trỏ (lần cỡ tay)`] = `${f2(f.pinchDist)} (cần < ${cfg.pinchMaxPalm})`;
    info[`${tag}: ngón`] = fingerSummary(f);
    const off = outOfFrame(h);
    if (off) info[`${tag}: ngoài khung`] = off;
    if (isPinch(f, cfg)) ok = true;
    else failures.push(`${tag}: đầu ngón cái và ngón trỏ cách ${f2(f.pinchDist)}, cần < ${cfg.pinchMaxPalm}`);
  });
  return { ok, failures: ok ? [] : failures, info };
}

/** Step 6. Same conditions as isTwoOpenHigh, spelled out one by one. */
export function diagnoseTwoOpenHigh(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): Diagnosis {
  const info: Record<string, string> = { 'Số tay': String(hands.length) };
  const failures: string[] = [];
  if (hands.length !== 2) failures.push(`cần đúng 2 tay, đang thấy ${hands.length}`);

  hands.slice(0, 2).forEach((h, i) => {
    const f = analyzeHand(h, cfg);
    const tag = `Tay ${i + 1}`;
    const openFails = openHandFailures(f, cfg);
    info[`${tag}: xòe`] = openFails.length === 0 ? 'có' : 'không';
    info[`${tag}: ngón`] = fingerSummary(f);
    info[`${tag}: cổ tay Y / tâm bàn tay Y`] = `${f2(h[0].y)} / ${f2(h[9].y)}`;
    info[`${tag}: ngoài khung`] = outOfFrame(h) || 'không';
    for (const msg of openFails) failures.push(`${tag} chưa xòe: ${msg}`);
    if (!(f.wrist.y < cfg.highWristMaxY)) {
      failures.push(`${tag}: cổ tay ở y=${f2(f.wrist.y)}, cần < ${cfg.highWristMaxY}`);
    }
  });

  if (hands.length >= 2) {
    const spread = highSpread(hands[0], hands[1]);
    info['Cách ngang (lần cỡ tay)'] = `${f2(spread)} (cần > ${cfg.highSpreadPalm})`;
    if (!(spread > cfg.highSpreadPalm)) {
      failures.push(`hai cổ tay cách ngang ${f2(spread)} lần cỡ tay, cần > ${cfg.highSpreadPalm}`);
    }
  }
  return { ok: failures.length === 0, failures, info };
}

// ---------- Debug label ----------

function singleHandName(lm: Hand, cfg: GestureConfig): string {
  const f = analyzeHand(lm, cfg);
  if (isPinch(f, cfg)) return 'chụm cái-trỏ';
  if (isVictory(lm, f, cfg)) return 'chữ V';
  if (isSprinklePose(f, cfg)) return 'ngón chúc xuống';
  if (isIndexPointing(f, cfg)) return 'giơ ngón trỏ';
  if (isOpenHand(f, cfg)) return f.dirY < -cfg.spinUpMin ? 'xòe, hướng lên' : 'xòe';
  if (isSpinPose(f, cfg)) return 'khum, hướng lên';
  return 'chưa rõ';
}

/** Everything the raw classifiers see this frame, independent of the current step. */
export function describeHands(hands: readonly Hand[], cfg: GestureConfig = GESTURE_CONFIG): string {
  if (hands.length === 0) return 'Không thấy tay';
  if (hands.length >= 2) {
    const [a, b] = hands;
    if (isHeart(a, b, cfg)) return 'Hai tay: trái tim';
    if (isTwoOpenHigh(a, b, cfg)) return 'Hai tay: xòe giơ cao';
    if (isTwoOpenAtChest(a, b, cfg)) return 'Hai tay: xòe ngang ngực';
    if (findOpenPlusPointing(hands, cfg) >= 0) return 'Một tay xòe, một tay giơ ngón trỏ';
    return `Tay 1: ${singleHandName(a, cfg)} | Tay 2: ${singleHandName(b, cfg)}`;
  }
  return `Một tay: ${singleHandName(hands[0], cfg)}`;
}
