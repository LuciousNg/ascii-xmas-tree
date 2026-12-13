import { describe, expect, it } from 'vitest';
import {
  analyzeHand,
  describeHands,
  findOpenPlusPointing,
  isHeart,
  isIndexPointing,
  isOpenHand,
  isPinch,
  isSpinPose,
  isSprinklePose,
  isTwoOpenAtChest,
  isTwoOpenHigh,
  isVictory,
  Landmark,
} from '../src/gestureRecognizer';
import {
  cuppedUp,
  fist,
  heartPair,
  HandSpec,
  makeHand,
  openHand,
  pinchHand,
  pointing,
  sprinkleHand,
  victory,
} from './handFixtures';

type Pose = 'open' | 'pointing' | 'pinch' | 'victory' | 'sprinkle' | 'spin';

function poses(lm: Landmark[]): Set<Pose> {
  const f = analyzeHand(lm);
  const out = new Set<Pose>();
  if (isOpenHand(f)) out.add('open');
  if (isIndexPointing(f)) out.add('pointing');
  if (isPinch(f)) out.add('pinch');
  if (isVictory(lm, f)) out.add('victory');
  if (isSprinklePose(f)) out.add('sprinkle');
  if (isSpinPose(f)) out.add('spin');
  return out;
}

// Same gesture near and far from the camera, and off-center.
const VARIANTS: HandSpec[] = [
  { scale: 0.06 },
  { scale: 0.12 },
  { scale: 0.22 },
  { x: 0.25, scale: 0.1 },
  { x: 0.75, scale: 0.1, mirror: true },
];

describe('single-hand poses', () => {
  it.each(VARIANTS)('open hand %o', (v) => {
    const p = poses(openHand(v));
    expect(p.has('open')).toBe(true);
    expect(p.has('pinch')).toBe(false);
    expect(p.has('pointing')).toBe(false);
    expect(p.has('victory')).toBe(false);
  });

  it.each(VARIANTS)('index pointing %o', (v) => {
    const p = poses(pointing(v));
    expect(p.has('pointing')).toBe(true);
    expect(p.has('open')).toBe(false);
    expect(p.has('pinch')).toBe(false);
  });

  it.each(VARIANTS)('thumb-index pinch, other fingers curled %o', (v) => {
    const p = poses(pinchHand(v));
    expect(p.has('pinch')).toBe(true);
    expect(p.has('open')).toBe(false);
    expect(p.has('pointing')).toBe(false);
  });

  it('thumb-index pinch with other fingers open (OK sign) is still a pinch, not open', () => {
    const p = poses(makeHand({ pinch: true }));
    expect(p.has('pinch')).toBe(true);
    expect(p.has('open')).toBe(false);
  });

  it.each(VARIANTS)('V sign %o', (v) => {
    const p = poses(victory(v));
    expect(p.has('victory')).toBe(true);
    expect(p.has('open')).toBe(false);
    expect(p.has('pointing')).toBe(false);
  });

  it.each(VARIANTS)('fist matches nothing %o', (v) => {
    expect(poses(fist(v)).size).toBe(0);
  });

  it.each([0.06, 0.12, 0.2])('sprinkle: raised hand, fingers down (scale %f)', (scale) => {
    const p = poses(sprinkleHand({ scale }));
    expect(p.has('sprinkle')).toBe(true);
    expect(p.has('spin')).toBe(false);
  });

  it('sprinkle needs the wrist in the upper half', () => {
    expect(poses(sprinkleHand({ y: 0.6 })).has('sprinkle')).toBe(false);
  });

  it('sprinkle needs fingers pointing down', () => {
    expect(poses(openHand({ y: 0.3 })).has('sprinkle')).toBe(false);
    expect(poses(openHand({ y: 0.3, angle: Math.PI / 2 })).has('sprinkle')).toBe(false);
  });

  it.each(VARIANTS)('spin pose: cupped fingers pointing up %o', (v) => {
    const p = poses(cuppedUp(v));
    expect(p.has('spin')).toBe(true);
    expect(p.has('sprinkle')).toBe(false);
    expect(p.has('open')).toBe(false);
  });

  it('spin pose rejects a fist and a hand pointing down', () => {
    expect(poses(fist()).has('spin')).toBe(false);
    expect(poses(cuppedUp({ angle: Math.PI, y: 0.3 })).has('spin')).toBe(false);
  });

  it('a tilted open hand (45 degrees) is still open', () => {
    expect(poses(openHand({ angle: Math.PI / 4 })).has('open')).toBe(true);
  });
});

describe('two-hand poses', () => {
  it.each([0.07, 0.12, 0.18])('heart (scale %f)', (scale) => {
    const [a, b] = heartPair(0.5, 0.5, scale);
    expect(isHeart(a, b)).toBe(true);
    expect(isHeart(b, a)).toBe(true);
  });

  it('heart is rejected when hands are apart', () => {
    expect(isHeart(openHand({ x: 0.3 }), openHand({ x: 0.7, mirror: true }))).toBe(false);
  });

  it('heart is rejected upside down (thumbs above index tips)', () => {
    const [a, b] = heartPair();
    [a[4], a[8]] = [a[8], a[4]];
    [b[4], b[8]] = [b[8], b[4]];
    expect(isHeart(a, b)).toBe(false);
  });

  it('two open hands at chest height', () => {
    const a = openHand({ x: 0.3, y: 0.65, scale: 0.1 });
    const b = openHand({ x: 0.7, y: 0.65, scale: 0.1, mirror: true });
    expect(isTwoOpenAtChest(a, b)).toBe(true);
    expect(isTwoOpenHigh(a, b)).toBe(false);
  });

  it('two open hands raised high and apart', () => {
    const a = openHand({ x: 0.15, y: 0.28, scale: 0.08 });
    const b = openHand({ x: 0.85, y: 0.28, scale: 0.08, mirror: true });
    expect(isTwoOpenHigh(a, b)).toBe(true);
    expect(isTwoOpenAtChest(a, b)).toBe(false);
  });

  it('raised hands too close together are not step 6', () => {
    const a = openHand({ x: 0.45, y: 0.28, scale: 0.08 });
    const b = openHand({ x: 0.55, y: 0.28, scale: 0.08, mirror: true });
    expect(isTwoOpenHigh(a, b)).toBe(false);
  });

  it('chest band rejects hands too low', () => {
    const a = openHand({ x: 0.3, y: 0.92 });
    const b = openHand({ x: 0.7, y: 0.92, mirror: true });
    expect(isTwoOpenAtChest(a, b)).toBe(false);
  });

  it('one open + one pointing, in either order', () => {
    const o = openHand({ x: 0.3 });
    const p = pointing({ x: 0.7 });
    expect(findOpenPlusPointing([o, p])).toBe(1);
    expect(findOpenPlusPointing([p, o])).toBe(0);
    expect(findOpenPlusPointing([o, o])).toBe(-1);
    expect(findOpenPlusPointing([o])).toBe(-1);
  });
});

describe('describeHands', () => {
  it('produces plain-text labels', () => {
    expect(describeHands([])).toBe('Không thấy tay');
    expect(describeHands([victory()])).toContain('chữ V');
    expect(describeHands(heartPair())).toContain('trái tim');
  });
});
