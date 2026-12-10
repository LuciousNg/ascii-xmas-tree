import { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { StateId } from './types';

export interface Point2D {
  x: number;
  y: number;
}

export interface GestureResult {
  state: StateId | null;
  label: string;
  /** Mirrored normalized fingertip coordinate (0..1) when 1 hand is sprinkling snow */
  sprinklePointer: Point2D | null;
}

export interface StabilizedGestureResult {
  rawState: StateId | null;
  confirmedState: StateId | null;
  label: string;
  holdProgress: number; // 0..1
  sprinklePointer: Point2D | null;
}

interface FingerStates {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
  total: number;
}

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getPalmSize(lm: NormalizedLandmark[]): number {
  return Math.max(0.02, dist2D(lm[0], lm[9]));
}

function analyzeFingers(lm: NormalizedLandmark[], palmSize: number): FingerStates {
  const wrist = lm[0];

  const isExtended = (mcpIdx: number, pipIdx: number, tipIdx: number): boolean => {
    const wristToTip = dist2D(wrist, lm[tipIdx]);
    const wristToPip = dist2D(wrist, lm[pipIdx]);
    const mcpToTip = dist2D(lm[mcpIdx], lm[tipIdx]);
    return wristToTip > wristToPip * 1.1 && mcpToTip > palmSize * 0.5;
  };

  const thumb =
    dist2D(lm[4], lm[17]) > dist2D(lm[3], lm[17]) * 1.07 &&
    dist2D(lm[4], lm[5]) > palmSize * 0.4;

  const index = isExtended(5, 6, 8);
  const middle = isExtended(9, 10, 12);
  const ring = isExtended(13, 14, 16);
  const pinky = isExtended(17, 18, 20);

  const total = [thumb, index, middle, ring, pinky].filter(Boolean).length;
  return { thumb, index, middle, ring, pinky, total };
}

/** State 3: 🫰 — thumb #4 & index #8 pinched, other 3 curled */
function isFingerHeart(lm: NormalizedLandmark[], palmSize: number, f: FingerStates): boolean {
  const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
  return pinchDist < 0.42 && !f.middle && !f.ring && !f.pinky;
}

/** State 7: All 5 fingertips clustered together */
function isFiveFingerPinch(lm: NormalizedLandmark[], palmSize: number): boolean {
  const tips = [lm[4], lm[8], lm[12], lm[16], lm[20]];
  let cx = 0;
  let cy = 0;
  for (const t of tips) {
    cx += t.x;
    cy += t.y;
  }
  cx /= tips.length;
  cy /= tips.length;

  const centroid = { x: cx, y: cy };
  let maxDist = 0;
  for (const t of tips) {
    maxDist = Math.max(maxDist, dist2D(t, centroid));
  }

  const wristDist = dist2D(centroid, lm[0]) / palmSize;
  return maxDist / palmSize < 0.58 && wristDist > 1.1;
}

/** State 6: Victory V-sign ✌️ — index & middle extended and spread, ring & pinky curled */
function isVictorySign(lm: NormalizedLandmark[], palmSize: number, f: FingerStates): boolean {
  if (!f.index || !f.middle || f.ring || f.pinky) return false;
  return dist2D(lm[8], lm[12]) / palmSize > 0.24;
}

/** Open hand: >= 4 fingers extended, not pinched */
function isOpenHand(lm: NormalizedLandmark[], palmSize: number, f: FingerStates): boolean {
  if (isFingerHeart(lm, palmSize, f) || isFiveFingerPinch(lm, palmSize)) return false;
  return f.total >= 4 && f.middle && f.ring;
}

/** Index pointing hand for State 2 */
function isIndexPointing(lm: NormalizedLandmark[], palmSize: number, f: FingerStates): boolean {
  const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
  return f.index && !f.middle && !f.ring && !f.pinky && pinchDist >= 0.42;
}

function getMirroredSprinklePointer(lm: NormalizedLandmark[]): Point2D {
  const rawX = (lm[8].x + lm[12].x) * 0.5;
  const rawY = (lm[8].y + lm[12].y) * 0.5;
  return {
    x: Math.max(0, Math.min(1, 1 - rawX)),
    y: Math.max(0, Math.min(1, rawY)),
  };
}

export class GestureRecognizer {
  private readonly singleHandHistory: Point2D[] = [];
  private readonly maxHistory = 30;

  public resetHistory(): void {
    this.singleHandHistory.length = 0;
  }

  public recognize(hands: NormalizedLandmark[][]): GestureResult {
    if (hands.length === 0) {
      this.resetHistory();
      return { state: null, label: 'Không thấy tay', sprinklePointer: null };
    }

    if (hands.length >= 2) {
      this.resetHistory();
      const h1 = hands[0];
      const h2 = hands[1];
      const palm1 = getPalmSize(h1);
      const palm2 = getPalmSize(h2);
      const avgPalm = (palm1 + palm2) / 2;

      // State 5: Two-hand heart (🫶)
      const indexDist = dist2D(h1[8], h2[8]) / avgPalm;
      const thumbDist = dist2D(h1[4], h2[4]) / avgPalm;
      const avgIndexY = (h1[8].y + h2[8].y) / 2;
      const avgThumbY = (h1[4].y + h2[4].y) / 2;
      if (indexDist < 0.78 && thumbDist < 0.78 && avgIndexY < avgThumbY - 0.015) {
        return { state: 5, label: 'Chụm 2 tay trái tim (🫶)', sprinklePointer: null };
      }

      const f1 = analyzeFingers(h1, palm1);
      const f2 = analyzeFingers(h2, palm2);
      const h1Open = isOpenHand(h1, palm1, f1);
      const h2Open = isOpenHand(h2, palm2, f2);
      const h1Point = isIndexPointing(h1, palm1, f1);
      const h2Point = isIndexPointing(h2, palm2, f2);

      // State 2: One open hand + one index-pointing hand
      if ((h1Open && h2Point) || (h2Open && h1Point)) {
        return { state: 2, label: '1 tay xòe + 1 tay giơ ngón trỏ', sprinklePointer: null };
      }

      // State 4: Both hands open
      const handsSeparation = dist2D(h1[9], h2[9]) / avgPalm;
      if (h1Open && h2Open && handsSeparation > 1.0) {
        return { state: 4, label: 'Xòe cả 2 bàn tay', sprinklePointer: null };
      }

      // Fallback if one hand is clearly doing a single-hand gesture (3, 6, 7)
      const single1 = this.classifyStaticSingleHand(h1);
      if (single1.state !== null && single1.state !== 1) return single1;
      const single2 = this.classifyStaticSingleHand(h2);
      if (single2.state !== null && single2.state !== 1) return single2;

      return { state: null, label: 'Chưa khớp cử chỉ 2 tay', sprinklePointer: null };
    }

    // Single-hand gestures (1, 3, 6, 7, 8)
    const lm = hands[0];
    this.singleHandHistory.push({ x: lm[9].x, y: lm[9].y });
    if (this.singleHandHistory.length > this.maxHistory) {
      this.singleHandHistory.shift();
    }

    const staticResult = this.classifyStaticSingleHand(lm);
    if (staticResult.state === 7 || staticResult.state === 3 || staticResult.state === 6) {
      return staticResult;
    }

    const palmSize = getPalmSize(lm);
    const f = analyzeFingers(lm, palmSize);
    const sprinklePointer = f.total >= 3 ? getMirroredSprinklePointer(lm) : null;

    // State 8: Raise 1 hand up then lower/sprinkle downward
    if (f.total >= 3 && this.isSprinkleSnowMotion()) {
      return {
        state: 8,
        label: 'Thả tuyết lấp lánh (theo ngón tay)',
        sprinklePointer,
      };
    }

    return { ...staticResult, sprinklePointer };
  }

  private classifyStaticSingleHand(lm: NormalizedLandmark[]): GestureResult {
    const palmSize = getPalmSize(lm);
    const f = analyzeFingers(lm, palmSize);

    if (isFiveFingerPinch(lm, palmSize)) {
      return { state: 7, label: 'Chụm 5 đầu ngón tay', sprinklePointer: null };
    }
    if (isFingerHeart(lm, palmSize, f)) {
      return { state: 3, label: 'Chụm ngón cái & trỏ (🫰)', sprinklePointer: null };
    }
    if (isVictorySign(lm, palmSize, f)) {
      return { state: 6, label: 'Giơ 2 ngón chữ V (✌️)', sprinklePointer: null };
    }
    if (isOpenHand(lm, palmSize, f)) {
      return { state: 1, label: 'Xòe 1 bàn tay', sprinklePointer: getMirroredSprinklePointer(lm) };
    }

    return { state: null, label: 'Chưa nhận diện cử chỉ', sprinklePointer: null };
  }

  private isSprinkleSnowMotion(): boolean {
    if (this.singleHandHistory.length < 8) return false;

    let minY = Infinity;
    let minIdx = 0;
    for (let i = 0; i < this.singleHandHistory.length; i++) {
      if (this.singleHandHistory[i].y < minY) {
        minY = this.singleHandHistory[i].y;
        minIdx = i;
      }
    }

    const latest = this.singleHandHistory[this.singleHandHistory.length - 1];
    const droppedAfterPeak = minIdx < this.singleHandHistory.length - 2 && latest.y - minY > 0.055;
    return minY < 0.54 && droppedAfterPeak;
  }
}

/**
 * Enforces strict sequential progression (current -> current + 1 up to 8)
 * and requires holding the expected gesture steadily for `holdDurationMs` (500ms).
 */
export class GestureStabilizer {
  private readonly holdDurationMs: number;
  private readonly missGraceMs: number;

  private candidateState: StateId | null = null;
  private candidateStartMs = 0;
  private lastMatchMs = 0;

  constructor(holdDurationMs = 500, missGraceMs = 140) {
    this.holdDurationMs = holdDurationMs;
    this.missGraceMs = missGraceMs;
  }

  public reset(): void {
    this.candidateState = null;
    this.candidateStartMs = 0;
    this.lastMatchMs = 0;
  }

  public update(
    raw: GestureResult,
    expectedState: StateId | null,
    nowMs = performance.now()
  ): StabilizedGestureResult {
    const matchesExpected = expectedState !== null && raw.state === expectedState;

    if (!matchesExpected) {
      if (this.candidateState !== null && nowMs - this.lastMatchMs > this.missGraceMs) {
        this.reset();
      }
      const progress =
        this.candidateState !== null && this.candidateState === expectedState
          ? Math.min(1, (nowMs - this.candidateStartMs) / this.holdDurationMs)
          : 0;
      return {
        rawState: raw.state,
        confirmedState: null,
        label: raw.label,
        holdProgress: progress,
        sprinklePointer: raw.sprinklePointer,
      };
    }

    if (this.candidateState !== expectedState) {
      this.candidateState = expectedState;
      this.candidateStartMs = nowMs;
      this.lastMatchMs = nowMs;
      return {
        rawState: raw.state,
        confirmedState: null,
        label: raw.label,
        holdProgress: 0,
        sprinklePointer: raw.sprinklePointer,
      };
    }

    this.lastMatchMs = nowMs;
    const elapsed = nowMs - this.candidateStartMs;
    const holdProgress = Math.min(1, elapsed / this.holdDurationMs);

    return {
      rawState: raw.state,
      confirmedState: holdProgress >= 1 ? expectedState : null,
      label: raw.label,
      holdProgress,
      sprinklePointer: raw.sprinklePointer,
    };
  }
}
