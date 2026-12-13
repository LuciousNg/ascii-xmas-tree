import { describe, expect, it } from 'vitest';
import { ControllerOutput, EXTRA_PRIORITY, GestureController } from '../src/gestureController';
import { Landmark } from '../src/gestureRecognizer';
import { StateMachine } from '../src/stateMachine';
import { StateId } from '../src/types';
import {
  cuppedUp,
  fist,
  heartPair,
  horns,
  jitter,
  makeHand,
  openHand,
  pinchHand,
  pointing,
  sprinkleHand,
  victory,
} from './handFixtures';

type Frame = (t: number) => Landmark[][];

const FPS = 30;
const DT = 1000 / FPS;

/** Drives the real state machine with the controller, like main.ts does. */
class Harness {
  sm = new StateMachine();
  ctrl = new GestureController();
  t = 0;
  stepTimes: Array<{ to: StateId; t: number }> = [];
  themeChanges = 0;
  last!: ControllerOutput;

  constructor(start: StateId = 0, private readonly dt = DT) {
    if (start > 0) this.sm.debugSetState(start);
  }

  run(frame: Frame, durationMs: number): this {
    const end = this.t + durationMs;
    const t0 = this.t;
    for (; this.t < end; this.t += this.dt) {
      const out = this.ctrl.update(frame(this.t - t0), this.t, {
        state: this.sm.getState(),
        locked: this.sm.isLocked(this.t),
      });
      for (const e of out.events) {
        if (e.kind === 'step' && this.sm.tryAdvance(e.to, this.t)) this.stepTimes.push({ to: e.to, t: this.t });
        if (e.kind === 'victory' && this.sm.tryGestureTheme(this.t)) this.themeChanges++;
      }
      this.sm.setSprinkle(out.sprinkleX);
      this.sm.setSpinning(out.spinning);
      this.last = out;
    }
    return this;
  }
}

const none: Frame = () => [];
const still = (...hands: Landmark[][]): Frame => () => hands;

/** Moves a hand so its index fingertip draws a circle with the given period. */
function circlingPointer(periodMs: number, cx = 0.6, cy = 0.5, r = 0.06): (t: number) => Landmark[] {
  return (t) => {
    const a = (2 * Math.PI * t) / periodMs;
    return pointing({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  };
}

describe('step 1: one open hand', () => {
  it('confirms after holding 0.5 s, not before', () => {
    const h = new Harness().run(still(openHand()), 450);
    expect(h.sm.getState()).toBe(0);
    h.run(still(openHand()), 150);
    expect(h.sm.getState()).toBe(1);
  });

  it('two open hands do not count', () => {
    const h = new Harness().run(still(openHand({ x: 0.3 }), openHand({ x: 0.7 })), 2000);
    expect(h.sm.getState()).toBe(0);
  });

  it('a 100 ms tracking gap does not break the hold, a 300 ms gap does', () => {
    const shortGap: Frame = (t) => (t >= 200 && t < 300 ? [] : [openHand()]);
    expect(new Harness().run(shortGap, 600).sm.getState()).toBe(1);

    const longGap: Frame = (t) => (t >= 200 && t < 500 ? [] : [openHand()]);
    expect(new Harness().run(longGap, 900).sm.getState()).toBe(0);
  });
});

describe('detection rate', () => {
  // The camera is read at most 30 times a second (handTracker.ts): a step must not come more
  // than 50 ms later than with 60 readings a second.
  const firstStep = (hz: number, start: StateId, frame: Frame) => {
    const h = new Harness(start, 1000 / hz).run(frame, 3000);
    expect(h.stepTimes.length).toBeGreaterThan(0);
    return h.stepTimes[0].t;
  };

  it('a held pose confirms at most 50 ms later at 30 Hz than at 60 Hz', () => {
    const at30 = firstStep(30, 0, still(openHand()));
    const at60 = firstStep(60, 0, still(openHand()));
    expect(at30 - at60).toBeLessThanOrEqual(50);
  });

  it('a drawn circle confirms at most 50 ms later at 30 Hz than at 60 Hz', () => {
    const ptr = circlingPointer(1200);
    const frame: Frame = (t) => [openHand({ x: 0.25 }), ptr(t)];
    const at30 = firstStep(30, 1, frame);
    const at60 = firstStep(60, 1, frame);
    expect(at30 - at60).toBeLessThanOrEqual(50);
  });
});

describe('cooldown between steps', () => {
  it('a pinch held during the lock only counts once the lock is over', () => {
    const h = new Harness(1);
    // "Step 2 just confirmed at t = 0": locked until 1000 ms.
    h.sm.tryAdvance(2, 0);
    h.run(still(pinchHand()), 1400);
    expect(h.stepTimes).toHaveLength(0);
    h.run(still(pinchHand()), 300);
    expect(h.stepTimes).toHaveLength(1);
    expect(h.stepTimes[0].to).toBe(3);
    // Lock ends at 1000 ms, then the 500 ms hold starts.
    expect(h.stepTimes[0].t).toBeGreaterThanOrEqual(1500 - DT);
  });
});

describe('step 2: open hand + rotating index', () => {
  it('confirms when the index draws a full circle while the other hand stays open', () => {
    const h = new Harness(1);
    const ptr = circlingPointer(1200);
    h.run((t) => [openHand({ x: 0.25 }), ptr(t)], 1600);
    expect(h.sm.getState()).toBe(2);
  });

  it('does not confirm with only the pointing hand', () => {
    const h = new Harness(1);
    const ptr = circlingPointer(1200);
    h.run((t) => [ptr(t)], 3000);
    expect(h.sm.getState()).toBe(1);
  });

  it('does not confirm if the open hand disappears mid-circle', () => {
    const h = new Harness(1);
    const ptr = circlingPointer(1200);
    h.run((t) => (t > 400 && t < 800 ? [ptr(t)] : [openHand({ x: 0.25 }), ptr(t)]), 1300);
    expect(h.sm.getState()).toBe(1);
  });

  it('does not confirm when the index is only raised, not rotated', () => {
    const h = new Harness(1);
    h.run(still(openHand({ x: 0.25 }), pointing({ x: 0.7 })), 3000);
    expect(h.sm.getState()).toBe(1);
  });
});

describe('step 3: pinch', () => {
  it('confirms after 0.5 s', () => {
    expect(new Harness(2).run(still(pinchHand()), 600).sm.getState()).toBe(3);
  });

  it('an index-only hand is not a pinch', () => {
    expect(new Harness(2).run(still(pointing()), 1500).sm.getState()).toBe(2);
  });
});

describe('step 4: rotating index', () => {
  it('confirms on a full circle', () => {
    const ptr = circlingPointer(1200);
    expect(new Harness(3).run((t) => [ptr(t)], 1600).sm.getState()).toBe(4);
  });

  it('does not confirm a still raised index', () => {
    expect(new Harness(3).run(still(pointing()), 3000).sm.getState()).toBe(3);
  });

  it('does not confirm a circle that takes 2 s', () => {
    const ptr = circlingPointer(2000);
    expect(new Harness(3).run((t) => [ptr(t)], 4000).sm.getState()).toBe(3);
  });

  it('an open hand circling does not count (index must be the only raised finger)', () => {
    const open = (t: number) => {
      const a = (2 * Math.PI * t) / 1200;
      return [openHand({ x: 0.6 + 0.06 * Math.cos(a), y: 0.5 + 0.06 * Math.sin(a) })];
    };
    expect(new Harness(3).run(open, 3000).sm.getState()).toBe(3);
  });
});

describe('steps 5 and 6', () => {
  const chest = still(openHand({ x: 0.3, y: 0.65, scale: 0.1 }), openHand({ x: 0.7, y: 0.65, scale: 0.1, mirror: true }));

  it('step 5: two open hands held 0.5 s, not before', () => {
    const h = new Harness(4).run(chest, 450);
    expect(h.sm.getState()).toBe(4);
    h.run(chest, 150);
    expect(h.sm.getState()).toBe(5);
  });

  it.each([
    [0.06, 0.25],
    [0.24, 0.25],
  ])('step 5 at scale %f with small noise', (scale, y) => {
    const frame: Frame = (t) => {
      const seed = Math.round(t) + 1;
      return [
        jitter(openHand({ x: 0.25, y: y + scale * 2, scale }), 0.05, seed, scale),
        jitter(openHand({ x: 0.75, y: y + scale * 2, scale, mirror: true }), 0.05, seed + 7, scale),
      ];
    };
    expect(new Harness(4).run(frame, 600).sm.getState()).toBe(5);
  });

  it.each([
    ['only one hand', still(openHand())],
    ['hands overlapping', still(openHand({ x: 0.5, y: 0.6 }), openHand({ x: 0.52, y: 0.62, mirror: true }))],
    ['one fist', still(openHand({ x: 0.3 }), fist({ x: 0.7, mirror: true }))],
  ])('step 5 fails: %s', (_name, frame) => {
    expect(new Harness(4).run(frame, 2000).sm.getState()).toBe(4);
  });

  it('debug lists hands, openness, distance and failing conditions while waiting for step 5', () => {
    const h = new Harness(4).run(still(openHand({ x: 0.3 }), fist({ x: 0.7, mirror: true })), 100);
    expect(h.last.metrics['Hands']).toBe('2');
    expect(h.last.metrics['Hand 1: open']).toBe('yes');
    expect(h.last.metrics['Hand 2: open']).toBe('no');
    expect(h.last.metrics['Distance between hand centers (hand sizes)']).toBeDefined();
    expect(h.last.metrics['Failing']).toContain('Hand 2 not open');
  });

  it('horns does not count as step 5', () => {
    expect(new Harness(4).run(still(horns()), 2000).sm.getState()).toBe(4);
  });

  it('step 6: horns held 0.5 s, not before', () => {
    const h = new Harness(5).run(still(horns()), 450);
    expect(h.sm.getState()).toBe(5);
    h.run(still(horns()), 150);
    expect(h.sm.getState()).toBe(6);
  });

  it('step 6 also accepts horns while another hand is visible', () => {
    expect(new Harness(5).run(still(openHand({ x: 0.3 }), horns({ x: 0.7 })), 600).sm.getState()).toBe(6);
  });

  it.each([
    ['two open hands (step 5)', chest],
    ['V sign', still(victory())],
    ['index only', still(pointing())],
    ['open hand', still(openHand())],
    ['pinch (step 3)', still(pinchHand())],
  ])('%s does not count as step 6', (_name, frame) => {
    expect(new Harness(5).run(frame, 2000).sm.getState()).toBe(5);
  });

  it('debug lists failing conditions while waiting for step 6', () => {
    const h = new Harness(5).run(still(victory()), 100);
    expect(h.last.metrics['Hand 1: fingers']).toBe('thumb folded, index out, middle out, ring folded, pinky folded');
    expect(h.last.metrics['Failing']).toContain('pinky not extended');
  });
});

describe('step 4 at different hand sizes, with noise', () => {
  it.each([0.06, 0.24])('a full index circle confirms (scale %f)', (scale) => {
    const frame: Frame = (t) => {
      const a = (2 * Math.PI * t) / 1200;
      const r = scale * 0.5;
      const hand = pointing({ x: 0.5 + r * Math.cos(a), y: 0.7 + r * Math.sin(a), scale });
      return [jitter(hand, 0.03, Math.round(t) + 1, scale)];
    };
    expect(new Harness(3).run(frame, 1600).sm.getState()).toBe(4);
  });

  it.each([0.06, 0.24])('a raised but still index with noise does not confirm (scale %f)', (scale) => {
    const frame: Frame = (t) => [jitter(pointing({ y: 0.7, scale }), 0.03, Math.round(t) + 1, scale)];
    expect(new Harness(3).run(frame, 3000).sm.getState()).toBe(3);
  });
});

describe('order: after 3 only 4, after 4 only 5', () => {
  const twoOpen = still(openHand({ x: 0.3 }), openHand({ x: 0.7, mirror: true }));
  const circle: Frame = (t) => {
    const a = (2 * Math.PI * t) / 1200;
    return [pointing({ x: 0.6 + 0.06 * Math.cos(a), y: 0.5 + 0.06 * Math.sin(a) })];
  };

  it('at step 3, step 5 and 6 gestures do nothing', () => {
    const h = new Harness(3);
    h.run(twoOpen, 1500).run(still(horns()), 1500).run(still(pinchHand()), 1500);
    expect(h.sm.getState()).toBe(3);
    h.run(circle, 1600);
    expect(h.sm.getState()).toBe(4);
  });

  it('at step 4, circling and horns do nothing; two open hands give step 5', () => {
    const h = new Harness(4);
    h.run(circle, 3000).run(still(horns()), 1500);
    expect(h.sm.getState()).toBe(4);
    h.run(twoOpen, 600);
    expect(h.sm.getState()).toBe(5);
  });

  it('full run 3 -> 4 -> 5 -> 6 with the 1 s lock between steps', () => {
    const h = new Harness(3);
    h.run(circle, 1600);
    h.run(twoOpen, 1700);
    h.run(still(horns()), 1700);
    expect(h.stepTimes.map((s) => s.to)).toEqual([4, 5, 6]);
    for (let i = 1; i < h.stepTimes.length; i++) {
      expect(h.stepTimes[i].t - h.stepTimes[i - 1].t).toBeGreaterThanOrEqual(1000);
    }
  });
});

describe('extras are locked before step 6', () => {
  it('V sign does nothing at step 5', () => {
    const h = new Harness(5).run(still(victory()), 2000);
    expect(h.themeChanges).toBe(0);
  });
});

describe('step 7: heart', () => {
  const heart = heartPair();

  it('confirms after 0.5 s at step 6', () => {
    expect(new Harness(6).run(still(...heart), 600).sm.getState()).toBe(7);
  });

  it('tolerates tracking loss under 0.5 s', () => {
    const flicker: Frame = (t) => (t >= 200 && t < 450 ? [] : heart);
    const h = new Harness(6).run(flicker, 700);
    expect(h.sm.getState()).toBe(7);
  });

  it('a loss longer than 0.5 s restarts the hold', () => {
    const gap: Frame = (t) => (t >= 200 && t < 800 ? [] : heart);
    const h = new Harness(6).run(gap, 1000);
    expect(h.sm.getState()).toBe(6);
  });

  it('needs at least 0.3 s of real tracking', () => {
    // 100 ms seen, 450 ms lost, 100 ms seen: 650 ms wall clock but only ~200 ms seen.
    const sparse: Frame = (t) => (t < 100 || (t >= 550 && t < 650) ? heart : []);
    const h = new Harness(6).run(sparse, 650);
    expect(h.sm.getState()).toBe(6);
  });

  it('works only once (not available at step 7)', () => {
    const h = new Harness(7).run(still(...heart), 2000);
    expect(h.stepTimes).toHaveLength(0);
  });

  it('one hand left on screen during the loss grace does not start another gesture', () => {
    const h = new Harness(6);
    h.run(still(...heart), 200);
    h.run(still(victory()), 300);
    expect(h.last.pending).toBe('Heart');
    expect(h.themeChanges).toBe(0);
  });
});

describe('V sign', () => {
  it('changes one color per raise even when held for a long time', () => {
    const h = new Harness(6).run(still(victory()), 4000);
    expect(h.themeChanges).toBe(1);
  });

  it('changes again after releasing for at least 0.3 s', () => {
    const h = new Harness(6).run(still(victory()), 600);
    expect(h.themeChanges).toBe(1);
    h.run(none, 1200);
    h.run(still(victory()), 600);
    expect(h.themeChanges).toBe(2);
  });

  it('a release shorter than 0.3 s does not re-arm', () => {
    const h = new Harness(6).run(still(victory()), 1500);
    h.run(none, 200);
    h.run(still(victory()), 1500);
    expect(h.themeChanges).toBe(1);
  });

  it('still works after step 7', () => {
    expect(new Harness(7).run(still(victory()), 600).themeChanges).toBe(1);
  });
});

describe('sprinkle', () => {
  it('starts after 0.3 s and follows the hand horizontally (mirrored)', () => {
    const h = new Harness(6).run(still(sprinkleHand({ x: 0.3 })), 250);
    expect(h.sm.getSprinkleX()).toBeNull();
    h.run(still(sprinkleHand({ x: 0.3 })), 200);
    const x1 = h.sm.getSprinkleX();
    expect(x1).not.toBeNull();
    h.run(still(sprinkleHand({ x: 0.7 })), 100);
    const x2 = h.sm.getSprinkleX();
    expect(x2!).toBeLessThan(x1!);
  });

  it('stops when the pose changes', () => {
    const h = new Harness(6).run(still(sprinkleHand()), 500);
    expect(h.sm.getSprinkleX()).not.toBeNull();
    h.run(still(makeHand({ thumb: 'curl', index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl' })), 300);
    expect(h.sm.getSprinkleX()).toBeNull();
  });
});

describe('spin', () => {
  const shaking =
    (hz: number, amp = 0.05): Frame =>
    (t) => [cuppedUp({ x: 0.5 + amp * Math.sin((2 * Math.PI * hz * t) / 1000), y: 0.6 })];

  it('activates on a wrist shake and stops after the shake ends', () => {
    const h = new Harness(6).run(shaking(2), 1800);
    expect(h.sm.isSpinning()).toBe(true);
    h.run(still(cuppedUp({ y: 0.6 })), 1200);
    expect(h.sm.isSpinning()).toBe(false);
  });

  it('a still cupped hand does not spin', () => {
    expect(new Harness(6).run(still(cuppedUp({ y: 0.6 })), 3000).sm.isSpinning()).toBe(false);
  });
});

describe('priority between extras', () => {
  it('is heart > V > sprinkle > spin', () => {
    expect(EXTRA_PRIORITY).toEqual(['heart', 'victory', 'sprinkle', 'spin']);
  });

  it('V beats sprinkle when both are shown', () => {
    const h = new Harness(6).run(still(victory({ x: 0.7, y: 0.7 }), sprinkleHand({ x: 0.3 })), 700);
    expect(h.themeChanges).toBe(1);
    expect(h.sm.getSprinkleX()).toBeNull();
  });

  it('an active sprinkle stops immediately when V appears', () => {
    const h = new Harness(6).run(still(sprinkleHand({ x: 0.3 })), 500);
    expect(h.sm.getSprinkleX()).not.toBeNull();
    h.run(still(sprinkleHand({ x: 0.3 }), victory({ x: 0.7, y: 0.7 })), DT);
    expect(h.sm.getSprinkleX()).toBeNull();
  });

  it('sprinkle beats spin', () => {
    const h = new Harness(6);
    h.run(
      (t) => [sprinkleHand({ x: 0.3 }), cuppedUp({ x: 0.7 + 0.05 * Math.sin((2 * Math.PI * 2 * t) / 1000), y: 0.6 })],
      2000
    );
    expect(h.sm.getSprinkleX()).not.toBeNull();
    expect(h.sm.isSpinning()).toBe(false);
  });

  it('heart beats V', () => {
    const [a, b] = heartPair();
    // Make one heart hand also look like a V sign.
    const vLike = victory({ x: a[0].x, y: a[0].y, angle: 0.5 });
    vLike[4] = a[4];
    vLike[8] = a[8];
    const h = new Harness(6).run(still(vLike, b), 700);
    expect(h.sm.getState()).toBe(7);
    expect(h.themeChanges).toBe(0);
  });
});
