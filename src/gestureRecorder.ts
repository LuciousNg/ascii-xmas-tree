import { GESTURE_CONFIG, GestureConfig } from './config';
import {
  analyzeHand,
  diagnosePinch,
  diagnoseTwoOpenHigh,
  Hand,
  highSpread,
  isHeart,
  isIndexPointing,
  isOpenHand,
  isPinch,
  isSpinPose,
  isSprinklePose,
  isTwoOpenAtChest,
  isTwoOpenHigh,
  isVictory,
} from './gestureRecognizer';

export const RECORD_DURATION_MS = 3000;

const r4 = (v: number) => Math.round(v * 10000) / 10000;

export interface RecordedHand {
  /** 21 points [x, y, z], camera frame, not mirrored. */
  landmarks: number[][];
  features: {
    palm: number;
    thumb: boolean;
    index: boolean;
    middle: boolean;
    ring: boolean;
    pinky: boolean;
    extendedCount: number;
    looseCount: number;
    pinchDist: number;
    dirY: number;
  };
  poses: {
    open: boolean;
    pointing: boolean;
    pinch: boolean;
    victory: boolean;
    sprinkle: boolean;
    spin: boolean;
  };
}

export interface RecordedFrame {
  /** Milliseconds since the start of the recording. */
  t: number;
  handCount: number;
  hands: RecordedHand[];
  twoHands: {
    heart: boolean;
    openAtChest: boolean;
    openHigh: boolean;
    spreadPalm: number;
  } | null;
  pinchFailures: string[];
  openHighFailures: string[];
}

export interface Recording {
  createdAt: string;
  durationMs: number;
  state: number;
  video: { width: number; height: number };
  config: GestureConfig;
  frames: RecordedFrame[];
}

export function snapshotFrame(hands: readonly Hand[], t: number, cfg: GestureConfig = GESTURE_CONFIG): RecordedFrame {
  const recorded = hands.map((h): RecordedHand => {
    const f = analyzeHand(h, cfg);
    return {
      landmarks: h.map((p) => [r4(p.x), r4(p.y), r4(p.z ?? 0)]),
      features: {
        palm: r4(f.palm),
        thumb: f.thumb,
        index: f.index,
        middle: f.middle,
        ring: f.ring,
        pinky: f.pinky,
        extendedCount: f.extendedCount,
        looseCount: f.looseCount,
        pinchDist: r4(f.pinchDist),
        dirY: r4(f.dirY),
      },
      poses: {
        open: isOpenHand(f, cfg),
        pointing: isIndexPointing(f, cfg),
        pinch: isPinch(f, cfg),
        victory: isVictory(h, f, cfg),
        sprinkle: isSprinklePose(f, cfg),
        spin: isSpinPose(f, cfg),
      },
    };
  });

  const twoHands =
    hands.length >= 2
      ? {
          heart: isHeart(hands[0], hands[1], cfg),
          openAtChest: isTwoOpenAtChest(hands[0], hands[1], cfg),
          openHigh: isTwoOpenHigh(hands[0], hands[1], cfg),
          spreadPalm: r4(highSpread(hands[0], hands[1])),
        }
      : null;

  return {
    t: Math.round(t),
    handCount: hands.length,
    hands: recorded,
    twoHands,
    pinchFailures: diagnosePinch(hands, cfg).failures,
    openHighFailures: diagnoseTwoOpenHigh(hands, cfg).failures,
  };
}

/**
 * Records landmarks and derived values for a fixed duration, including frames with
 * no hand. Never stores camera images.
 */
export class GestureRecorder {
  private startT: number | null = null;
  private frames: RecordedFrame[] = [];
  private meta: Omit<Recording, 'frames' | 'createdAt' | 'durationMs' | 'config'> | null = null;
  private createdAt = '';

  public isRecording(): boolean {
    return this.startT !== null;
  }

  public remainingMs(nowMs: number): number {
    return this.startT === null ? 0 : Math.max(0, this.startT + RECORD_DURATION_MS - nowMs);
  }

  public start(nowMs: number, state: number, video: { width: number; height: number }): void {
    this.startT = nowMs;
    this.frames = [];
    this.meta = { state, video };
    this.createdAt = new Date().toISOString();
  }

  /** Adds one frame. Returns the finished recording once the duration has passed. */
  public push(hands: readonly Hand[], nowMs: number): Recording | null {
    if (this.startT === null || !this.meta) return null;
    const t = nowMs - this.startT;
    if (t > RECORD_DURATION_MS) {
      const result: Recording = {
        createdAt: this.createdAt,
        durationMs: RECORD_DURATION_MS,
        ...this.meta,
        config: { ...GESTURE_CONFIG },
        frames: this.frames,
      };
      this.startT = null;
      this.frames = [];
      this.meta = null;
      return result;
    }
    this.frames.push(snapshotFrame(hands, t));
    return null;
  }
}
