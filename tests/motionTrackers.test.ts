import { describe, expect, it } from 'vitest';
import { CircleTracker, OscillationTracker } from '../src/motionTrackers';

const PALM = 0.12;

/** Feeds a path sampled at `fps`; returns the time (ms) of the first completion, or null. */
function runCircle(
  path: (t: number) => { x: number; y: number },
  durationMs: number,
  fps = 30,
  tracker = new CircleTracker()
): number | null {
  const step = 1000 / fps;
  for (let t = 0; t <= durationMs; t += step) {
    const p = path(t);
    if (tracker.update(t, p.x, p.y, PALM)) return t;
  }
  return null;
}

const circle = (periodMs: number, radius = 0.06, dir = 1, cx = 0.5, cy = 0.5) => (t: number) => ({
  x: cx + radius * Math.cos((dir * 2 * Math.PI * t) / periodMs),
  y: cy + radius * Math.sin((dir * 2 * Math.PI * t) / periodMs),
});

describe('CircleTracker', () => {
  it('detects a full circle drawn in 1.2 s', () => {
    expect(runCircle(circle(1200), 1500)).not.toBeNull();
  });

  it('detects counter-clockwise circles and at 60 fps', () => {
    expect(runCircle(circle(1200, 0.06, -1), 1500, 60)).not.toBeNull();
  });

  it('detects a circle drawn by a hand far from the camera (small, but large vs palm)', () => {
    const tracker = new CircleTracker();
    let done = false;
    for (let t = 0; t <= 1500 && !done; t += 33) {
      const p = circle(1200, 0.02)(t);
      done = tracker.update(t, p.x, p.y, 0.04);
    }
    expect(done).toBe(true);
  });

  it('rejects a circle that takes 2 s', () => {
    expect(runCircle(circle(2000), 4000)).toBeNull();
  });

  it('rejects half a circle', () => {
    const half = (t: number) => circle(1200)(Math.min(t, 600));
    expect(runCircle(half, 1500)).toBeNull();
  });

  it('rejects a finger that is only raised and held still', () => {
    expect(runCircle(() => ({ x: 0.5, y: 0.5 }), 3000)).toBeNull();
  });

  it('rejects tremor smaller than the minimum radius', () => {
    const tremor = (t: number) => circle(300, 0.004)(t);
    expect(runCircle(tremor, 3000)).toBeNull();
  });

  it('rejects a straight back-and-forth swipe', () => {
    const swipe = (t: number) => ({ x: 0.5 + 0.1 * Math.sin((2 * Math.PI * t) / 600), y: 0.5 });
    expect(runCircle(swipe, 3000)).toBeNull();
  });

  it('still detects a circle after holding still first', () => {
    const path = (t: number) => (t < 800 ? circle(1200)(0) : circle(1200)(t - 800));
    expect(runCircle(path, 2400)).not.toBeNull();
  });

  it('fires once per circle', () => {
    const tracker = new CircleTracker();
    let count = 0;
    for (let t = 0; t <= 1300; t += 33) {
      const p = circle(1200)(t);
      if (tracker.update(t, p.x, p.y, PALM)) count++;
    }
    expect(count).toBe(1);
  });
});

function runShake(
  x: (t: number) => number,
  durationMs: number,
  tracker = new OscillationTracker(),
  fps = 30
): { activeAt: number | null; tracker: OscillationTracker } {
  const threshold = 0.3 * PALM;
  let activeAt: number | null = null;
  for (let t = 0; t <= durationMs; t += 1000 / fps) {
    if (tracker.update(t, x(t), threshold) && activeAt === null) activeAt = t;
  }
  return { activeAt, tracker };
}

describe('OscillationTracker', () => {
  const shake = (hz: number, amp = 0.04) => (t: number) => 0.5 + amp * Math.sin((2 * Math.PI * hz * t) / 1000);

  it('activates after 3 reversals within 2 s', () => {
    const { activeAt } = runShake(shake(2), 2000);
    expect(activeAt).not.toBeNull();
    expect(activeAt!).toBeLessThan(1500);
  });

  it('does not activate on 2 reversals only', () => {
    // 1 full period = 2 reversals at most, then hold still.
    const twice = (t: number) => shake(1.5)(Math.min(t, 700));
    expect(runShake(twice, 3000).activeAt).toBeNull();
  });

  it('does not activate when the amplitude is below 0.3 palm', () => {
    expect(runShake(shake(2, 0.012), 3000).activeAt).toBeNull();
  });

  it('does not activate when shaking too slowly', () => {
    expect(runShake(shake(0.35), 6000).activeAt).toBeNull();
  });

  it('releases after the shaking stops', () => {
    const stopAt = 1500;
    const x = (t: number) => shake(2)(Math.min(t, stopAt));
    const tracker = new OscillationTracker();
    const threshold = 0.3 * PALM;
    let activeDuring = false;
    let activeLate = true;
    for (let t = 0; t <= 3500; t += 33) {
      const a = tracker.update(t, x(t), threshold);
      if (t > 1000 && t < stopAt) activeDuring = activeDuring || a;
      if (t > stopAt + 1000) activeLate = a;
    }
    expect(activeDuring).toBe(true);
    expect(activeLate).toBe(false);
  });
});
