import { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { StateId } from './types';

export interface GestureResult {
  state: StateId | null;
  label: string;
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
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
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
    return wristToTip > wristToPip * 1.12 && mcpToTip > palmSize * 0.52;
  };

  const thumb =
    dist2D(lm[4], lm[17]) > dist2D(lm[3], lm[17]) * 1.08 &&
    dist2D(lm[4], lm[5]) > palmSize * 0.42;

  const index = isExtended(5, 6, 8);
  const middle = isExtended(9, 10, 12);
  const ring = isExtended(13, 14, 16);
  const pinky = isExtended(17, 18, 20);

  const total = [thumb, index, middle, ring, pinky].filter(Boolean).length;
  return { thumb, index, middle, ring, pinky, total };
}

export class GestureRecognizer {
  private readonly indexHistory: Point2D[] = [];
  private readonly maxHistory = 22;

  public reset(): void {
    this.indexHistory.length = 0;
  }

  public recognize(hands: NormalizedLandmark[][]): GestureResult {
    if (hands.length === 0) {
      this.reset();
      return { state: null, label: 'Không thấy tay' };
    }

    // Two-hand gestures (State 5 & State 4)
    if (hands.length >= 2) {
      this.reset();
      const h1 = hands[0];
      const h2 = hands[1];
      const palm1 = getPalmSize(h1);
      const palm2 = getPalmSize(h2);
      const avgPalm = (palm1 + palm2) / 2;

      // State 5: Heart shape with 2 hands (index tips close + thumb tips close + index above thumb)
      const indexDist = dist2D(h1[8], h2[8]) / avgPalm;
      const thumbDist = dist2D(h1[4], h2[4]) / avgPalm;
      const avgIndexY = (h1[8].y + h2[8].y) / 2;
      const avgThumbY = (h1[4].y + h2[4].y) / 2;

      if (indexDist < 0.72 && thumbDist < 0.72 && avgIndexY < avgThumbY - 0.02) {
        return { state: 5, label: 'Chụm 2 tay trái tim' };
      }

      // State 4: Both hands open (>= 4 fingers extended per hand, total >= 8)
      const f1 = analyzeFingers(h1, palm1);
      const f2 = analyzeFingers(h2, palm2);
      if (f1.total >= 4 && f2.total >= 4 && f1.total + f2.total >= 8) {
        return { state: 4, label: 'Xòe cả 2 bàn tay' };
      }

      return { state: null, label: 'Chưa khớp cử chỉ 2 tay' };
    }

    // Single-hand gestures (State 1, State 2, State 3)
    const lm = hands[0];
    const palmSize = getPalmSize(lm);
    const fingers = analyzeFingers(lm, palmSize);

    // State 1: One open hand (all 5 fingers extended)
    if (fingers.total === 5) {
      this.reset();
      return { state: 1, label: 'Xòe 1 bàn tay' };
    }

    // Pointing with index finger only (middle, ring, pinky curled)
    if (fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky) {
      this.indexHistory.push({ x: lm[8].x, y: lm[8].y });
      if (this.indexHistory.length > this.maxHistory) {
        this.indexHistory.shift();
      }

      // Check circular / arc motion over recent ~18-22 frames -> State 2
      if (this.indexHistory.length >= 12) {
        const { span, angularSweep } = this.analyzeTrajectory(this.indexHistory, palmSize);
        if (span > 0.35 && Math.abs(angularSweep) > 1.35) {
          return { state: 2, label: 'Xoay ngón trỏ' };
        }
      }

      // Check still pointing over recent ~15 frames -> State 3
      const recentSlice = this.indexHistory.slice(-15);
      const { span: recentSpan } = this.analyzeTrajectory(recentSlice, palmSize);
      if (recentSpan < 0.22) {
        return { state: 3, label: 'Giơ 1 ngón trỏ' };
      }

      return { state: null, label: 'Đang di chuyển ngón trỏ...' };
    }

    this.reset();
    return { state: null, label: 'Chưa nhận diện cử chỉ' };
  }

  private analyzeTrajectory(
    points: readonly Point2D[],
    palmSize: number
  ): { span: number; angularSweep: number } {
    if (points.length < 2) {
      return { span: 0, angularSweep: 0 };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let sumX = 0;
    let sumY = 0;

    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      sumX += p.x;
      sumY += p.y;
    }

    const cx = sumX / points.length;
    const cy = sumY / points.length;
    const span = Math.hypot(maxX - minX, maxY - minY) / palmSize;

    let angularSweep = 0;
    let prevAngle = Math.atan2(points[0].y - cy, points[0].x - cx);
    for (let i = 1; i < points.length; i++) {
      const angle = Math.atan2(points[i].y - cy, points[i].x - cx);
      let delta = angle - prevAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      angularSweep += delta;
      prevAngle = angle;
    }

    return { span, angularSweep };
  }
}
