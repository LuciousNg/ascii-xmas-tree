import { GESTURE_CONFIG, GestureConfig } from './config';
import {
  analyzeHand,
  describeHands,
  diagnosePinch,
  diagnoseHorns,
  diagnoseTwoOpen,
  Diagnosis,
  dist2D,
  findOpenPlusPointing,
  Hand,
  heartMetrics,
  isHeart,
  isHorns,
  isIndexPointing,
  isOpenHand,
  isPinch,
  isSpinPose,
  isSprinklePose,
  sprinkleFailures,
  isTwoOpenHands,
  isVictory,
  palmSize,
  Point2D,
} from './gestureRecognizer';
import { CircleTracker, OscillationTracker } from './motionTrackers';
import { STEP_GUIDE, StepWithGesture } from './gestureGuide';
import { LAST_SEQUENTIAL_STATE, StateId } from './types';

export type ExtraGesture = 'heart' | 'victory' | 'sprinkle' | 'spin';

/**
 * From step 6 several gestures are available at once. Only one is active at a time:
 * the first one in this list that matches wins, and every gesture after it is
 * cancelled immediately.
 */
export const EXTRA_PRIORITY: readonly ExtraGesture[] = ['heart', 'victory', 'sprinkle', 'spin'];

const EXTRA_NAMES: Record<ExtraGesture, string> = {
  heart: 'Trái tim',
  victory: 'Chữ V',
  sprinkle: 'Rắc tuyết',
  spin: 'Xoay cây',
};

export type GestureEvent = { kind: 'step'; to: StateId } | { kind: 'victory' };

export interface ControllerContext {
  state: StateId;
  locked: boolean;
}

export interface ControllerOutput {
  /** What the raw classifiers see, regardless of the current step. */
  raw: string;
  /** Gesture currently being tracked toward confirmation. */
  pending: string;
  progress: number;
  events: GestureEvent[];
  /** Mirrored horizontal position (0 = left of the screen) while sprinkling, else null. */
  sprinkleX: number | null;
  spinning: boolean;
  metrics: Record<string, string>;
}

/** Wall-clock hold with a grace period for brief misses; also sums time on matched frames only. */
class HoldTimer {
  private start: number | null = null;
  private prevMatched = false;
  private prevT = 0;
  public lastMatch = 0;
  public seenMs = 0;

  public get active(): boolean {
    return this.start !== null;
  }

  public elapsed(t: number): number {
    return this.start === null ? 0 : t - this.start;
  }

  public reset(): void {
    this.start = null;
    this.prevMatched = false;
    this.seenMs = 0;
  }

  public update(t: number, matched: boolean, graceMs: number): void {
    if (matched) {
      if (this.start === null) {
        this.start = t;
        this.seenMs = 0;
      } else if (this.prevMatched) {
        this.seenMs += t - this.prevT;
      }
      this.lastMatch = t;
    } else if (this.start !== null && t - this.lastMatch > graceMs) {
      this.reset();
    }
    this.prevMatched = matched;
    this.prevT = t;
  }
}

const f2 = (v: number) => v.toFixed(2);

function showDiagnosis(out: ControllerOutput, d: Diagnosis): void {
  Object.assign(out.metrics, d.info);
  out.metrics['Không đạt'] = d.failures.length === 0 ? 'không có' : d.failures.map((f) => `\n  - ${f}`).join('');
}

function nearestTo(hands: readonly Hand[], indices: number[], ref: Point2D | null, landmark: number): number {
  if (indices.length === 0) return -1;
  if (!ref || indices.length === 1) return indices[0];
  let best = indices[0];
  let bestD = Infinity;
  for (const i of indices) {
    const d = dist2D(hands[i][landmark], ref);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

export class GestureController {
  private readonly cfg: GestureConfig;
  private lastState: StateId | null = null;

  private readonly stepHold = new HoldTimer();
  private readonly circle = new CircleTracker();
  private circlePoseAt = -Infinity;

  private readonly heart = new HoldTimer();
  private readonly victory = new HoldTimer();
  private victoryArmed = true;
  private lastVictorySeen = -Infinity;
  private readonly sprinkle = new HoldTimer();
  private sprinkleX = 0.5;
  private readonly spin = new OscillationTracker();
  private spinPoseAt = -Infinity;
  private spinRef: Point2D | null = null;

  constructor(cfg: GestureConfig = GESTURE_CONFIG) {
    this.cfg = cfg;
  }

  public reset(): void {
    this.resetTrackers();
    this.victoryArmed = true;
    this.lastVictorySeen = -Infinity;
  }

  public update(hands: readonly Hand[], t: number, ctx: ControllerContext): ControllerOutput {
    if (ctx.state !== this.lastState) {
      this.reset();
      this.lastState = ctx.state;
    }

    const out: ControllerOutput = {
      raw: describeHands(hands, this.cfg),
      pending: '',
      progress: 0,
      events: [],
      sprinkleX: null,
      spinning: false,
      metrics: {},
    };

    // V re-arm is tracked even during the cooldown, so holding V through it never re-fires.
    if (hands.some((h) => isVictory(h, analyzeHand(h, this.cfg), this.cfg))) this.lastVictorySeen = t;
    if (!this.victoryArmed && t - this.lastVictorySeen >= this.cfg.victoryRearmMs) this.victoryArmed = true;

    if (ctx.locked) {
      this.resetTrackers();
      out.pending = 'Đang khóa giữa hai bước';
      return out;
    }

    if (ctx.state < LAST_SEQUENTIAL_STATE) {
      this.updateStep(hands, t, (ctx.state + 1) as StateId, out);
    } else {
      this.updateExtras(hands, t, ctx.state, out);
    }
    return out;
  }

  private resetTrackers(): void {
    this.stepHold.reset();
    this.circle.reset();
    this.circlePoseAt = -Infinity;
    for (const g of EXTRA_PRIORITY) this.resetExtra(g);
  }

  private resetExtra(g: ExtraGesture): void {
    if (g === 'heart') this.heart.reset();
    else if (g === 'victory') this.victory.reset();
    else if (g === 'sprinkle') this.sprinkle.reset();
    else {
      this.spin.reset();
      this.spinPoseAt = -Infinity;
      this.spinRef = null;
    }
  }

  // ---------- Steps 1-6 (strict order) ----------

  private updateStep(hands: readonly Hand[], t: number, to: StateId, out: ControllerOutput): void {
    const cfg = this.cfg;
    out.pending = STEP_GUIDE[to as StepWithGesture].name;
    out.metrics['Số tay'] = String(hands.length);

    switch (to) {
      case 1: {
        const matched = hands.length === 1 && isOpenHand(analyzeHand(hands[0], cfg), cfg);
        this.staticStep(t, to, matched, out);
        break;
      }
      case 2: {
        const idx = findOpenPlusPointing(hands, cfg);
        this.circleStep(t, to, idx >= 0 ? hands[idx] : null, out);
        break;
      }
      case 3: {
        showDiagnosis(out, diagnosePinch(hands, cfg));
        this.staticStep(t, to, hands.some((h) => isPinch(analyzeHand(h, cfg), cfg)), out);
        break;
      }
      case 4: {
        const candidates = hands
          .map((h, i) => (isIndexPointing(analyzeHand(h, cfg), cfg) ? i : -1))
          .filter((i) => i >= 0);
        const idx = nearestTo(hands, candidates, this.circle.lastPoint(), 8);
        this.circleStep(t, to, idx >= 0 ? hands[idx] : null, out);
        break;
      }
      case 5: {
        showDiagnosis(out, diagnoseTwoOpen(hands, cfg));
        this.staticStep(t, to, hands.length === 2 && isTwoOpenHands(hands[0], hands[1], cfg), out);
        break;
      }
      case 6: {
        showDiagnosis(out, diagnoseHorns(hands, cfg));
        this.staticStep(t, to, hands.some((h) => isHorns(analyzeHand(h, cfg), cfg)), out);
        break;
      }
      default:
        break;
    }
  }

  private staticStep(t: number, to: StateId, matched: boolean, out: ControllerOutput): void {
    this.stepHold.update(t, matched, this.cfg.missGraceMs);
    const elapsed = this.stepHold.elapsed(t);
    out.progress = Math.min(1, elapsed / this.cfg.holdMs);
    out.metrics['Giữ (ms)'] = String(Math.round(elapsed));
    if (matched && elapsed >= this.cfg.holdMs) {
      out.events.push({ kind: 'step', to });
      this.stepHold.reset();
    }
  }

  /** Dynamic step: no hold time, the circle itself is the confirmation. */
  private circleStep(t: number, to: StateId, hand: Hand | null, out: ControllerOutput): void {
    if (hand) {
      this.circlePoseAt = t;
      if (this.circle.update(t, hand[8].x, hand[8].y, palmSize(hand), this.cfg)) {
        out.events.push({ kind: 'step', to });
      }
    } else if (t - this.circlePoseAt > this.cfg.poseGraceMs) {
      this.circle.reset();
    }
    out.progress = Math.min(1, this.circle.turns / this.cfg.circleTurns);
    out.metrics['Vòng'] = f2(this.circle.turns);
    out.metrics['Bán kính (lần cỡ tay)'] = f2(this.circle.radius);
  }

  // ---------- From step 6 (any order, one at a time) ----------

  private updateExtras(hands: readonly Hand[], t: number, state: StateId, out: ControllerOutput): void {
    const cfg = this.cfg;
    const feats = hands.map((h) => analyzeHand(h, cfg));
    const heartAvailable = state === LAST_SEQUENTIAL_STATE;
    const handsLost = hands.length < 2;

    const heartRaw = heartAvailable && hands.length === 2 && isHeart(hands[0], hands[1], cfg);
    const heartInLossGrace =
      heartAvailable && this.heart.active && handsLost && t - this.heart.lastMatch <= cfg.heartLossGraceMs;

    const victoryIdx = feats.findIndex((f, i) => isVictory(hands[i], f, cfg));
    const sprinkleIdx = feats.findIndex((f) => isSprinklePose(f, cfg));
    if (feats.length > 0) {
      out.metrics['Rắc tuyết'] =
        sprinkleIdx >= 0 ? 'đạt' : feats.map((f, i) => `tay ${i + 1}: ${sprinkleFailures(f, cfg).join(', ')}`).join(' | ');
    }
    const spinCandidates = feats.map((f, i) => (isSpinPose(f, cfg) ? i : -1)).filter((i) => i >= 0);
    const spinIdx = nearestTo(hands, spinCandidates, this.spinRef, 12);

    const matches: Record<ExtraGesture, boolean> = {
      heart: heartRaw || heartInLossGrace,
      victory: victoryIdx >= 0,
      sprinkle: sprinkleIdx >= 0,
      spin: spinIdx >= 0,
    };
    const top = EXTRA_PRIORITY.find((g) => matches[g]) ?? null;
    if (top !== null) {
      const rank = EXTRA_PRIORITY.indexOf(top);
      for (let i = rank + 1; i < EXTRA_PRIORITY.length; i++) this.resetExtra(EXTRA_PRIORITY[i]);
    }

    // Heart (step 7, once): tracking may drop while the hands touch.
    if (heartAvailable) {
      this.heart.update(t, top === 'heart' && heartRaw, handsLost ? cfg.heartLossGraceMs : cfg.missGraceMs);
      if (hands.length === 2) {
        const m = heartMetrics(hands[0], hands[1]);
        out.metrics['Trái tim: khe ngón trỏ / ngón cái'] = `${f2(m.indexGap)} / ${f2(m.thumbGap)}`;
      }
      out.metrics['Trái tim: thấy tay (ms)'] = String(Math.round(this.heart.seenMs));
      if (
        heartRaw &&
        this.heart.elapsed(t) >= cfg.holdMs &&
        this.heart.seenMs >= cfg.heartMinSeenMs
      ) {
        out.events.push({ kind: 'step', to: (LAST_SEQUENTIAL_STATE + 1) as StateId });
        this.heart.reset();
      }
    }

    // V sign: one color per raise.
    this.victory.update(t, top === 'victory', cfg.missGraceMs);
    if (top === 'victory' && this.victoryArmed && this.victory.elapsed(t) >= cfg.holdMs) {
      out.events.push({ kind: 'victory' });
      this.victoryArmed = false;
      this.victory.reset();
    }
    out.metrics['Chữ V sẵn sàng'] = this.victoryArmed ? 'có' : 'chưa (thả tay)';

    // Sprinkle: continuous while the pose holds.
    this.sprinkle.update(t, top === 'sprinkle', cfg.missGraceMs);
    if (top === 'sprinkle') this.sprinkleX = 1 - hands[sprinkleIdx][9].x;
    if (this.sprinkle.active && this.sprinkle.elapsed(t) >= cfg.sprinkleHoldMs) {
      out.sprinkleX = this.sprinkleX;
    }

    // Spin: wrist shake with fingers up.
    if (top === 'spin') {
      const h = hands[spinIdx];
      this.spinPoseAt = t;
      this.spinRef = h[12];
      this.spin.update(t, h[12].x, cfg.spinAmplitudePalm * palmSize(h), cfg);
    } else if (t - this.spinPoseAt > cfg.poseGraceMs) {
      this.spin.reset();
      this.spinRef = null;
    }
    out.spinning = this.spin.isActive();
    out.metrics['Xoay: số lần đổi chiều'] = String(this.spin.reversalCount());

    if (top) {
      out.pending = EXTRA_NAMES[top];
      if (top === 'heart') out.progress = Math.min(1, this.heart.elapsed(t) / cfg.holdMs);
      else if (top === 'victory') out.progress = this.victoryArmed ? Math.min(1, this.victory.elapsed(t) / cfg.holdMs) : 0;
      else if (top === 'sprinkle') out.progress = Math.min(1, this.sprinkle.elapsed(t) / cfg.sprinkleHoldMs);
      else out.progress = Math.min(1, this.spin.reversalCount() / cfg.spinReversals);
    } else {
      out.pending = heartAvailable ? 'Trái tim hoặc cử chỉ thêm' : 'Cử chỉ thêm';
    }
  }
}
