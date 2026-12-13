import { GESTURE_CONFIG, GestureConfig } from './config';

interface Sample {
  t: number;
  x: number;
  y: number;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Detects a fingertip drawing a full circle within a time window.
 * Sums the signed angle swept around the centroid of the recent path, so a line,
 * a back-and-forth swipe or tremor (radius too small) never adds up to a full turn.
 */
export class CircleTracker {
  private samples: Sample[] = [];
  /** Last measured values, for the debug panel. */
  public turns = 0;
  public radius = 0;

  public reset(): void {
    this.samples.length = 0;
    this.turns = 0;
    this.radius = 0;
  }

  public lastPoint(): { x: number; y: number } | null {
    const s = this.samples[this.samples.length - 1];
    return s ? { x: s.x, y: s.y } : null;
  }

  /** Returns true once per completed circle, then starts over. */
  public update(t: number, x: number, y: number, palm: number, cfg: GestureConfig = GESTURE_CONFIG): boolean {
    this.samples.push({ t, x, y });
    const from = t - cfg.circleWindowMs;
    while (this.samples.length > 0 && this.samples[0].t < from) this.samples.shift();
    if (this.samples.length < 6) {
      this.turns = 0;
      return false;
    }

    let cx = 0;
    let cy = 0;
    for (const s of this.samples) {
      cx += s.x;
      cy += s.y;
    }
    cx /= this.samples.length;
    cy /= this.samples.length;

    const minR = cfg.circleMinRadiusPalm * palm;
    let sum = 0;
    let rSum = 0;
    let prevAngle: number | null = null;
    for (const s of this.samples) {
      const r = Math.hypot(s.x - cx, s.y - cy);
      rSum += r;
      if (r < minR * 0.5) continue;
      const a = Math.atan2(s.y - cy, s.x - cx);
      if (prevAngle !== null) sum += wrapAngle(a - prevAngle);
      prevAngle = a;
    }

    const meanR = rSum / this.samples.length;
    this.turns = Math.abs(sum) / (Math.PI * 2);
    this.radius = meanR / palm;

    if (meanR >= minR && this.turns >= cfg.circleTurns) {
      this.samples.length = 0;
      return true;
    }
    return false;
  }
}

/**
 * Counts direction reversals of a horizontal coordinate (hysteresis = threshold).
 * Becomes active at `spinReversals` reversals inside `spinWindowMs`, and stays active
 * until no reversal happened for `spinReleaseMs`.
 */
export class OscillationTracker {
  private anchor: number | null = null;
  private extreme = 0;
  private dir: -1 | 0 | 1 = 0;
  private reversals: number[] = [];
  private lastReversalT = -Infinity;
  private active = false;

  public reset(): void {
    this.anchor = null;
    this.extreme = 0;
    this.dir = 0;
    this.reversals.length = 0;
    this.lastReversalT = -Infinity;
    this.active = false;
  }

  public isActive(): boolean {
    return this.active;
  }

  public reversalCount(): number {
    return this.reversals.length;
  }

  public update(t: number, x: number, threshold: number, cfg: GestureConfig = GESTURE_CONFIG): boolean {
    const from = t - cfg.spinWindowMs;
    while (this.reversals.length > 0 && this.reversals[0] < from) this.reversals.shift();

    if (this.anchor === null) {
      this.anchor = x;
      this.extreme = x;
    } else if (this.dir === 0) {
      if (x - this.anchor >= threshold) {
        this.dir = 1;
        this.extreme = x;
      } else if (this.anchor - x >= threshold) {
        this.dir = -1;
        this.extreme = x;
      }
    } else if (this.dir === 1) {
      if (x > this.extreme) {
        this.extreme = x;
      } else if (this.extreme - x >= threshold) {
        this.markReversal(t, -1, x);
      }
    } else if (x < this.extreme) {
      this.extreme = x;
    } else if (x - this.extreme >= threshold) {
      this.markReversal(t, 1, x);
    }

    if (this.reversals.length >= cfg.spinReversals) this.active = true;
    if (this.active && t - this.lastReversalT > cfg.spinReleaseMs) this.active = false;
    return this.active;
  }

  private markReversal(t: number, dir: -1 | 1, x: number): void {
    this.dir = dir;
    this.extreme = x;
    this.reversals.push(t);
    this.lastReversalT = t;
  }
}
