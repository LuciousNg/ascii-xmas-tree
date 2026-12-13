import { describe, expect, it } from 'vitest';
import { Camera, CellGrid, gridRows, KIND_OTHER, KIND_TREE } from '../src/scenes/cellGrid';
import { GROUND_RADIUS, groundSample, SPROUT_ART, SPROUT_HEIGHT } from '../src/scenes/groundLayer';
import { createStarField, moonShade, SKY_STAR_COUNT, starGlyph } from '../src/scenes/idleLayer';
import { LIGHT_PALETTE, LIGHT_TURNS, lightStringPoint } from '../src/scenes/lightsLayer';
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
  trunkHeight,
  trunkReveal,
  TRUNK_LEAD,
  TRUNK_SHOWING,
} from '../src/scenes/timeline';
import {
  buildOrnaments,
  buildTree,
  ORNAMENT_COUNT,
  rasterTree,
  TIER_RADIUS_JITTER,
  TREE_BASE_Y,
  TREE_CELLS_FLOOR,
  TREE_HEIGHT,
  TREE_MAX_RADIUS,
  TREE_RAMP,
  TREE_SHADE_LEVELS,
  TREE_TOP_Y,
  TreePalette,
} from '../src/scenes/treeLayer';
import { StateMachine } from '../src/stateMachine';
import { COLOR_THEMES } from '../src/types';
import { AURORA_CLEAR, AURORA_CLEAR_FLOOR, auroraMask } from '../src/scenes/auroraLayer';
import {
  METEOR_FIRST,
  METEOR_FLOOR,
  METEOR_GAP_MAX,
  METEOR_GAP_MIN,
  meteorAt,
  meteorSchedule,
  CONSTELLATION_HEIGHT,
  CONSTELLATIONS,
  constellationLayout,
  constellationSlots,
  ORION,
  pickConstellations,
} from '../src/scenes/constellationLayer';
import { buildGifts, GIFT_MAX, GIFT_MIN, GIFT_PALETTE, giftRadius, giftsOverlap } from '../src/scenes/giftsLayer';
import {
  AURORA_SECONDS,
  auroraReveal,
  GIFT_DROP,
  GIFT_STAGGER,
  giftAge,
  giftAlpha,
  giftLift,
  giftsDuration,
  constellationGlow,
  constellationLine,
  CONSTELLATION_SECONDS,
  rotationSpeed,
  ROT_SPEED_BASE,
  ROT_SPEED_FAST,
  spinLevel,
  themeSpreadWeight,
} from '../src/scenes/timeline';

/** Ids are just numbers to the rasterizer; these keep glyphs and colors apart in the grid. */
const PALETTE: TreePalette = {
  ramp: TREE_RAMP.map((_, i) => i),
  shades: Array.from({ length: TREE_SHADE_LEVELS }, (_, i) => 100 + i),
  trunk: [200, 201, 202, 203],
  trunkChar: 50,
  snowChars: [51, 52, 53, 54],
  snowShades: [300, 302, 303, 304],
  formChars: [60, 61, 62, 63],
  formColor: 301,
};

function view(width: number, height: number): { cam: Camera; grid: CellGrid } {
  const cam = new Camera();
  cam.fit(width, height, TREE_HEIGHT, 2 * TREE_MAX_RADIUS, TREE_BASE_Y);
  const grid = new CellGrid();
  grid.resize(width, height);
  return { cam, grid };
}

describe('tree generator', () => {
  const shape = buildTree(1225);

  it('gives the same tree for the same seed and another for another seed', () => {
    expect(buildTree(1225).tiers).toEqual(shape.tiers);
    expect(buildTree(7).tiers.map((t) => t.radius)).not.toEqual(shape.tiers.map((t) => t.radius));
  });

  it('has 6 or 7 tiers for many seeds, radii shrinking upward within the jitter', () => {
    for (const seed of [1, 2, 3, 42, 1225, 9999]) {
      const { tiers } = buildTree(seed);
      expect(tiers.length).toBeGreaterThanOrEqual(6);
      expect(tiers.length).toBeLessThanOrEqual(7);
      for (let i = 1; i < tiers.length; i++) {
        expect(tiers[i].yBottom).toBeGreaterThan(tiers[i - 1].yBottom);
        // A tier may be at most 2 x jitter wider than a perfect taper would allow.
        expect(tiers[i].radius).toBeLessThan(tiers[i - 1].radius * (1 + 2 * TIER_RADIUS_JITTER));
      }
    }
  });

  it('shows a trunk under the lowest tier', () => {
    const showing = (shape.foliageBottomY - TREE_BASE_Y) / TREE_HEIGHT;
    expect(showing).toBeGreaterThan(0.12);
    expect(showing).toBeLessThan(0.24);
  });

  it('describes its surface for things that sit on it', () => {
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
    const balls = buildOrnaments(shape);
    expect(balls).toHaveLength(ORNAMENT_COUNT);
    expect(ORNAMENT_COUNT).toBeGreaterThanOrEqual(15);
    expect(ORNAMENT_COUNT).toBeLessThanOrEqual(20);
    expect(new Set(balls.map((b) => b.order)).size).toBe(ORNAMENT_COUNT);
    for (const b of balls) {
      expect(b.y).toBeGreaterThan(shape.foliageBottomY);
      expect(b.y).toBeLessThan(TREE_TOP_Y);
    }
  });
});

describe('character grid', () => {
  it('keeps the nearest glyph in each cell', () => {
    const grid = new CellGrid();
    grid.resize(120, 110);
    expect(grid.plot(3, 4, 500, 1, 1, 1, 0, KIND_OTHER)).toBe(true);
    expect(grid.plot(3, 4, 600, 2, 2, 1, 0, KIND_OTHER)).toBe(false);
    expect(grid.plot(3, 4, 400, 3, 3, 1, 0, KIND_OTHER)).toBe(true);
    expect(grid.char[4 * grid.cols + 3]).toBe(3);
    expect(grid.n).toBe(1);
    expect(grid.plot(-1, 0, 1, 1, 1, 1, 0, KIND_OTHER)).toBe(false);
    grid.clear();
    expect(grid.n).toBe(0);
    expect(grid.plot(3, 4, 600, 2, 2, 1, 0, KIND_OTHER)).toBe(true);
  });

  it('keeps rows readable: about 5.2 px a row, 110 to 165 rows', () => {
    expect(gridRows(560)).toBe(110);
    expect(gridRows(720)).toBe(138);
    expect(gridRows(1080)).toBe(165);
    expect(gridRows(2160)).toBe(165);
  });

  it('draws the tree with 5,500-10,000 cells at full quality, the floor below that', () => {
    for (const [w, h] of [
      [1280, 720],
      [1920, 1080],
    ]) {
      const { cam, grid } = view(w, h);
      rasterTree(buildTree(), cam, grid, PALETTE, { growth: 1, presence: 1 });
      const cells = grid.count(KIND_TREE);
      expect(cells).toBeGreaterThanOrEqual(5500);
      expect(cells).toBeLessThanOrEqual(10000);
      expect(TREE_CELLS_FLOOR).toBeLessThan(cells);
    }
  });

  it('hides whatever stands behind the tree, not what stands in front', () => {
    const { cam, grid } = view(1280, 720);
    rasterTree(buildTree(), cam, grid, PALETTE, { growth: 1, presence: 1 });
    const y = TREE_BASE_Y + 0.45 * TREE_HEIGHT;
    cam.project(0, y, -40, false);
    expect(grid.plotAt(cam.sx, cam.sy, cam.depth, 9, 9, 1, 0, KIND_OTHER)).toBe(false);
    cam.project(0, y, TREE_MAX_RADIUS, false);
    expect(grid.plotAt(cam.sx, cam.sy, cam.depth, 9, 9, 1, 0, KIND_OTHER)).toBe(true);
  });

  it('lights the left side and shades the right side', () => {
    const { cam, grid } = view(1280, 720);
    rasterTree(buildTree(), cam, grid, PALETTE, { growth: 1, presence: 1 });
    cam.project(0, 0, 0, false);
    const center = cam.sx / grid.cw;
    const reach = (TREE_MAX_RADIUS * cam.unitPx) / grid.cw;
    const sides = [0, 0, 0, 0];
    for (let k = 0; k < grid.n; k++) {
      const i = grid.used[k];
      const shade = grid.color[i] - 100;
      if (shade < 0 || shade >= TREE_SHADE_LEVELS) continue;
      const dx = (i % grid.cols) - center;
      if (dx < -0.4 * reach) {
        sides[0] += shade;
        sides[1]++;
      } else if (dx > 0.4 * reach) {
        sides[2] += shade;
        sides[3]++;
      }
    }
    expect(sides[0] / sides[1]).toBeGreaterThan(sides[2] / sides[3] + 2);
  });

  it('forms the foliage from the foot up during the sweep', () => {
    const { cam, grid } = view(1280, 720);
    rasterTree(buildTree(), cam, grid, PALETTE, { growth: 0.3, presence: 1 });
    let lowest = Infinity;
    let highest = -Infinity;
    for (let k = 0; k < grid.n; k++) {
      const row = Math.floor(grid.used[k] / grid.cols);
      lowest = Math.min(lowest, row);
      highest = Math.max(highest, row);
    }
    cam.project(0, TREE_TOP_Y, 0, false);
    // Nothing near the tip yet.
    expect(lowest * grid.ch).toBeGreaterThan(cam.sy + 0.3 * TREE_HEIGHT * cam.unitPx);
    expect(highest).toBeGreaterThan(lowest);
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
    expect(new Set(stars.map(starGlyph))).toEqual(new Set(['.', '+', '*']));
  });

  it('draws a crescent moon with a faint ring around it', () => {
    expect(moonShade(0.6, 0.3).body).toBeGreaterThan(0.3);
    // The bitten-out part of the disc is empty.
    expect(moonShade(-0.5, -0.3).body).toBe(0);
    expect(moonShade(1.4, 0)).toEqual({ body: 0 });
    expect(moonShade(3, 0)).toEqual({ body: 0 });
  });

  it('lays the ground as rings of glyphs, only as far as it has spread', () => {
    expect(groundSample(10, 20)).toEqual(groundSample(10, 20));
    expect(groundSample(GROUND_RADIUS * 1.2, 0).level).toBe(-1);
    expect(groundSample(0.5 * GROUND_RADIUS, 0, 0.3).level).toBe(-1);
    const levels = new Set<number>();
    for (let r = 0; r < GROUND_RADIUS * 0.85; r += 3) levels.add(groundSample(r, r * 0.3).level);
    expect(levels.size).toBeGreaterThanOrEqual(4);
  });

  it('the sprout is an ASCII pine about 5% of the screen tall', () => {
    expect(SPROUT_ART[SPROUT_ART.length - 1]).toBe('|');
    expect(SPROUT_ART[0]).toBe('^');
    // About 5% of the screen when the tree (TREE_HEIGHT) takes 70%.
    expect((SPROUT_HEIGHT / TREE_HEIGHT) * 0.7).toBeCloseTo(0.05, 3);
  });

  it('winds the light string down from the star in 5-6 turns, neighbors in other colors', () => {
    const shape = buildTree();
    const top = lightStringPoint(shape, 0);
    const bottom = lightStringPoint(shape, 1);
    expect(top.y).toBeGreaterThan(TREE_TOP_Y - 0.1 * TREE_HEIGHT);
    expect(bottom.y).toBeLessThan(shape.foliageBottomY + 0.1 * TREE_HEIGHT);
    expect(LIGHT_TURNS).toBeGreaterThanOrEqual(5);
    expect(LIGHT_TURNS).toBeLessThanOrEqual(6);
    let changes = 0;
    let last = top.color;
    for (let k = 1; k <= 200; k++) {
      const c = lightStringPoint(shape, k / 200).color;
      if (c !== last) changes++;
      last = c;
    }
    expect(changes).toBeGreaterThan(60);
    expect(new Set(Array.from({ length: 50 }, (_, k) => lightStringPoint(shape, k / 50).color)).size).toBe(LIGHT_PALETTE.length);
  });
});

describe('timelines', () => {
  it('step 1 starts empty and ends with ground, tufts and sprout complete', () => {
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
    // Baubles come with the foliage: a low one is out while a high one is not yet, all by the end.
    for (const hN of [0.25, 0.5, 0.85]) {
      expect(ornamentReveal(0, hN)).toBe(0);
      expect(ornamentReveal(1, hN)).toBeCloseTo(1, 6);
      // Never before the foliage at its height has formed.
      for (let g = 0; g <= 1; g += 0.02) if (foliageReveal(g, hN) < 1) expect(ornamentReveal(g, hN)).toBe(0);
    }
    expect(ornamentReveal(0.35, 0.25)).toBeGreaterThan(ornamentReveal(0.35, 0.8));
  });

  it('step 2 starts the foliage once the trunk is 2/3 grown, without waiting for it', () => {
    // Find when the sweep reaches the lowest tier: the trunk is then 2/3 of its bare height.
    let g = 0;
    while (sweepHeight(g) < TRUNK_SHOWING) g += 0.0005;
    expect(trunkHeight(g) / TRUNK_SHOWING).toBeCloseTo(TRUNK_LEAD, 2);
    expect(trunkReveal(g, TRUNK_SHOWING * 0.95)).toBe(0);
    // Trunk and foliage both finish by the end; the sweep never runs behind the trunk.
    expect(trunkReveal(1, TRUNK_SHOWING)).toBe(1);
    for (let x = 0; x <= 1; x += 0.01) expect(sweepHeight(x)).toBeGreaterThanOrEqual(trunkHeight(x) - 1e-9);
    expect(sweepHeight(1)).toBeCloseTo(trunkHeight(1), 9);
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

describe('gift boxes (step 5)', () => {
  const shape = buildTree(1225);

  it('gives the same layout for the same seed', () => {
    expect(buildGifts(shape, 77)).toEqual(buildGifts(shape, 77));
    expect(buildGifts(shape, 77)).not.toEqual(buildGifts(shape, 78));
  });

  it('places 6-8 boxes that never overlap, off the trunk, low enough to leave it showing', () => {
    const bare = shape.foliageBottomY - TREE_BASE_Y;
    for (let seed = 1; seed <= 300; seed++) {
      const gifts = buildGifts(shape, seed);
      expect(gifts.length).toBeGreaterThanOrEqual(GIFT_MIN);
      expect(gifts.length).toBeLessThanOrEqual(GIFT_MAX);
      expect(new Set(gifts.map((g) => g.order)).size).toBe(gifts.length);
      for (let i = 0; i < gifts.length; i++) {
        const g = gifts[i];
        expect(Math.hypot(g.x, g.z) - giftRadius(g)).toBeGreaterThan(shape.trunkRadius);
        expect(g.h).toBeLessThanOrEqual(bare / 2 + 1e-9);
        for (let j = i + 1; j < gifts.length; j++) expect(giftsOverlap(g, gifts[j])).toBe(false);
      }
    }
  });

  it('uses several sizes and colors', () => {
    const gifts = buildGifts(shape);
    const sizes = gifts.map((g) => g.w * g.d * g.h);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(2);
    expect(new Set(gifts.map((g) => GIFT_PALETTE[g.color].box)).size).toBe(gifts.length);
  });

  it('drops each box 150 ms after the one before, then rests on the ground', () => {
    expect(GIFT_STAGGER).toBeCloseTo(0.15, 6);
    expect(giftAge(0, 0)).toBe(0);
    expect(giftAge(0.3, 2)).toBeCloseTo(0, 6);
    // Start: up in the air and not shown yet.
    expect(giftLift(0)).toBe(GIFT_DROP);
    expect(giftAlpha(0)).toBe(0);
    // End: on the ground, fully shown, for every box.
    const end = giftsDuration(8);
    for (let order = 0; order < 8; order++) {
      expect(giftLift(giftAge(end, order))).toBe(0);
      expect(giftAlpha(giftAge(end, order))).toBe(1);
    }
    // It bounces: off the ground again for a moment after landing.
    let bounced = false;
    for (let t = 0.31; t < 0.7; t += 0.01) if (giftLift(t) > 0.05) bounced = true;
    expect(bounced).toBe(true);
  });

  it('state machine starts the boxes at step 5 and keeps them through theme changes', () => {
    const sm = new StateMachine();
    sm.debugSetState(4);
    sm.update(1 / 60);
    expect(sm.getProgress().giftsTime).toBe(0);
    sm.debugSetState(5);
    for (let i = 0; i < 60; i++) sm.update(1 / 60);
    expect(sm.getProgress().giftsTime).toBeCloseTo(1, 3);
    expect(sm.getProgress().gifts).toBe(1);
    sm.changeThemeManually();
    sm.update(1 / 60);
    expect(sm.getProgress().gifts).toBe(1);
  });
});

describe('aurora (step 6)', () => {
  it('shows up over 3 seconds, then holds', () => {
    expect(AURORA_SECONDS).toBe(3);
    expect(auroraReveal(0)).toBe(0);
    expect(auroraReveal(1.5)).toBeGreaterThan(0.3);
    expect(auroraReveal(1.5)).toBeLessThan(0.7);
    expect(auroraReveal(3)).toBe(1);
    expect(auroraReveal(30)).toBe(1);
  });

  it('state machine reaches full aurora 3 seconds after step 6', () => {
    const sm = new StateMachine();
    sm.debugSetState(6);
    sm.update(1 / 60);
    expect(sm.getProgress().aurora).toBeLessThan(0.01);
    for (let i = 0; i < 179; i++) sm.update(1 / 60);
    expect(sm.getProgress().aurora).toBeCloseTo(1, 3);
    for (let i = 0; i < 300; i++) sm.update(1 / 60);
    expect(sm.getProgress().aurora).toBe(1);
  });

  it('dims behind the figures and stays in the upper half', () => {
    expect(auroraMask(AURORA_CLEAR.x, AURORA_CLEAR.y)).toBeCloseTo(AURORA_CLEAR_FLOOR, 6);
    expect(auroraMask(0.32, 0.2)).toBeCloseTo(AURORA_CLEAR_FLOOR, 6);
    expect(auroraMask(0.9, 0.3)).toBe(1);
    expect(auroraMask(0.9, 0.55)).toBe(0);
  });
});

describe('constellations (step 7)', () => {
  it('has a pool of 11 figures, each with named stars and lines between different stars', () => {
    expect(CONSTELLATIONS).toHaveLength(11);
    expect(new Set(CONSTELLATIONS.map((c) => c.name)).size).toBe(11);
    for (const c of CONSTELLATIONS) {
      expect(new Set(c.stars.map((st) => st.name)).size).toBe(c.stars.length);
      expect(c.lines.length).toBeGreaterThan(0);
      for (const [a, b] of c.lines) {
        expect(c.stars[a]).toBeDefined();
        expect(c.stars[b]).toBeDefined();
        expect(a).not.toBe(b);
      }
      for (const st of c.stars) {
        expect(st.mag).toBeGreaterThanOrEqual(0);
        expect(st.mag).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps Orion as given: 10 stars, 8 lines in order, the belt rising to the right', () => {
    const stars = ORION.stars;
    expect(stars).toHaveLength(10);
    const name = (i: number) => stars[i].name;
    expect(ORION.lines.map(([a, b]) => `${name(a)}-${name(b)}`)).toEqual([
      'Meissa-Betelgeuse',
      'Meissa-Bellatrix',
      'Betelgeuse-Alnitak',
      'Bellatrix-Mintaka',
      'Alnitak-Alnilam',
      'Alnilam-Mintaka',
      'Alnitak-Saiph',
      'Mintaka-Rigel',
    ]);
    const at = (n: string) => stars.find((st) => st.name === n)!;
    expect(at('Betelgeuse').x).toBeLessThan(at('Bellatrix').x);
    expect(at('Rigel').x).toBeGreaterThan(at('Saiph').x);
    expect(at('Alnitak').y).toBeGreaterThan(at('Alnilam').y);
    expect(at('Alnilam').y).toBeGreaterThan(at('Mintaka').y);
  });

  it('picks different figures each time', () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const seen = new Set<number>();
    for (let k = 0; k < 40; k++) {
      const pick = pickConstellations(rng, 2);
      expect(pick).toHaveLength(2);
      expect(pick[0]).not.toBe(pick[1]);
      pick.forEach((i) => seen.add(i));
    }
    expect(seen.size).toBe(CONSTELLATIONS.length);
  });

  it('shows two figures on wide windows and one on portrait windows', () => {
    for (const [w, h] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [1024, 600],
      [812, 375],
    ]) {
      expect(constellationSlots(w, h)).toHaveLength(2);
    }
    expect(constellationSlots(375, 812)).toHaveLength(1);
    expect(constellationSlots(768, 1024)).toHaveLength(1);
  });

  it('keeps every figure in the upper sky, clear of the side tab, the tree, the moon and each other', () => {
    // Side tab: 16 rem (256 px) from a 16 px inset; figures stay 24 px off its right edge.
    const tabRight = 16 + 256;
    for (const [w, h] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [1024, 600],
      [375, 812],
    ]) {
      const slots = constellationSlots(w, h);
      const moonLeft = 0.84 * w - 0.072 * Math.min(w, h) * 1.6;
      const boxes = slots.map((slot) => {
        let x0 = Infinity;
        let x1 = -Infinity;
        for (const c of CONSTELLATIONS) {
          const pts = constellationLayout(c, slot);
          const xs = pts.map((p) => p.x);
          const ys = pts.map((p) => p.y);
          expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(CONSTELLATION_HEIGHT * h + 1e-6);
          expect(Math.max(...ys)).toBeLessThan(0.34 * h);
          expect(Math.min(...ys)).toBeGreaterThan(0.06 * h);
          expect(Math.max(...xs)).toBeLessThan(moonLeft);
          if (w > 640) expect(Math.min(...xs)).toBeGreaterThanOrEqual(tabRight + 24);
          else expect(Math.min(...xs)).toBeGreaterThanOrEqual(24);
          x0 = Math.min(x0, ...xs);
          x1 = Math.max(x1, ...xs);
        }
        return { x0, x1 };
      });
      if (boxes.length === 2) {
        // Left of the crown, right of the crown (about 0.083 h each side of the middle there).
        expect(boxes[0].x1).toBeLessThan(w / 2 - 0.083 * h);
        expect(boxes[1].x0).toBeGreaterThan(w / 2 + 0.083 * h);
      }
    }
  });

  it('puts the stars in the star field from step 0, a little brighter than most', () => {
    const [slot] = constellationSlots(1280, 720);
    const pts = constellationLayout(ORION, slot).map((p, i) => ({ x: p.x / 1280, y: p.y / 720, mag: ORION.stars[i].mag }));
    const stars = createStarField(2412, pts, SKY_STAR_COUNT, 1280 / 720);
    const figure = stars.slice(SKY_STAR_COUNT);
    expect(figure).toHaveLength(10);
    for (let i = 0; i < 10; i++) expect(figure[i]).toMatchObject({ x: pts[i].x, y: pts[i].y });
    for (const f of figure) expect(f.brightness).toBeGreaterThanOrEqual(0.72);
    // No regular star crowds a figure star.
    for (const st of stars.slice(0, SKY_STAR_COUNT)) {
      for (const f of figure) expect(Math.hypot((st.x - f.x) * (1280 / 720), st.y - f.y)).toBeGreaterThan(0.029);
    }
  });

  it('lights the stars, then draws the lines one after another within 3 seconds', () => {
    expect(constellationGlow(0)).toBe(0);
    expect(constellationGlow(CONSTELLATION_SECONDS)).toBe(1);
    const n = ORION.lines.length;
    for (let i = 0; i < n; i++) {
      expect(constellationLine(0, i, n)).toBe(0);
      expect(constellationLine(CONSTELLATION_SECONDS, i, n)).toBe(1);
    }
    // In order: an earlier line is never behind a later one.
    for (let t = 0; t <= 3; t += 0.05) for (let i = 1; i < n; i++) expect(constellationLine(t, i - 1, n)).toBeGreaterThanOrEqual(constellationLine(t, i, n));
    expect(constellationLine(CONSTELLATION_SECONDS - 0.05, n - 1, n)).toBeLessThan(1);
  });
});

describe('shooting stars', () => {
  it('first comes about 2 s after step 7, then every 4-7 s, one at a time', () => {
    const list = meteorSchedule(600);
    expect(list[0].start).toBeGreaterThan(METEOR_FIRST - 0.3);
    expect(list[0].start).toBeLessThan(METEOR_FIRST + 0.3);
    for (let i = 1; i < list.length; i++) {
      const gap = list[i].start - list[i - 1].start;
      expect(gap).toBeGreaterThanOrEqual(Math.max(4, METEOR_GAP_MIN));
      expect(gap).toBeLessThanOrEqual(METEOR_GAP_MAX);
    }
    for (const m of list) {
      expect(m.duration).toBeGreaterThanOrEqual(0.7);
      expect(m.duration).toBeLessThanOrEqual(1.1);
      expect((m.angle * 180) / Math.PI).toBeGreaterThanOrEqual(20);
      expect((m.angle * 180) / Math.PI).toBeLessThanOrEqual(35);
      expect(m.tail).toBeGreaterThanOrEqual(80);
      expect(m.tail).toBeLessThanOrEqual(140);
      expect(m.y).toBeLessThan(METEOR_FLOOR);
    }
    expect(meteorSchedule(600)).toEqual(list);
  });

  it('none before step 7: the clock stays at 0 until then, and none at 0', () => {
    expect(meteorAt(0)).toBeNull();
    expect(meteorAt(1)).toBeNull();
    const first = meteorSchedule(30)[0];
    expect(meteorAt(first.start + first.duration / 2)?.meteor).toEqual(first);
    const sm = new StateMachine();
    sm.debugSetState(6);
    for (let i = 0; i < 600; i++) sm.update(1 / 60);
    expect(sm.getProgress().skyTime).toBe(0);
    sm.debugSetState(7);
    for (let i = 0; i < 60; i++) sm.update(1 / 60);
    expect(sm.getProgress().skyTime).toBeCloseTo(1, 3);
  });
});

describe('extra gestures', () => {
  it('new tree colors spread from the tip: none at 0, all at 1', () => {
    for (const hN of [0, 0.3, 0.7, 1]) {
      expect(themeSpreadWeight(0, hN)).toBe(0);
      expect(themeSpreadWeight(1, hN)).toBe(1);
    }
    expect(themeSpreadWeight(0.5, 0.95)).toBeGreaterThan(themeSpreadWeight(0.5, 0.05));
  });

  it('a color change spreads over 1 second, from the colors shown before', () => {
    const sm = new StateMachine();
    sm.debugSetState(6);
    sm.changeThemeManually();
    expect(sm.getProgress().themeFrom).toBe(0);
    expect(sm.getProgress().themeSpread).toBe(0);
    for (let i = 0; i < 30; i++) sm.update(1 / 60);
    expect(sm.getProgress().themeSpread).toBeCloseTo(0.5, 3);
    for (let i = 0; i < 40; i++) sm.update(1 / 60);
    expect(sm.getProgress().themeSpread).toBe(1);
  });

  it('spin speeds up to one turn in 4 s, then slows back to one turn in 20 s', () => {
    expect(rotationSpeed(0)).toBeCloseTo(ROT_SPEED_BASE, 9);
    expect(rotationSpeed(1)).toBeCloseTo(ROT_SPEED_FAST, 9);
    expect(ROT_SPEED_FAST).toBeCloseTo((Math.PI * 2) / 4, 9);
    let level = 0;
    let prev = 0;
    for (let i = 0; i < 240; i++) {
      level = spinLevel(level, true, 1 / 60);
      expect(level).toBeGreaterThanOrEqual(prev);
      prev = level;
    }
    expect(level).toBeGreaterThan(0.95);
    for (let i = 0; i < 60; i++) {
      level = spinLevel(level, false, 1 / 60);
      expect(level).toBeLessThanOrEqual(prev);
      prev = level;
    }
    expect(level).toBeGreaterThan(0.3);
    for (let i = 0; i < 600; i++) level = spinLevel(level, false, 1 / 60);
    expect(level).toBe(0);
  });

  it('reset clears the constellation clock, the spin, the sprinkle and the tree color', () => {
    const sm = new StateMachine();
    sm.debugSetState(7);
    sm.setSpinning(true);
    sm.setSprinkle(0.3);
    sm.changeThemeManually();
    for (let i = 0; i < 120; i++) sm.update(1 / 60);
    const resets = sm.getProgress().resetCount;
    sm.reset();
    const p = sm.getProgress();
    expect(sm.getTheme()).toBe(0);
    expect(p.themeSpread).toBe(1);
    expect(p.spin).toBe(0);
    expect(sm.getSprinkleX()).toBeNull();
    expect(sm.isSpinning()).toBe(false);
    expect(p.resetCount).toBe(resets + 1);
    sm.update(1 / 60);
    expect(p.sky).toBeLessThan(1);
    for (let i = 0; i < 600; i++) sm.update(1 / 60);
    expect(p.skyTime).toBe(0);
  });
});
