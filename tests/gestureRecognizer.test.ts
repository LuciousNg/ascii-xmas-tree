import { describe, expect, it } from 'vitest';
import {
  analyzeHand,
  describeHands,
  findOpenPlusPointing,
  isHeart,
  isHorns,
  isIndexPointing,
  isOpenHand,
  isPinch,
  isSpinPose,
  isSprinklePose,
  handOverlap,
  isTwoOpenHands,
  isVictory,
  Landmark,
  sprinkleFailures,
} from '../src/gestureRecognizer';
import {
  cuppedUp,
  fist,
  heartPair,
  HandSpec,
  horns,
  jitter,
  makeHand,
  openHand,
  pinchHand,
  pointing,
  sprinkleHand,
  victory,
} from './handFixtures';

type Pose = 'open' | 'pointing' | 'pinch' | 'horns' | 'victory' | 'sprinkle' | 'spin';

function poses(lm: Landmark[]): Set<Pose> {
  const f = analyzeHand(lm);
  const out = new Set<Pose>();
  if (isOpenHand(f)) out.add('open');
  if (isIndexPointing(f)) out.add('pointing');
  if (isPinch(f)) out.add('pinch');
  if (isHorns(f)) out.add('horns');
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

describe('step 6: horns', () => {
  // Base palm size 0.12; 0.5x and 2x, plus off-center and mirrored.
  const HORN_VARIANTS: HandSpec[] = [
    { scale: 0.06 },
    { scale: 0.12 },
    { scale: 0.24, y: 0.75 },
    { x: 0.25, scale: 0.1 },
    { x: 0.75, scale: 0.1, mirror: true },
    { angle: Math.PI / 6 },
  ];

  it.each(HORN_VARIANTS)('horns %o, thumb folded or out (thumb is ignored)', (v) => {
    expect(poses(horns(v))).toEqual(new Set(['horns']));
    expect(poses(horns({ ...v, thumb: 'ext' })).has('horns')).toBe(true);
  });

  it.each([0.06, 0.24])('horns with small noise (scale %f)', (scale) => {
    for (let seed = 1; seed <= 20; seed++) {
      const lm = jitter(horns({ scale, y: 0.75 }), 0.05, seed, scale);
      expect(isHorns(analyzeHand(lm))).toBe(true);
    }
  });

  it.each(VARIANTS)('not horns: V sign, index only, open hand, fist, pinch %o', (v) => {
    for (const lm of [victory(v), pointing(v), openHand(v), fist(v), pinchHand(v)]) {
      expect(poses(lm).has('horns')).toBe(false);
    }
  });

  it.each([0.06, 0.24])('negatives stay negative with noise (scale %f)', (scale) => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const make of [victory, pointing, openHand, fist]) {
        const lm = jitter(make({ scale, y: 0.75 }), 0.05, seed, scale);
        expect(isHorns(analyzeHand(lm))).toBe(false);
      }
    }
  });

  it('half-folded middle finger is not horns', () => {
    expect(poses(horns({ middle: 'bent' })).has('horns')).toBe(false);
  });

  it('horns is not mistaken for an extra gesture', () => {
    for (const v of VARIANTS) {
      const p = poses(horns(v));
      expect(p.has('victory') || p.has('sprinkle') || p.has('spin') || p.has('pointing')).toBe(false);
    }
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

  it('one open + one pointing is handled below; horns pair is not step 5', () => {
    expect(isTwoOpenHands(horns({ x: 0.3, y: 0.65 }), horns({ x: 0.7, y: 0.65, mirror: true }))).toBe(false);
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

describe('step 5: two open hands, not overlapping, any height', () => {
  const pair = (scale: number, y: number, dx = 0.25) => [
    openHand({ x: 0.5 - dx, y, scale }),
    openHand({ x: 0.5 + dx, y, scale, mirror: true }),
  ];

  it.each([
    [0.06, 0.75],
    [0.12, 0.75],
    [0.24, 0.75],
  ])('passes at scale %f', (scale, y) => {
    const [a, b] = pair(scale, y);
    expect(isTwoOpenHands(a, b)).toBe(true);
  });

  it.each([0.06, 0.24])('passes with small noise (scale %f)', (scale) => {
    for (let seed = 1; seed <= 20; seed++) {
      const [a, b] = pair(scale, 0.75);
      expect(isTwoOpenHands(jitter(a, 0.05, seed, scale), jitter(b, 0.05, seed + 100, scale))).toBe(true);
    }
  });

  it.each([0.35, 0.6, 0.95])('has no height requirement (wrists at y = %f)', (y) => {
    const [a, b] = pair(0.1, y);
    expect(isTwoOpenHands(a, b)).toBe(true);
  });

  it('hands close side by side still pass', () => {
    const [a, b] = pair(0.1, 0.7, 0.08);
    expect(handOverlap(a, b)).toBeLessThan(0.3);
    expect(isTwoOpenHands(a, b)).toBe(true);
  });

  it.each([0, 0.02, 0.04])('overlapping hands fail (offset %f)', (dx) => {
    const [a, b] = pair(0.12, 0.7, dx);
    expect(handOverlap(a, b)).toBeGreaterThan(0.3);
    expect(isTwoOpenHands(a, b)).toBe(false);
  });

  it.each([0.06, 0.24])('one fist fails (scale %f)', (scale) => {
    const a = openHand({ x: 0.25, y: 0.75, scale });
    const b = fist({ x: 0.75, y: 0.75, scale, mirror: true });
    expect(isTwoOpenHands(a, b)).toBe(false);
    expect(isTwoOpenHands(b, a)).toBe(false);
  });
});

describe('describeHands', () => {
  it('produces plain-text labels', () => {
    expect(describeHands([])).toBe('Không thấy tay');
    expect(describeHands([victory()])).toContain('chữ V');
    expect(describeHands([horns()])).toContain('hình sừng');
    expect(describeHands(heartPair())).toContain('trái tim');
  });
});

describe('sprinkle pose', () => {
  /** A raised hand lying palm down, fingers aimed at the camera: depth carries the fingers. */
  const palmDown = (shape: Partial<HandSpec> = {}, y = 0.3): Landmark[] =>
    makeHand({ y, ...shape }).map((p, _i, all) => {
      const w = all[0];
      return { x: p.x, y: w.y + 0.15 * (p.y - w.y), z: p.y - w.y };
    });

  it('accepts fingers pointing down', () => {
    expect(isSprinklePose(analyzeHand(sprinkleHand()))).toBe(true);
  });

  it('accepts a flat palm facing down with the fingers toward the camera', () => {
    const f = analyzeHand(palmDown());
    expect(f.palmFlat).toBeGreaterThan(0.6);
    expect(isSprinklePose(f)).toBe(true);
  });

  it('accepts slightly cupped fingers', () => {
    expect(isSprinklePose(analyzeHand(sprinkleHand({ index: 'bent', ring: 'bent' })))).toBe(true);
  });

  it('rejects a low hand, a fist and an open hand facing the camera', () => {
    expect(isSprinklePose(analyzeHand(sprinkleHand({ y: 0.75 })))).toBe(false);
    expect(isSprinklePose(analyzeHand(fist({ y: 0.3, angle: Math.PI })))).toBe(false);
    expect(isSprinklePose(analyzeHand(openHand({ y: 0.3 })))).toBe(false);
    expect(sprinkleFailures(analyzeHand(openHand({ y: 0.3 }))).length).toBeGreaterThan(0);
  });
});
