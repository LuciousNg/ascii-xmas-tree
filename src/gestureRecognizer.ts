import { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { StateId } from './types';

export interface GestureResult {
  state: StateId | null;
  label: string;
}

export interface StabilizedGestureResult {
  rawState: StateId | null;
  confirmedState: StateId | null;
  label: string;
  holdProgress: number; // 0..1
}

interface Point2D {
  x: number;
  y: number;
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

/** State 3: Single-hand finger heart / pinch (🫰) — thumb #4 & index #8 pinched, other 3 curled */
function isFingerHeart(lm: NormalizedLandmark[], palmSize: number, f: FingerStates): boolean {
  const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
  const othersCurled = !f.middle && !f.ring && !f.pinky;
  return pinchDist < 0.42 && othersCurled;
}

/** Open hand: at least 4 fingers extended (including middle & ring so it's clearly open) */
function isOpenHand(lm: NormalizedLandmark[], palmSize: number, f: FingerStates): boolean {
  if (isFingerHeart(lm, palmSize, f)) return false;
  return f.total >= 4 && f.middle && f.ring;
}

/** Index pointing hand for State 2: index extended, middle/ring/pinky curled, not pinched (🫰) */
function isIndexPointing(lm: NormalizedLandmark[], palmSize: number, f: FingerStates): boolean {
  const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
  return f.index && !f.middle && !f.ring && !f.pinky && pinchDist >= 0.42;
}

export class GestureRecognizer {
  public recognize(hands: NormalizedLandmark[][]): GestureResult {
    if (hands.length === 0) {
      return { state: null, label: 'Không thấy tay' };
    }

    // Two-hand gestures (Priority: State 5 -> State 2 -> State 4)
    if (hands.length >= 2) {
      const h1 = hands[0];
      const h2 = hands[1];
      const palm1 = getPalmSize(h1);
      const palm2 = getPalmSize(h2);
      const avgPalm = (palm1 + palm2) / 2;

      // 1. State 5: Two-hand heart (🫶) — both index tips close & both thumb tips close
      const indexDist = dist2D(h1[8], h2[8]) / avgPalm;
      const thumbDist = dist2D(h1[4], h2[4]) / avgPalm;
      const avgIndexY = (h1[8].y + h2[8].y) / 2;
      const avgThumbY = (h1[4].y + h2[4].y) / 2;

      if (indexDist < 0.78 && thumbDist < 0.78 && avgIndexY < avgThumbY - 0.015) {
        return { state: 5, label: 'Chụm 2 tay trái tim (🫶)' };
      }

      const f1 = analyzeFingers(h1, palm1);
      const f2 = analyzeFingers(h2, palm2);

      // 2. State 2: One open hand + one index-pointing/circling hand
      const h1Open = isOpenHand(h1, palm1, f1);
      const h2Open = isOpenHand(h2, palm2, f2);
      const h1Point = isIndexPointing(h1, palm1, f1);
      const h2Point = isIndexPointing(h2, palm2, f2);

      if ((h1Open && h2Point) || (h2Open && h1Point)) {
        return { state: 2, label: '1 tay xòe + 1 tay giơ ngón trỏ' };
      }

      // 3. State 4: Both hands open and separated
      const handsSeparation = dist2D(h1[9], h2[9]) / avgPalm;
      if (h1Open && h2Open && handsSeparation > 1.0) {
        return { state: 4, label: 'Xòe cả 2 bàn tay' };
      }

      // If one hand is doing 🫰 while the other is relaxed/incidental, still allow State 3
      if (isFingerHeart(h1, palm1, f1) || isFingerHeart(h2, palm2, f2)) {
        return { state: 3, label: 'Chụm ngón cái & trỏ (🫰)' };
      }

      return { state: null, label: 'Chưa khớp cử chỉ 2 tay' };
    }

    // Single-hand gestures (Priority: State 3 🫰 -> State 1 open hand)
    const lm = hands[0];
    const palmSize = getPalmSize(lm);
    const fingers = analyzeFingers(lm, palmSize);

    // State 3: Finger heart / pinch (🫰)
    if (isFingerHeart(lm, palmSize, fingers)) {
      return { state: 3, label: 'Chụm ngón cái & trỏ (🫰)' };
    }

    // State 1: Single open hand
    if (isOpenHand(lm, palmSize, fingers)) {
      return { state: 1, label: 'Xòe 1 bàn tay' };
    }

    return { state: null, label: 'Chưa nhận diện cử chỉ' };
  }
}

/**
 * Debounces raw per-frame gesture predictions so a state only triggers
 * after holding the same gesture steadily for `holdDurationMs` (default 500ms).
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

  public update(raw: GestureResult, nowMs = performance.now()): StabilizedGestureResult {
    if (raw.state === null) {
      if (this.candidateState !== null && nowMs - this.lastMatchMs > this.missGraceMs) {
        this.reset();
      }
      const progress =
        this.candidateState !== null
          ? Math.min(1, (nowMs - this.candidateStartMs) / this.holdDurationMs)
          : 0;
      return {
        rawState: null,
        confirmedState: null,
        label: raw.label,
        holdProgress: progress,
      };
    }

    if (raw.state !== this.candidateState) {
      this.candidateState = raw.state;
      this.candidateStartMs = nowMs;
      this.lastMatchMs = nowMs;
      return {
        rawState: raw.state,
        confirmedState: null,
        label: raw.label,
        holdProgress: 0,
      };
    }

    this.lastMatchMs = nowMs;
    const elapsed = nowMs - this.candidateStartMs;
    const holdProgress = Math.min(1, elapsed / this.holdDurationMs);

    return {
      rawState: raw.state,
      confirmedState: holdProgress >= 1 ? raw.state : null,
      label: raw.label,
      holdProgress,
    };
  }
}
