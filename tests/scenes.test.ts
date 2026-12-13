import { describe, expect, it } from 'vitest';
import { buildGround, buildSprout, SPROUT_HEIGHT } from '../src/scenes/groundLayer';
import { createStarField, SKY_STAR_COUNT } from '../src/scenes/idleLayer';
import {
  dropFall,
  foliageReveal,
  grassGrowth,
  groundReveal,
  ornamentReveal,
  RIPPLE_COUNT,
  rippleAlpha,
  rippleRadius,
  sproutGrowth,
  sweepGlow,
  sweepHeight,
} from '../src/scenes/timeline';
import {
  buildOrnaments,
  buildTree,
  ORNAMENT_COUNT,
  TIER_RADIUS_JITTER,
  TREE_BASE_Y,
  TREE_HEIGHT,
  TREE_PARTICLES_FLOOR,
  TREE_PARTICLES_MAX,
  TREE_TOP_Y,
} from '../src/scenes/treeLayer';
import { StateMachine } from '../src/stateMachine';
import { COLOR_THEMES } from '../src/types';

describe('tree generator', () => {
  const tree = buildTree(1225);
  const p = tree.particles;

  it('gives the same tree for the same seed', () => {
    const again = buildTree(1225);
    expect(again.particles.count).toBe(p.count);
    expect(Array.from(again.particles.x.slice(0, 200))).toEqual(Array.from(p.x.slice(0, 200)));
    expect(Array.from(again.particles.glyph.slice(0, 200))).toEqual(Array.from(p.glyph.slice(0, 200)));
    expect(again.shape.tiers.map((t) => t.radius)).toEqual(tree.shape.tiers.map((t) => t.radius));
  });

  it('gives a different tree for another seed', () => {
    expect(Array.from(buildTree(7).particles.x.slice(0, 50))).not.toEqual(Array.from(p.x.slice(0, 50)));
  });

  it('has 6 or 7 tiers for many seeds, radii shrinking upward within the jitter', () => {
    for (const seed of [1, 2, 3, 42, 1225, 9999]) {
      const { tiers } = buildTree(seed, 600).shape;
      expect(tiers.length).toBeGreaterThanOrEqual(6);
      expect(tiers.length).toBeLessThanOrEqual(7);
      for (let i = 1; i < tiers.length; i++) {
        expect(tiers[i].yBottom).toBeGreaterThan(tiers[i - 1].yBottom);
        // A tier may be at most 2 x jitter wider than a perfect taper would allow.
        expect(tiers[i].radius).toBeLessThan(tiers[i - 1].radius * (1 + 2 * TIER_RADIUS_JITTER));
      }
    }
  });

  it('has 4,000-6,000 particles, within the tree height', () => {
    expect(p.count).toBe(TREE_PARTICLES_MAX);
    expect(p.count).toBeGreaterThanOrEqual(4000);
    expect(p.count).toBeLessThanOrEqual(6000);
    expect(TREE_PARTICLES_FLOOR).toBeLessThan(p.count);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < p.count; i++) {
      minY = Math.min(minY, p.y[i]);
      maxY = Math.max(maxY, p.y[i]);
      expect(p.h[i]).toBeGreaterThanOrEqual(-0.02);
      expect(p.h[i]).toBeLessThanOrEqual(1.02);
    }
    expect(minY).toBeGreaterThanOrEqual(TREE_BASE_Y - 1);
    expect(maxY).toBeLessThanOrEqual(TREE_TOP_Y + 3);
    expect(maxY - TREE_BASE_Y).toBeGreaterThan(0.9 * TREE_HEIGHT);
  });

  it('shows a short trunk under the lowest tier', () => {
    const { shape } = tree;
    const showing = (shape.foliageBottomY - TREE_BASE_Y) / TREE_HEIGHT;
    expect(showing).toBeGreaterThan(0.04);
    expect(showing).toBeLessThan(0.12);
    let trunk = 0;
    for (let i = 0; i < p.count; i++) trunk += p.trunk[i];
    expect(trunk).toBeGreaterThan(50);
  });

  it('puts about 5% of the foliage at branch tips as snow, and is denser near the trunk', () => {
    let foliage = 0;
    let snow = 0;
    let inner = 0;
    let outer = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.trunk[i]) continue;
      foliage++;
      snow += p.snow[i];
      if (p.snow[i]) expect(p.shade[i]).toBeGreaterThan(0.5);
      if (p.shade[i] < 0.3) inner++;
      else if (p.shade[i] > 0.7) outer++;
    }
    expect(snow / foliage).toBeGreaterThan(0.03);
    expect(snow / foliage).toBeLessThan(0.07);
    expect(inner).toBeGreaterThan(outer);
  });

  it('describes its surface for things that sit on it', () => {
    const { shape } = tree;
    expect(shape.radiusAt(TREE_TOP_Y + 5, 0)).toBe(0);
    expect(shape.radiusAt(TREE_BASE_Y + 1, 0)).toBe(0);
    const low = shape.radiusAt(shape.foliageBottomY + 0.1 * TREE_HEIGHT, 1);
    const high = shape.radiusAt(TREE_TOP_Y - 0.15 * TREE_HEIGHT, 1);
    expect(low).toBeGreaterThan(high);
    expect(high).toBeGreaterThan(0);
    const y = TREE_BASE_Y + 0.4 * TREE_HEIGHT;
    const pt = shape.surfacePoint(y, 0.7);
    expect(pt.y).toBe(y);
    expect(Math.hypot(pt.x, pt.z)).toBeGreaterThan(0.3 * shape.radiusAt(y, 0.7));
    expect(shape.tip().y).toBe(TREE_TOP_Y);
  });

  it('places the baubles on the surface, each with its own turn', () => {
    const balls = buildOrnaments(tree.shape);
    expect(balls).toHaveLength(ORNAMENT_COUNT);
    expect(ORNAMENT_COUNT).toBeGreaterThanOrEqual(15);
    expect(ORNAMENT_COUNT).toBeLessThanOrEqual(20);
    expect(new Set(balls.map((b) => b.order)).size).toBe(ORNAMENT_COUNT);
    for (const b of balls) {
      expect(b.y).toBeGreaterThan(tree.shape.foliageBottomY);
      expect(b.y).toBeLessThan(TREE_TOP_Y);
    }
  });
});

describe('sky and ground', () => {
  it('builds the same star field for a seed and adds the extra stars at their places', () => {
    const extra = [
      { x: 0.3, y: 0.2 },
      { x: 0.31, y: 0.21 },
    ];
    const a = createStarField(5, extra);
    const b = createStarField(5, extra);
    expect(a).toEqual(b);
    expect(a).toHaveLength(SKY_STAR_COUNT + 2);
    expect(a[SKY_STAR_COUNT]).toMatchObject(extra[0]);
  });

  it('gives extra stars the same look as the others', () => {
    const extra = Array.from({ length: 200 }, (_, i) => ({ x: (i % 20) / 20, y: 0.1 + Math.floor(i / 20) / 40 }));
    const stars = createStarField(9, extra, 200);
    const regular = stars.slice(0, 200);
    const added = stars.slice(200);
    const range = (list: typeof stars, key: 'size' | 'brightness' | 'twinkleSpeed') => [
      Math.min(...list.map((s) => s[key])),
      Math.max(...list.map((s) => s[key])),
    ];
    for (const key of ['size', 'brightness', 'twinkleSpeed'] as const) {
      const [lo, hi] = range(regular, key);
      const [alo, ahi] = range(added, key);
      expect(alo).toBeGreaterThanOrEqual(lo * 0.9);
      expect(ahi).toBeLessThanOrEqual(hi * 1.1);
    }
  });

  it('ground and sprout are seeded and sized', () => {
    expect(Array.from(buildGround(3).x.slice(0, 20))).toEqual(Array.from(buildGround(3).x.slice(0, 20)));
    const sprout = buildSprout();
    const top = Math.max(...sprout.map((s) => s.y)) - TREE_BASE_Y;
    expect(top).toBeGreaterThan(0.85 * SPROUT_HEIGHT);
    expect(top).toBeLessThanOrEqual(SPROUT_HEIGHT);
    // About 5% of the screen when the tree (TREE_HEIGHT) takes 70%.
    expect(((SPROUT_HEIGHT / TREE_HEIGHT) * 0.7)).toBeCloseTo(0.05, 3);
  });
});

describe('timelines', () => {
  it('step 1 starts empty and ends with ground, grass and sprout complete', () => {
    expect(dropFall(0)).toBe(0);
    expect(dropFall(1)).toBe(1);
    expect(groundReveal(0, 0)).toBe(0);
    expect(groundReveal(1, 1)).toBe(1);
    expect(grassGrowth(0, 0)).toBe(0);
    expect(grassGrowth(1, 1)).toBe(1);
    expect(sproutGrowth(0)).toBe(0);
    expect(sproutGrowth(1)).toBeCloseTo(1, 6);
    for (let ring = 0; ring < RIPPLE_COUNT; ring++) {
      expect(rippleAlpha(0, ring)).toBe(0);
      expect(rippleRadius(0, ring)).toBe(0);
      expect(rippleAlpha(1, ring)).toBe(0);
    }
    expect(rippleAlpha(0.45, 0)).toBeGreaterThan(0.3);
  });

  it('ripples start one after another and the ground follows them', () => {
    expect(rippleRadius(0.55, 0)).toBeGreaterThan(rippleRadius(0.55, 1));
    expect(rippleRadius(0.55, 1)).toBeGreaterThan(rippleRadius(0.55, 2));
    expect(groundReveal(0.35, 0.05)).toBeGreaterThan(groundReveal(0.35, 0.6));
  });

  it('step 2 sweeps from the foot to the tip, then the baubles pop in order', () => {
    expect(sweepHeight(0)).toBe(0);
    expect(sweepHeight(1)).toBeGreaterThan(1);
    expect(foliageReveal(0, 0)).toBe(0);
    expect(foliageReveal(0, 0.5)).toBe(0);
    expect(foliageReveal(1, 1)).toBe(1);
    expect(foliageReveal(0.35, 0.1)).toBeGreaterThan(foliageReveal(0.35, 0.8));
    expect(sweepGlow(0)).toBe(0);
    expect(sweepGlow(1)).toBe(0);
    expect(sweepGlow(0.35)).toBeGreaterThan(0.9);
    const n = ORNAMENT_COUNT;
    for (let k = 0; k < n; k++) {
      expect(ornamentReveal(0, k, n)).toBe(0);
      // No bauble before the foliage is complete.
      expect(ornamentReveal(0.7, k, n)).toBe(0);
      expect(ornamentReveal(1, k, n)).toBeCloseTo(1, 6);
    }
    expect(ornamentReveal(0.8, 0, n)).toBeGreaterThan(ornamentReveal(0.8, n - 1, n));
  });

  it('state machine runs the timelines forward and fades them out after a reset', () => {
    const sm = new StateMachine();
    sm.tryAdvance(1, 0);
    for (let i = 0; i < 200; i++) sm.update(1 / 60);
    expect(sm.getProgress().sprout).toBe(1);
    expect(sm.getProgress().growth).toBe(0);
    sm.tryAdvance(2, 1e6);
    for (let i = 0; i < 120; i++) sm.update(1 / 60);
    const mid = sm.getProgress().growth;
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(0.6);
    for (let i = 0; i < 180; i++) sm.update(1 / 60);
    expect(sm.getProgress().growth).toBe(1);
    sm.reset();
    sm.update(1 / 60);
    // Still fading: the timeline is kept so nothing replays backward.
    expect(sm.getProgress().growth).toBe(1);
    for (let i = 0; i < 600; i++) sm.update(1 / 60);
    expect(sm.getProgress().tree).toBeLessThan(0.01);
    expect(sm.getProgress().growth).toBe(0);
    expect(sm.getProgress().sprout).toBe(0);
  });

  it('a debug jump to step 3 shows the finished tree', () => {
    const sm = new StateMachine();
    sm.debugSetState(3);
    expect(sm.getProgress().growth).toBe(1);
    expect(sm.getProgress().sprout).toBe(1);
  });
});

describe('themes', () => {
  it('every theme has an inner dark and outer light foliage color', () => {
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
    };
    expect(COLOR_THEMES[0]).toMatchObject({ inner: '#0B3D2E', outer: '#7CE0A3' });
    for (const t of COLOR_THEMES) {
      expect(t.inner).toMatch(/^#[0-9A-F]{6}$/);
      expect(t.outer).toMatch(/^#[0-9A-F]{6}$/);
      expect(lum(t.outer)).toBeGreaterThan(lum(t.inner) * 3);
    }
  });
});
