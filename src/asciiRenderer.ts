import {
  AURORA_BANDS,
  AURORA_BOTTOM,
  AuroraCurtain,
  auroraColor,
  auroraMask,
  AuroraSparkle,
  bandEdge,
  bandEnvelope,
  createAuroraSparkles,
} from './scenes/auroraLayer';
import {
  Constellation,
  CONSTELLATIONS,
  constellationLayout,
  constellationSlots,
  METEOR_FLOOR,
  meteorAt,
  pickConstellations,
} from './scenes/constellationLayer';
import { CAM_DIST, Camera, CellGrid, hash01, KIND_OTHER, KIND_TREE, TILT } from './scenes/cellGrid';
import { buildGifts, Gift, GIFT_PALETTE } from './scenes/giftsLayer';
import {
  GROUND_COLORS,
  GROUND_GLYPHS,
  GROUND_RADIUS,
  groundField,
  groundLevel,
  groundShadow,
  SPROUT_ART,
  SPROUT_COLORS,
  SPROUT_STEM_COLOR,
  TUFT_COLORS,
  TUFT_GLYPHS,
} from './scenes/groundLayer';
import { createStarField, MOON, moonShade, SKY_HORIZON, SKY_SEED, SKY_STAR_COUNT, SKY_TOP, SkyStar, starGlyph, starLight } from './scenes/idleLayer';
import { LIGHT_PALETTE, LIGHT_TURNS, BULBS_PER_TURN, lightStringPoint } from './scenes/lightsLayer';
import { mulberry32 } from './scenes/random';
import { SNOW_LAYERS, SnowSystem, SPRINKLE_COLORS, SPRINKLE_GLYPHS, SPRINKLE_MAX, SPRINKLE_MAX_LOW } from './scenes/snowSystem';
import { GLYPH_FONT_FAMILY, GlyphAtlas, glyphPx } from './scenes/spriteAtlas';
import {
  constellationGlow,
  constellationLine,
  DROP_END,
  dropFall,
  giftAge,
  giftAlpha,
  giftLift,
  grassGrowth,
  groundFront,
  ornamentReveal,
  RIPPLE_COUNT,
  rippleAlpha,
  rippleRadius,
  rotationSpeed,
  smoothstep,
  SPROUT_SECONDS,
  sproutGrowth,
  sweepGlow,
  sweepHeight,
} from './scenes/timeline';
import {
  buildOrnaments,
  buildTree,
  LIGHT,
  Ornament,
  ORNAMENT_COLOR,
  rasterTree,
  SNOW_COLORS,
  SNOW_GLYPHS,
  TREE_BASE_Y,
  TREE_CELLS_FLOOR,
  TREE_HEIGHT,
  TREE_MAX_RADIUS,
  TREE_RAMP,
  TREE_SHADE_LEVELS,
  TREE_TOP_Y,
  TreePalette,
  TreeShape,
  TRUNK_COLORS,
} from './scenes/treeLayer';
import { COLOR_THEMES, ColorThemeId, SceneProgress } from './types';


/** Font size over cell height: glyphs nearly touch, like a dense terminal. */
const GLYPH_SCALE = 1.2;
/** Depth of the sky: behind everything. */
const SKY_DEPTH = 1e6;
/** groundDrawn value of a cell whose glyph was skipped while covered: drawn again once it shows. */
const GROUND_STALE = -2;

// Automatic quality, decided once while the page opens (behind the intro), never during the show:
// the full tree is drawn unseen for a few frames and timed; if that is slow, cells are made bigger
// right away, before anything is on screen. Changing the cell size later would make the whole
// scene jump, and frames made long by the hand tracker (same thread) say nothing about drawing.
const CALIBRATE_SKIP = 8;
const CALIBRATE_FRAMES = 24;
/** Time the tree (sampling and drawing) may take each frame at the chosen cell size, ms. */
const QUALITY_TARGET_MS = 11;
const QUALITY_MAX_SCALE = 1.8;

const SKY_STAR_COLOR = '#EEF2FF';
const SKY_SNOW_COLOR = '#DCE8FF';
const MOON_COLORS = ['#857C62', '#C8B987', '#F3E3A6', '#FFF7D9'] as const;
const MOON_RAMP = ['.', ':', '*', '#', '@'] as const;
const DROP_COLORS = ['#DFF6FF', '#8FCFF5'] as const;
const STAR_CORE = '#FFF4C4';
const STAR_RAY = '#F2DE96';
const STAR_DIM = '#B9A56A';
const SWEEP_PALETTE = ['#D9D3F0', '#B4A8DE', '#A8BCE3', '#DDB2CB', '#BFB3E0', '#A6CFDA'] as const;
const SPARK_COLOR = '#EAF6FF';
const ORNAMENT_LIGHT = '#FF7A86';
/**
 * Ground field lookup in polar form around the tree's axis: a cell keeps its radius as the
 * ground turns and only slides along the angle, so nothing flickers. Rings 1 world unit apart.
 */
const GROUND_TEX_RINGS = Math.ceil(GROUND_RADIUS * 1.06) + 1;
const GROUND_TEX_ANGLES = 1024;
const DECORATION_SEED = 9871;
const DECORATION_COUNT = 24;
/** [dark, lit] for each decoration kind; the last kind is a small star, not a ball. */
const DECORATION_COLORS = [
  ['#C8962E', '#F3D27A'],
  ['#5E8FCC', '#B8D6F5'],
  ['#E8C860', '#FFF1B8'],
] as const;

/**
 * Gift faces, dark to bright. All dense glyphs: sparse ones ('=', '+', 'x') let the night show
 * through and turn a shaded side into black speckle. Brightness comes mostly from the color.
 */
const GIFT_GLYPHS = ['#', '#', '#', '#', '&', '@'] as const;
const GIFT_SHADES = 6;
/** Fixed brightness of a box's top (lit from above), above any side. */
const GIFT_TOP_LIGHT = 0.9;
const GIFT_SIDE_DARK = 0.38;
const GIFT_SIDE_LIT = 0.68;
/** Extra light on the top edge of a side (where it meets the lit top), and less on its corners and foot. */
const GIFT_EDGE_LIGHT = 0.16;
const GIFT_CORNER_DARK = 0.1;
/** Aurora curtain: one pixel per this many CSS px (more when cells were made bigger). */
const AURORA_DIV = 8;
const AURORA_DIV_LOW = 12;
const AURORA_SPARKLES = 96;

/** Constellation lines: pale warm white, about half opaque, with a soft halo. */
const LINE_COLOR = '#FFF0C8';
const LINE_ALPHA = 0.5;
const METEOR_HEAD = '#FFF6D8';
/** Spin sparkles: at most this many (fewer at low quality), each fading over SPARK_LIFE seconds. */
const SPARKS_MAX = 60;
const SPARKS_MAX_LOW = 36;
const SPARK_LIFE = 1.2;
const SPARK_COLORS = ['#FFFFFF', '#FFF1B8', '#D4F4FF'] as const;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** Pushes a color away from its own gray by factor k (k > 1 is more vivid). */
function saturateHex(hex: string, k: number): string {
  const c = hexToRgb(hex);
  const gray = (c[0] + c[1] + c[2]) / 3;
  const out = c.map((v) => Math.max(0, Math.min(255, Math.round(gray + (v - gray) * k))));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export interface RendererStats {
  /** Tree cells drawn in the last frame. */
  treeParticles: number;
  /** About how many there would be at full quality. */
  treeParticlesMax: number;
  treeParticlesFloor: number;
  drawn: number;
  sprites: number;
  frameMs: number;
  /** Time render() itself takes, ms. */
  renderMs: number;
  /** Time spent placing the gift boxes into the grid, ms (their drawing is in renderMs). */
  giftsMs: number;
  /** Glyph samples the gift boxes wrote. */
  giftCells: number;
  /** Time spent on the aurora (curtain and sparkles), ms. */
  auroraMs: number;
  /** Constellation lines and the shooting star, ms. */
  skyMs: number;
  /** Sprinkled snow (update and drawing), ms. */
  sprinkleMs: number;
  /** Spin sparkles (update and placing), ms. */
  sparksMs: number;
  sprinkleCount: number;
  sparkCount: number;
}

/** A sparkle thrown off the foliage while the tree spins; view coordinates (already turned). */
interface SpinSpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  color: number;
}

interface Spark {
  angle: number;
  speed: number;
  phase: number;
  reach: number;
}

/**
 * The moon's glow for a moon of radius r (CSS px): the crescent's shape (see moonShade) in warm
 * light, blurred twice. Canvas shadows blur in every browser; the shape is drawn off the canvas
 * so only its shadow lands.
 */
function buildMoonGlow(r: number, dpr: number): HTMLCanvasElement {
  const size = Math.ceil(r * 7.4);
  const shape = document.createElement('canvas');
  shape.width = shape.height = Math.ceil(size * dpr);
  const sc = shape.getContext('2d')!;
  sc.scale(dpr, dpr);
  sc.fillStyle = '#fff';
  sc.beginPath();
  sc.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  sc.fill();
  sc.globalCompositeOperation = 'destination-out';
  sc.beginPath();
  sc.arc(size / 2 - 0.48 * r, size / 2 - 0.24 * r, 0.9 * r, 0, Math.PI * 2);
  sc.fill();

  const out = document.createElement('canvas');
  out.width = out.height = shape.width;
  const g = out.getContext('2d')!;
  const away = out.width * 2;
  const pass = (blur: number, color: string) => {
    g.shadowColor = color;
    g.shadowBlur = blur * dpr;
    g.shadowOffsetX = away;
    g.drawImage(shape, -away, 0);
  };
  pass(2.2 * r, 'rgba(255, 236, 190, 0.32)');
  pass(0.9 * r, 'rgba(255, 238, 196, 0.38)');
  pass(0.3 * r, 'rgba(255, 242, 205, 0.4)');
  return out;
}

export class AsciiRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly layer: HTMLCanvasElement;
  private readonly lctx: CanvasRenderingContext2D;
  private readonly groundLayer: HTMLCanvasElement;
  private readonly gctx: CanvasRenderingContext2D;
  private readonly bloom: HTMLCanvasElement;
  private readonly bloomSmall: HTMLCanvasElement;
  private readonly bsctx: CanvasRenderingContext2D;
  private readonly bctx: CanvasRenderingContext2D;
  private readonly atlas = new GlyphAtlas();
  private readonly grid = new CellGrid();
  private readonly cam = new Camera();

  private width = 0;
  private height = 0;
  private dpr = 1;
  /** Glyph size in device px. */
  private px = 8;
  private skyGradient: CanvasGradient | null = null;

  private readonly shape: TreeShape;
  private readonly ornaments: Ornament[];
  /** Step 4: gold, ice-blue baubles and small stars hung as the string of lights passes. */
  private readonly decorations: Ornament[];
  private stars: SkyStar[] = [];
  /**
   * Step 7 figures shown this play: pool indices (two are drawn; a narrow window shows the
   * first only), and for each shown figure its stars in CSS px and its first index in `stars`.
   */
  private figurePick: number[] = pickConstellations(Math.random, 2);
  private moonGlow: HTMLCanvasElement | null = null;
  private moonGlowKey = '';
  private figures: Array<{ c: Constellation; px: Array<{ x: number; y: number }>; start: number }> = [];
  private readonly spinSparks: SpinSpark[] = [];
  private sparkAccumulator = 0;
  private readonly sparkRng = mulberry32(3131);
  private lastReset = 0;
  private skyMs = 0;
  private sprinkleMs = 0;
  private sparksMs = 0;
  private readonly gifts: Gift[];
  /** Per gift: [box, ribbon] shades from dark to light, as hex. */
  private readonly giftShades: Array<[string[], string[]]>;
  private readonly aurora: AuroraCurtain;
  private readonly auroraSparkles: AuroraSparkle[];
  private readonly sparkleColors: string[];
  private auroraTick = 0;
  private giftsMs = 0;
  private giftCells = 0;
  private auroraMs = 0;
  private readonly sparks: Spark[];
  private readonly snowSystem: SnowSystem;

  // Ground: per-cell values that only change with the grid, and the drawn cache.
  private groundValid = false;
  private groundKey = '';
  /** Ground cells (indices into the grid) and, per cell, radius, depth and world point. */
  private groundCells = new Int32Array(0);
  private groundR01 = new Float32Array(0);
  private groundDepthAll = new Float32Array(0);
  /** Per ground cell: its ring in the lookup, its world angle in lookup steps, its shadow. */
  private groundRing = new Int16Array(0);
  private groundAngle = new Float32Array(0);
  private groundShade = new Float32Array(0);
  /** Sprite drawn in each grid cell of the ground canvas (-1 none), to redraw only changes. */
  private groundDrawn = new Int32Array(0);
  /** Ground cells whose glyph changed this frame, and the new glyph; drawn by flushGround(). */
  private groundPending = new Int32Array(0);
  private groundPendingId = new Int32Array(0);
  private groundPendingN = 0;
  /** The ground field sampled once over a world grid in the tree's frame; looked up as it turns. */
  private readonly groundTexV: Float32Array;
  private readonly groundTexTuft: Int8Array;
  private readonly groundTexPebble: Uint8Array;
  private groundShown = 0;
  /**
   * The tree's glyphs, drawn on their own layer. While the tree is calm (fully grown, not
   * changing color, turning at its slow rest speed) it is redrawn only every other frame: it
   * moves well under a pixel a frame then, and its glyphs are most of the per-frame drawing.
   */
  private readonly treeCache: HTMLCanvasElement;
  private readonly tctx: CanvasRenderingContext2D;
  private treeCacheValid = false;
  private treeRedraw = true;
  private treeTick = 0;
  /** Per cell: 1 where the cached tree has a glyph. */
  private cachedTree = new Uint8Array(0);
  /** Per written cell of this frame: 1 when it is drawn into the tree cache. */
  private spriteToCache = new Uint8Array(0);

  private cellScale = 1;
  private treeCells = 0;
  private calibrateFrames = 0;
  private calibrateMs = 0;
  private calibrated = false;
  /** Points of the light string in the tree's frame; they never change for a shape. */
  private lightPoints: ReturnType<typeof lightStringPoint>[] = [];
  private readonly ringRadii = new Float32Array(24);
  private renderMs = 0;
  private frameMs = 16.7;

  private readonly palettes = new Map<ColorThemeId, TreePalette>();
  private spriteIds = new Int32Array(0);
  /**
   * Thin glyphs laid on top of the cells instead of in them (the light string's wire, small
   * gold sparkles): a thin glyph that took a cell would hide the foliage glyph there and leave
   * a dark outline around it. Per glyph: cell, char, color, alpha, glow, and whether it stays
   * on top of everything (else a bulb, bauble or star in the cell covers it).
   */
  private overCells: number[] = [];
  private overChars: number[] = [];
  private overColors: number[] = [];
  private overAlphas: number[] = [];
  private overGlows: number[] = [];
  private overTop: boolean[] = [];
  private elapsed = 0;
  private readonly handleResize: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D context for AsciiRenderer');
    }
    this.ctx = context;
    this.layer = document.createElement('canvas');
    this.lctx = this.layer.getContext('2d')!;
    this.groundLayer = document.createElement('canvas');
    this.gctx = this.groundLayer.getContext('2d')!;
    this.treeCache = document.createElement('canvas');
    this.tctx = this.treeCache.getContext('2d')!;
    const texCount = GROUND_TEX_RINGS * GROUND_TEX_ANGLES;
    this.groundTexV = new Float32Array(texCount);
    this.groundTexTuft = new Int8Array(texCount);
    this.groundTexPebble = new Uint8Array(texCount);
    for (let ring = 0; ring < GROUND_TEX_RINGS; ring++) {
      const r = ring + 0.5;
      for (let q = 0; q < GROUND_TEX_ANGLES; q++) {
        const ang = ((q + 0.5) / GROUND_TEX_ANGLES) * Math.PI * 2;
        const f = groundField(Math.cos(ang) * r, Math.sin(ang) * r);
        const k = ring * GROUND_TEX_ANGLES + q;
        this.groundTexV[k] = f.v;
        this.groundTexTuft[k] = f.tuft;
        this.groundTexPebble[k] = f.pebble ? 1 : 0;
      }
    }
    this.bloom = document.createElement('canvas');
    this.bctx = this.bloom.getContext('2d')!;
    this.bloomSmall = document.createElement('canvas');
    this.bsctx = this.bloomSmall.getContext('2d')!;

    this.shape = buildTree();
    this.ornaments = buildOrnaments(this.shape);
    this.decorations = buildOrnaments(this.shape, DECORATION_SEED, DECORATION_COUNT);
    this.gifts = buildGifts(this.shape);
    this.giftShades = this.gifts.map((g) => {
      const { box, ribbon } = GIFT_PALETTE[g.color];
      const ramp = (hex: string) =>
        Array.from({ length: GIFT_SHADES }, (_, i) => {
          const t = i / (GIFT_SHADES - 1);
          return t < 0.6 ? mixHex(mixHex(hex, SKY_HORIZON, 0.4), hex, t / 0.6) : mixHex(hex, '#FFF4DC', ((t - 0.6) / 0.4) * 0.3);
        });
      return [ramp(box), ramp(ribbon)];
    });
    this.aurora = new AuroraCurtain();
    this.auroraSparkles = createAuroraSparkles(AURORA_SPARKLES);
    this.sparkleColors = this.auroraSparkles.map((sp) => {
      const rgb = [0, 0, 0];
      auroraColor(sp.u, rgb);
      return mixHex(`#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, '#F2FFF8', 0.45);
    });
    this.snowSystem = new SnowSystem();
    const rng = mulberry32(4242);
    this.sparks = Array.from({ length: 48 }, () => ({
      angle: rng() * Math.PI * 2,
      speed: 0.35 + 0.5 * rng(),
      phase: rng(),
      reach: 0.3 + 0.75 * rng(),
    }));

    // Sprites drawn before the web font arrives would keep the fallback font.
    void document.fonts?.load(`600 16px ${GLYPH_FONT_FAMILY}`).then(() => {
      this.atlas.clear();
      this.groundKey = '';
    });

    this.handleResize = () => this.resize();
    this.resize();
    window.addEventListener('resize', this.handleResize);
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    for (const c of [this.layer, this.groundLayer, this.treeCache]) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    this.treeCacheValid = false;
    this.bloom.width = Math.max(1, Math.ceil(this.canvas.width / 4));
    this.bloom.height = Math.max(1, Math.ceil(this.canvas.height / 4));
    this.bloomSmall.width = Math.max(1, Math.ceil(this.canvas.width / 8));
    this.bloomSmall.height = Math.max(1, Math.ceil(this.canvas.height / 8));

    this.cam.fit(this.width, this.height, TREE_HEIGHT, 2 * TREE_MAX_RADIUS, TREE_BASE_Y);
    this.resizeGrid();
    this.buildSky();

    const g = this.ctx.createLinearGradient(0, 0, 0, this.height);
    g.addColorStop(0, SKY_TOP);
    g.addColorStop(1, SKY_HORIZON);
    this.skyGradient = g;
  }

  private resizeGrid(): void {
    this.grid.resize(this.width, this.height, this.cellScale);
    this.px = glyphPx(this.grid.ch * this.dpr * GLYPH_SCALE);
    this.treeCacheValid = false;
    this.groundValid = false;
    this.groundKey = '';
  }

  /**
   * The step 7 figures' stars are part of the star field from the start, placed for this window:
   * as many figures as the window has free patches of sky.
   */
  private buildSky(): void {
    const W = this.width;
    const H = this.height;
    const slots = constellationSlots(W, H);
    const shown = this.figurePick.slice(0, slots.length).map((k, i) => {
      const c = CONSTELLATIONS[k];
      return { c, px: constellationLayout(c, slots[i]), start: 0 };
    });
    const extra = shown.flatMap((f) => f.px.map((p, i) => ({ x: p.x / W, y: p.y / H, mag: f.c.stars[i].mag })));
    this.stars = createStarField(SKY_SEED, extra, SKY_STAR_COUNT, W / H);
    let start = this.stars.length - extra.length;
    for (const f of shown) {
      f.start = start;
      start += f.c.stars.length;
    }
    this.figures = shown;
    // The aurora keeps every patch clear, whichever figures sit there this play.
    this.aurora.clears = slots.map((sl) => ({
      x: sl.cx / W,
      y: sl.cy / H,
      rx: (sl.maxW / 2 / W + 0.015) / 0.8,
      ry: (sl.maxH / 2 / H + 0.015) / 0.8,
    }));
  }

  /** Pool indices of the figures for this play; for the test hook, and for a new play. */
  public setConstellations(indices: readonly number[]): void {
    const valid = indices.filter((k) => Number.isInteger(k) && k >= 0 && k < CONSTELLATIONS.length);
    this.figurePick = [...new Set(valid)].slice(0, 2);
    if (this.figurePick.length < 2) this.figurePick.push(...pickConstellations(Math.random, 3).filter((k) => !this.figurePick.includes(k)));
    this.figurePick.length = 2;
    if (this.width > 0) this.buildSky();
  }

  /** Names and star positions (CSS px) of the figures in the sky now. */
  public getConstellations(): Array<{ name: string; points: Array<{ x: number; y: number }> }> {
    return this.figures.map((f) => ({ name: f.c.name, points: f.px.map((p) => ({ ...p })) }));
  }

  /** Read-only facts for the sound cues: bauble heights (0 foot, 1 tip) and the box count. */
  public getSoundMarks(): { ornamentHeights: number[]; giftCount: number } {
    return {
      ornamentHeights: this.ornaments.map((o) => (o.y - TREE_BASE_Y) / TREE_HEIGHT),
      giftCount: this.gifts.length,
    };
  }

  /** Lines of each constellation shown now, in drawing order. */
  public getSkyLineCounts(): number[] {
    return this.figures.map((f) => f.c.lines.length);
  }

  public getStats(): RendererStats {
    return {
      treeParticles: this.treeCells,
      treeParticlesMax: Math.round(this.treeCells * this.cellScale * this.cellScale),
      treeParticlesFloor: TREE_CELLS_FLOOR,
      drawn: this.grid.n,
      sprites: this.atlas.spriteCount(),
      frameMs: this.frameMs,
      renderMs: this.renderMs,
      giftsMs: this.giftsMs,
      giftCells: this.giftCells,
      auroraMs: this.auroraMs,
      skyMs: this.skyMs,
      sprinkleMs: this.sprinkleMs,
      sparksMs: this.sparksMs,
      sprinkleCount: this.snowSystem.sprinkle.length,
      sparkCount: this.spinSparks.length,
    };
  }

  public getTreeShape(): TreeShape {
    return this.shape;
  }

  public render(dt: number, progress: Readonly<SceneProgress>, theme: ColorThemeId, sprinkleX: number | null): void {
    const start = performance.now();
    this.trackFrame(dt);
    if (this.atlas.isFull()) {
      this.atlas.clear();
      this.groundKey = '';
    }
    this.elapsed += dt;
    this.cam.rotY += dt * rotationSpeed(progress.spin);
    if (progress.resetCount !== this.lastReset) {
      // Chơi lại: loose particles go at once, and the next play gets new figures.
      this.lastReset = progress.resetCount;
      this.setConstellations(pickConstellations(Math.random, 2));
      this.snowSystem.clearSprinkle();
      this.spinSparks.length = 0;
    }
    this.snowSystem.update(dt);
    const low = this.cellScale > 1.2;
    let t0 = performance.now();
    this.snowSystem.updateSprinkle(dt, this.width, this.height, sprinkleX, low ? SPRINKLE_MAX_LOW : SPRINKLE_MAX);
    this.sprinkleMs = performance.now() - t0;

    if (!this.calibrated && this.elapsed > 0.3) this.calibrate(theme);

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.skyGradient ?? SKY_TOP;
    ctx.fillRect(0, 0, this.width, this.height);
    this.drawMoonGlow();
    const auroraStart = performance.now();
    this.drawAurora(progress.aurora);
    let auroraMs = performance.now() - auroraStart;
    this.drawSnow(0, 2);

    // Everything else goes into the character grid, nearest glyph per cell.
    this.updateGround(progress);
    const grid = this.grid;
    grid.clear();
    this.plotSky(progress);
    const sparkStart = performance.now();
    this.plotAuroraSparkles(progress.aurora);
    auroraMs += performance.now() - sparkStart;
    this.auroraMs = auroraMs;
    this.plotDrop(progress);
    this.plotSprout(progress);
    if (progress.tree > 0.01) {
      rasterTree(this.shape, this.cam, grid, this.palette(theme), {
        growth: progress.growth,
        presence: progress.tree,
        from: progress.themeSpread < 1 ? this.palette(progress.themeFrom as ColorThemeId) : undefined,
        spread: progress.themeSpread,
      });
    }
    this.plotOrnaments(progress);
    const giftsStart = performance.now();
    this.giftCells = this.plotGifts(progress.gifts, progress.giftsTime);
    this.giftsMs = performance.now() - giftsStart;
    for (const list of [this.overCells, this.overChars, this.overColors, this.overAlphas, this.overGlows, this.overTop]) list.length = 0;
    this.plotDecorations(progress);
    this.plotSweep(progress);
    this.plotLights(progress);
    if (progress.star > 0.01) this.plotTopStar(progress);
    t0 = performance.now();
    this.updateSpinSparks(dt, progress, low ? SPARKS_MAX_LOW : SPARKS_MAX);
    this.sparksMs = performance.now() - t0;

    const l = this.lctx;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = 1;
    l.clearRect(0, 0, this.layer.width, this.layer.height);
    this.flushGround();
    if (this.groundShown > 0.01) {
      l.globalAlpha = this.groundShown;
      l.drawImage(this.groundLayer, 0, 0);
      l.globalAlpha = 1;
    }
    const calm = progress.tree >= 1 && progress.growth >= 1 && progress.themeSpread >= 1 && progress.spin < 0.05;
    this.treeTick++;
    this.treeRedraw = !calm || !this.treeCacheValid || (this.treeTick & 1) === 0;
    this.treeCells = this.drawGrid();
    t0 = performance.now();
    this.drawSkyLines(progress);
    this.skyMs = performance.now() - t0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.layer, 0, 0);
    this.applyBloom();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.drawSnow(2, 3);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    t0 = performance.now();
    this.drawSprinkle();
    this.sprinkleMs += performance.now() - t0;
    this.atlas.refreshSnapshot();
    this.renderMs = performance.now() - start;
  }

  /** Makes cells about 17% fewer after a 2 s window whose frames average over 20 ms. */
  private trackFrame(dt: number): void {
    const ms = dt * 1000;
    if (ms > 0 && ms < 100) this.frameMs = this.frameMs * 0.9 + ms * 0.1;
  }

  /**
   * Times the whole scene of the last steps drawn unseen (tree, gift boxes, aurora curtain, and
   * as many glyphs as the sprinkled snow and the spin sparkles can take); the glyph layer is
   * cleared again before the frame.
   */
  private calibrate(theme: ColorThemeId): void {
    const grid = this.grid;
    const start = performance.now();
    grid.clear();
    // Time the full cost: the tree drawn in this frame, not taken from its cache.
    this.treeRedraw = true;
    rasterTree(this.shape, this.cam, grid, this.palette(theme), { growth: 1, presence: 1 });
    this.plotGifts(1, 60);
    const cells = this.drawGrid();
    this.aurora.resize(this.width, this.height, AURORA_DIV);
    this.aurora.paint(this.elapsed, 1);
    const a = this.atlas;
    const id = a.sprite(a.charId('*'), a.colorId(SPRINKLE_COLORS[0]), this.px, 1);
    const img = a.source();
    if (id >= 0) {
      for (let i = 0; i < SPRINKLE_MAX + SPARKS_MAX; i++) {
        this.lctx.globalAlpha = 0.5 + 0.5 * hash01(i, 3);
        this.lctx.drawImage(img, a.sx[id], a.sy[id], a.sw[id], a.sh[id], hash01(i, 1) * this.layer.width, hash01(i, 2) * this.layer.height, a.sw[id], a.sh[id]);
      }
      this.lctx.globalAlpha = 1;
    }
    const ms = performance.now() - start;
    // The cache now holds the unseen test tree, not the scene's.
    this.treeCacheValid = false;
    this.calibrateFrames++;
    if (this.calibrateFrames <= CALIBRATE_SKIP) return;
    this.calibrateMs += ms;
    if (this.calibrateFrames < CALIBRATE_SKIP + CALIBRATE_FRAMES) return;
    this.calibrated = true;
    const avg = this.calibrateMs / CALIBRATE_FRAMES;
    // Cell count goes with 1 / scale^2, and the time roughly with the cell count.
    let scale = Math.sqrt(avg / QUALITY_TARGET_MS);
    scale = Math.min(scale, Math.sqrt(cells / TREE_CELLS_FLOOR), QUALITY_MAX_SCALE);
    if (scale > 1.02) {
      this.cellScale = scale;
      this.resizeGrid();
    }
  }

  private palette(theme: ColorThemeId): TreePalette {
    let pal = this.palettes.get(theme);
    if (pal) return pal;
    const a = this.atlas;
    const { inner, outer } = COLOR_THEMES[theme];
    // Five anchors: a cool shadow tinted by the night sky, the deep tone, a rich middle tone, a
    // lighter tone short of the theme's pale color, and a highlight warmed by the light; most of
    // the tree sits in the deep and middle tones, so it reads as foliage, not as a pale glare.
    // Shade leans cool and light leans warm, so the turn from the lit left to the shaded right
    // shifts in hue as well as in value, like light on a real tree.
    // The middle tones are pushed a little more vivid: a plain mix of the two turns grayish.
    const anchors = [
      mixHex(saturateHex(mixHex(inner, outer, 0.08), 1.2), '#1A3550', 0.28),
      mixHex(saturateHex(mixHex(inner, outer, 0.2), 1.25), '#1A3550', 0.1),
      saturateHex(mixHex(inner, outer, 0.42), 1.25),
      mixHex(saturateHex(mixHex(inner, outer, 0.72), 1.12), '#F0E6A0', 0.08),
      mixHex(outer, '#F4EDB8', 0.24),
    ];
    const shades: number[] = [];
    for (let i = 0; i < TREE_SHADE_LEVELS; i++) {
      const t = (i / (TREE_SHADE_LEVELS - 1)) * (anchors.length - 1);
      const k = Math.min(anchors.length - 2, Math.floor(t));
      shades.push(a.colorId(mixHex(anchors[k], anchors[k + 1], t - k)));
    }
    pal = {
      ramp: TREE_RAMP.map((c) => a.charId(c)),
      shades,
      trunk: TRUNK_COLORS.map((c) => a.colorId(c)),
      trunkChar: a.charId('#'),
      snowChars: SNOW_GLYPHS.map((c) => a.charId(c)),
      snowShades: SNOW_COLORS.map((c) => a.colorId(c)),
      formChars: ['.', ':', '+', '*'].map((c) => a.charId(c)),
      formColor: a.colorId('#EAFBF2'),
    };
    this.palettes.set(theme, pal);
    return pal;
  }

  /** Snow layers [from, to): 0 far, 1 middle (behind the tree), 2 near (in front). */
  private drawSnow(from: number, to: number): void {
    const ctx = this.ctx;
    const k = Math.max(0.8, this.height / 720);
    const color = this.atlas.colorId(SKY_SNOW_COLOR);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let layer = from; layer < to; layer++) {
      const spec = SNOW_LAYERS[layer];
      const id = this.atlas.sprite(this.atlas.charId(spec.char), color, glyphPx(spec.size * k * this.dpr), layer === 2 ? 1 : 0);
      if (id < 0) continue;
      const a = this.atlas;
      const img = a.source();
      const w = a.sw[id];
      const h = a.sh[id];
      ctx.globalAlpha = spec.alpha;
      for (const f of this.snowSystem.flakes) {
        if (f.layer !== layer) continue;
        const x = (f.x + Math.sin(this.elapsed * 0.6 + f.phase) * f.sway) * this.width * this.dpr;
        const y = f.y * this.height * this.dpr;
        ctx.drawImage(img, a.sx[id], a.sy[id], w, h, x - w / 2, y - h / 2, w, h);
      }
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  // ---------- Sky ----------

  private figureStar(i: number): Constellation['stars'][number] | null {
    for (const f of this.figures) {
      const k = i - f.start;
      if (k >= 0 && k < f.c.stars.length) return f.c.stars[k];
    }
    return null;
  }

  private plotSky(progress: Readonly<SceneProgress>): void {
    const grid = this.grid;
    const a = this.atlas;
    const color = a.colorId(SKY_STAR_COLOR);
    // Step 7: the figures' stars light up a little, a few faintly orange or blue-white.
    const glow = Math.round(progress.sky * constellationGlow(progress.skyTime) * 5) / 5;
    // From step 7 the whole sky twinkles more: a slow, deeper swell on every star, and now and
    // then a star peaks into a brief glint, one size bigger with a soft halo.
    const sparkle = progress.sky;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      let light = starLight(s, this.elapsed);
      let c = color;
      let glyph = starGlyph(s);
      let halo = 0;
      if (sparkle > 0.01) {
        const w = 0.5 + 0.5 * Math.sin(this.elapsed * s.twinkleSpeed * 0.9 + s.phase * 1.7);
        light += (s.brightness * (0.3 + 0.85 * w * w) - light) * sparkle;
        if (w > 0.93 && sparkle > 0.5) {
          glyph = glyph === '.' ? '+' : '*';
          halo = 1;
          light = Math.min(1, light + 0.15);
        }
      }
      const fs = glow > 0 ? this.figureStar(i) : null;
      if (fs) {
        light = Math.min(1, light * (1 - 0.4 * glow) + glow * (0.45 + 0.15 * s.brightness));
        const tint = fs.tint;
        if (tint) c = a.colorId(mixHex(SKY_STAR_COLOR, tint, glow * 0.85));
        if (glow >= 0.6 && fs.mag >= 0.4) {
          glyph = '*';
          halo = 1;
        }
      }
      if (light <= 0.04) continue;
      grid.plotAt(s.x * this.width, s.y * this.height, SKY_DEPTH, a.charId(glyph), c, light, halo, KIND_OTHER);
    }

    // Moon: a crescent of dense glyphs; its glow is painted on the backdrop (drawMoonGlow).
    const r = MOON.radius * Math.min(this.width, this.height);
    const mx = MOON.x * this.width;
    const my = MOON.y * this.height;
    const { cw, ch } = grid;
    const c0 = Math.floor((mx - r * 1.1) / cw);
    const c1 = Math.ceil((mx + r * 1.1) / cw);
    const r0 = Math.floor((my - r * 1.1) / ch);
    const r1 = Math.ceil((my + r * 1.1) / ch);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const nx = ((col + 0.5) * cw - mx) / r;
        const ny = ((row + 0.5) * ch - my) / r;
        const { body } = moonShade(nx, ny);
        if (body > 0) {
          const k = Math.min(MOON_RAMP.length - 1, Math.floor(body * MOON_RAMP.length));
          const ck = Math.min(MOON_COLORS.length - 1, 1 + Math.floor(body * (MOON_COLORS.length - 1)));
          grid.plot(col, row, SKY_DEPTH - 1, a.charId(MOON_RAMP[k]), a.colorId(MOON_COLORS[ck]), 1, body > 0.7 ? 2 : 1, KIND_OTHER);
        }
      }
    }
  }

  /**
   * The moon's light on the backdrop, behind every glyph: light spreads only from the lit
   * crescent itself (its own shape, blurred), close and warm, then wide and faint. The dark
   * part of the disc gets nothing, so no ring or ghost disc shows round the whole moon.
   * Built once per window size (blur is costly), drawn every frame.
   */
  private drawMoonGlow(): void {
    const r = MOON.radius * Math.min(this.width, this.height);
    const key = `${Math.round(r * 100)}:${this.dpr}`;
    if (!this.moonGlow || this.moonGlowKey !== key) {
      this.moonGlow = buildMoonGlow(r, this.dpr);
      this.moonGlowKey = key;
    }
    const size = this.moonGlow.width / this.dpr;
    this.ctx.drawImage(this.moonGlow, MOON.x * this.width - size / 2, MOON.y * this.height - size / 2, size, size);
  }

  // ---------- Step 1 ----------

  /** Recomputes the cached ground when the grid or the step 1 timeline changes. */
  /**
   * The ground turns with the tree. Each ground cell looks up the field at its world point turned
   * back into the tree's frame; only cells whose glyph changed are redrawn on the ground canvas.
   * Ground glyphs are cut to their cell, so redrawing one never touches another.
   */
  private updateGround(progress: Readonly<SceneProgress>): void {
    const grid = this.grid;
    this.groundShown = progress.ground;
    if (progress.ground < 0.01) {
      if (this.groundKey !== 'none') {
        grid.groundDepth.fill(Infinity);
        this.groundKey = 'none';
      }
      return;
    }
    const cam = this.cam;
    const { cols, rows, cw, ch } = grid;
    const size = cols * rows;
    if (!this.groundValid) {
      // Values that depend only on the grid: which cells hit the ground, where, how deep.
      const cells: number[] = [];
      const r01s: number[] = [];
      const depths: number[] = [];
      const ringsOf: number[] = [];
      const angles: number[] = [];
      const shades: number[] = [];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          if (!cam.groundAt((col + 0.5) * cw, (row + 0.5) * ch, TREE_BASE_Y)) continue;
          const r01 = Math.hypot(cam.gx, cam.gz) / GROUND_RADIUS;
          if (r01 > 1.05) continue;
          cells.push(row * cols + col);
          r01s.push(r01);
          depths.push(cam.gDepth);
          ringsOf.push(Math.min(GROUND_TEX_RINGS - 1, Math.floor(Math.hypot(cam.gx, cam.gz))));
          angles.push((Math.atan2(cam.gz, cam.gx) / (Math.PI * 2)) * GROUND_TEX_ANGLES);
          shades.push(groundShadow(cam.gx, cam.gz));
        }
      }
      this.groundCells = Int32Array.from(cells);
      this.groundR01 = Float32Array.from(r01s);
      this.groundDepthAll = Float32Array.from(depths);
      this.groundRing = Int16Array.from(ringsOf);
      this.groundAngle = Float32Array.from(angles);
      this.groundShade = Float32Array.from(shades);
      this.groundPending = new Int32Array(cells.length);
      this.groundPendingId = new Int32Array(cells.length);
      this.groundValid = true;
      this.groundKey = '';
    }
    const g = this.gctx;
    const t = progress.sprout;
    if (this.groundKey !== 'live') {
      // Start over: empty canvas, nothing drawn yet.
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, this.groundLayer.width, this.groundLayer.height);
      if (this.groundDrawn.length !== size) this.groundDrawn = new Int32Array(size);
      this.groundDrawn.fill(-1);
      grid.groundDepth.fill(Infinity);
      this.groundKey = 'live';
    }

    const front = t < 1 ? groundFront(t) : 2;
    const crests: number[] = [];
    if (t < 1) {
      for (let ring = 0; ring < RIPPLE_COUNT; ring++) {
        if (rippleAlpha(t, ring) > 0.08) crests.push(rippleRadius(t, ring));
      }
    }
    const a = this.atlas;
    const gpx = this.px;
    const levelIds = GROUND_GLYPHS.map((c, i) => a.sprite(a.charId(c), a.colorId(GROUND_COLORS[i]), gpx, 0));
    const tuftIds = TUFT_GLYPHS.map((c, i) => a.sprite(a.charId(c), a.colorId(TUFT_COLORS[i % TUFT_COLORS.length]), gpx, 0));
    const depthOut = grid.groundDepth;
    const drawn = this.groundDrawn;
    // World angle = the tree's own angle + rotY (see Camera.project), so look up angle - rotY.
    const turn = (cam.rotY / (Math.PI * 2)) * GROUND_TEX_ANGLES;
    const n = this.groundCells.length;
    for (let k = 0; k < n; k++) {
      const i = this.groundCells[k];
      let qa = Math.floor(this.groundAngle[k] - turn) % GROUND_TEX_ANGLES;
      if (qa < 0) qa += GROUND_TEX_ANGLES;
      const q = this.groundRing[k] * GROUND_TEX_ANGLES + qa;
      const r01 = this.groundR01[k];
      let id = -1;
      const v = this.groundTexV[q];
      const level = groundLevel(v < 0 ? v : Math.max(0, v - this.groundShade[k]), this.groundTexPebble[q] === 1, r01, front, crests);
      if (level >= 0) {
        let tuft = this.groundTexTuft[q];
        if (tuft >= 0 && t < 1 && grassGrowth(t, r01) < 0.5) tuft = -1;
        id = tuft >= 0 ? tuftIds[tuft] : levelIds[level];
      }
      if (id === drawn[i]) continue;
      drawn[i] = id;
      depthOut[i] = id >= 0 ? this.groundDepthAll[k] : Infinity;
      this.groundPending[this.groundPendingN] = i;
      this.groundPendingId[this.groundPendingN++] = id;
    }
  }

  /**
   * Brings the ground layer up to date once the grid knows what stands in front. A ground cell
   * under a glyph is left empty (a glyph is bigger than its cell, so the ground must not show
   * between glyphs), and marked stale: it is drawn again on the first frame it shows. Only cells
   * that changed or were just covered cost a draw, instead of clearing every covered cell and
   * redrawing every changed one each frame.
   */
  private flushGround(): void {
    const g = this.gctx;
    const a = this.atlas;
    const { cols, cw, ch, overGround, used } = this.grid;
    const dcw = cw * this.dpr;
    const dch = ch * this.dpr;
    const drawn = this.groundDrawn;
    if (this.groundShown > 0.01) {
      for (let k = 0; k < this.grid.n; k++) {
        const i = used[k];
        if (!overGround[i] || drawn[i] === GROUND_STALE) continue;
        drawn[i] = GROUND_STALE;
        const col = i % cols;
        g.clearRect(col * dcw, ((i - col) / cols) * dch, dcw + 1, dch + 1);
      }
    }
    const n = this.groundPendingN;
    this.groundPendingN = 0;
    if (n === 0) return;
    const img = a.source();
    for (let k = 0; k < n; k++) {
      const i = this.groundPending[k];
      if (overGround[i]) continue;
      const id = this.groundPendingId[k];
      const col = i % cols;
      const row = (i - col) / cols;
      const x0 = col * dcw;
      const y0 = row * dch;
      g.clearRect(x0, y0, dcw, dch);
      if (id < 0) continue;
      // Draw the sprite cut to the cell, centered (the glyph's ends may be trimmed).
      const w = Math.min(a.sw[id], dcw);
      const h = Math.min(a.sh[id], dch);
      const sx = a.sx[id] + (a.sw[id] - w) / 2;
      const sy = a.sy[id] + (a.sh[id] - h) / 2;
      g.drawImage(img, sx, sy, w, h, x0 + (dcw - w) / 2, y0 + (dch - h) / 2, w, h);
    }
  }

  /** Cell of the tree's foot. */
  private footCell(): [number, number] {
    this.cam.project(0, TREE_BASE_Y, 0, false);
    return [Math.floor(this.cam.sx / this.grid.cw), Math.floor(this.cam.sy / this.grid.ch)];
  }

  /** The drop: a bright head with a trail of '|' falling onto the tree's foot, then a splash. */
  private plotDrop(progress: Readonly<SceneProgress>): void {
    const t = progress.sprout;
    if (t <= 0 || t >= DROP_END + 0.16 || progress.ground < 0.01) return;
    const grid = this.grid;
    const a = this.atlas;
    const [col, groundRow] = this.footCell();
    const head = a.colorId(DROP_COLORS[0]);
    const trail = a.colorId(DROP_COLORS[1]);
    if (t < DROP_END) {
      const row = Math.round(dropFall(t) * groundRow);
      grid.plot(col, row, 1, a.charId('@'), head, 1, 2, KIND_OTHER);
      grid.plot(col - 1, row, 1, a.charId('('), trail, 0.75, 1, KIND_OTHER);
      grid.plot(col + 1, row, 1, a.charId(')'), trail, 0.75, 1, KIND_OTHER);
      grid.plot(col, row - 1, 1, a.charId('^'), head, 0.85, 1, KIND_OTHER);
      // A long thin streak back up to the top of the window.
      for (let k = 2; k <= row; k++) {
        const fade = 1 - k / (row + 1);
        grid.plot(col, row - k, 1, a.charId(k < 6 ? '|' : ':'), trail, 0.15 + 0.6 * fade * fade, k < 6 ? 1 : 0, KIND_OTHER);
      }
      return;
    }
    // Splash: droplets thrown up and out, falling back.
    const tau = (t - DROP_END) * SPROUT_SECONDS;
    const fade = 1 - smoothstep(0, 0.16, t - DROP_END);
    const x0 = (col + 0.5) * grid.cw;
    const y0 = (groundRow + 0.5) * grid.ch;
    for (let i = 0; i < 12; i++) {
      const ang = Math.PI * (0.1 + 0.8 * (i / 11));
      const v = this.height * (0.16 + 0.07 * ((i * 7) % 3));
      const x = x0 + Math.cos(ang) * v * tau * 0.9;
      const y = Math.min(y0, y0 - Math.sin(ang) * v * tau + 0.9 * this.height * tau * tau);
      grid.plotAt(x, y, 1, a.charId(i % 3 === 0 ? "'" : '.'), trail, 0.9 * fade, 1, KIND_OTHER);
    }
  }

  private plotSprout(progress: Readonly<SceneProgress>): void {
    const grow = sproutGrowth(progress.sprout);
    const alpha = progress.ground * (1 - smoothstep(0, 0.14, progress.growth));
    if (grow <= 0.01 || alpha <= 0.01) return;
    const grid = this.grid;
    const a = this.atlas;
    const [col, groundRow] = this.footCell();
    const n = SPROUT_ART.length;
    const shown = Math.min(n, Math.ceil(grow * n));
    for (let k = 0; k < shown; k++) {
      // k counts rows from the stem up.
      const art = SPROUT_ART[n - 1 - k];
      const row = groundRow - 1 - k;
      const color = k === 0 ? a.colorId(SPROUT_STEM_COLOR) : a.colorId(SPROUT_COLORS[Math.min(SPROUT_COLORS.length - 1, n - 1 - k)]);
      const start = col - Math.floor(art.length / 2);
      for (let j = 0; j < art.length; j++) {
        grid.plot(start + j, row, 2, a.charId(art[j]), color, alpha, 1, KIND_OTHER);
      }
    }
  }

  // ---------- Step 2: baubles, sweep ----------

  private plotOrnaments(progress: Readonly<SceneProgress>): void {
    if (progress.tree < 0.01 || progress.growth <= 0) return;
    const grid = this.grid;
    const a = this.atlas;
    const dark = a.colorId(ORNAMENT_COLOR);
    const light = a.colorId(ORNAMENT_LIGHT);
    for (const o of this.ornaments) {
      const pop = ornamentReveal(progress.growth, (o.y - TREE_BASE_Y) / TREE_HEIGHT);
      if (pop <= 0.01) continue;
      if (!this.cam.project(o.x, o.y, o.z, true)) continue;
      const col = Math.floor(this.cam.sx / grid.cw);
      const row = Math.floor(this.cam.sy / grid.ch);
      const depth = this.cam.depth - 7;
      const alpha = Math.min(1, pop) * progress.tree;
      if (pop < 0.6) {
        grid.plot(col, row, depth, a.charId('o'), dark, alpha, 1, KIND_OTHER);
        continue;
      }
      // A ball of 2 x 2 cells (cells are taller than wide), lit on its upper left.
      if (!grid.plot(col, row, depth, a.charId('@'), light, alpha, 1, KIND_OTHER)) continue;
      grid.plot(col + 1, row, depth, a.charId('@'), dark, alpha, 1, KIND_OTHER);
      if (pop > 0.85) {
        grid.plot(col, row + 1, depth, a.charId('@'), dark, alpha, 1, KIND_OTHER);
        grid.plot(col + 1, row + 1, depth, a.charId('@'), dark, alpha * 0.85, 1, KIND_OTHER);
      }
    }
  }

  /** The pastel ring that climbs the tree while the foliage forms under it, with rising sparks. */
  private plotSweep(progress: Readonly<SceneProgress>): void {
    const glow = sweepGlow(progress.growth) * progress.tree;
    if (glow <= 0.01) return;
    const grid = this.grid;
    const cam = this.cam;
    const a = this.atlas;
    const shape = this.shape;
    const y = TREE_BASE_Y + Math.min(1, sweepHeight(progress.growth)) * TREE_HEIGHT;
    // A soft pastel ring just outside the foliage. Angles here are in the view; the ring leans a
    // little toward the viewer (back raised, front lowered) so it reads as an ellipse seen from
    // above, as in the video, even near the eye's height. The foliage radius is sampled at a few
    // angles and interpolated: radiusAt() is costly.
    const SAMPLES = 24;
    const radii = this.ringRadii;
    for (let q = 0; q < SAMPLES; q++) {
      const ang = (q / SAMPLES) * Math.PI * 2;
      radii[q] = Math.max(shape.radiusAt(y, ang - cam.rotY) * 1.14, 0.18 * TREE_MAX_RADIUS) + 4;
    }
    const ringR = (ang: number) => {
      const f = (ang / (Math.PI * 2)) * SAMPLES;
      const q = Math.floor(f);
      const t = f - q;
      return radii[q % SAMPLES] * (1 - t) + radii[(q + 1) % SAMPLES] * t;
    };
    const LEAN = 0.22;
    const colors = SWEEP_PALETTE.map((c) => a.colorId(c));
    const bar = a.charId('=');
    const full = a.charId('@');
    const dots = a.charId(':');
    const rowWorld = grid.ch / cam.unitPx;
    const rMax = ringR(0);
    const n = Math.max(32, Math.ceil(((2 * Math.PI * rMax * cam.unitPx) / grid.cw) * 1.4));
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const r = ringR(ang);
      const color = colors[Math.floor((ang / (Math.PI * 2)) * 8 + this.elapsed) % colors.length];
      for (let k = -1; k <= 1; k++) {
        const z = Math.sin(ang) * r;
        if (!cam.project(Math.cos(ang) * r, y + k * rowWorld * 0.9 - LEAN * z, z, false)) continue;
        const front = cam.front > 0;
        const edge = k !== 0;
        const char = front ? (edge ? bar : full) : dots;
        const al = glow * (front ? (edge ? 0.6 : 0.95) : edge ? 0.25 : 0.4);
        grid.plotAt(cam.sx, cam.sy, cam.depth, char, color, al, 0, KIND_OTHER);
      }
    }
    // A few sparks rise from the ring toward where the star will sit.
    const spark = a.colorId(SPARK_COLOR);
    const climb = TREE_TOP_Y + 0.04 * TREE_HEIGHT - y;
    for (let i = 0; i < this.sparks.length; i += 2) {
      const s = this.sparks[i];
      const life = (this.elapsed * s.speed + s.phase) % 1;
      const sy = y + rowWorld + life * climb * 0.6;
      const spread = (1 - life) * 0.14 * TREE_MAX_RADIUS * s.reach;
      const ang = s.angle + this.elapsed * 0.6;
      if (!cam.project(Math.cos(ang) * spread, sy, Math.sin(ang) * spread, true)) continue;
      grid.plotAt(cam.sx, cam.sy, cam.depth, a.charId(life < 0.4 ? ':' : '.'), spark, glow * 0.6 * (1 - life), 0, KIND_OTHER);
    }
  }

  // ---------- Step 3 ----------

  /** The star on the tip, in glyphs: a bright core and dotted rays, longer while it flashes. */
  private plotTopStar(progress: Readonly<SceneProgress>): void {
    const tip = this.shape.tip();
    if (!this.cam.project(tip.x, TREE_TOP_Y + 6, tip.z, true)) return;
    const grid = this.grid;
    const a = this.atlas;
    const c0 = Math.floor(this.cam.sx / grid.cw);
    const r0 = Math.floor(this.cam.sy / grid.ch);
    const appear = smoothstep(0, 1, progress.star);
    const flash = progress.starFlash;
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.2);
    const core = a.colorId(flash > 0.3 ? '#FFFFFF' : STAR_CORE);
    const ray = a.colorId(STAR_RAY);
    const dim = a.colorId(STAR_DIM);
    const put = (dc: number, dr: number, c: string, color: number, alpha: number, glow: number) =>
      grid.plot(c0 + dc, r0 + dr, 0, a.charId(c), color, alpha * appear, glow, KIND_OTHER);

    // Core.
    put(-1, -1, '*', core, 0.9, 1);
    put(0, -1, '@', core, 1, 1);
    put(1, -1, '*', core, 0.9, 1);
    for (let dc = -2; dc <= 2; dc++) put(dc, 0, Math.abs(dc) === 2 ? '#' : '@', core, 1, dc === 0 ? 2 : 1);
    put(-1, 1, '*', core, 0.9, 1);
    put(0, 1, '@', core, 1, 1);
    put(1, 1, '*', core, 0.9, 1);

    // Rays: rows are taller than columns, so horizontal rays get more cells.
    const grow = appear * (1 + 0.9 * flash);
    const up = Math.round((6 + pulse) * grow);
    const down = Math.round(3 * grow);
    const side = Math.round((10 + 2 * pulse) * grow);
    for (let k = 2; k <= up + 1; k++) put(0, -k, '|', ray, 1 - (k - 2) / (up + 1), 1);
    for (let k = 2; k <= down + 1; k++) put(0, k, '|', ray, 0.8 - (k - 2) / (down + 2), 1);
    for (let k = 3; k <= side + 2; k++) {
      const fade = 1 - (k - 3) / (side + 1);
      const c = k % 2 === 0 ? '-' : k > side - 1 ? '.' : '-';
      put(k, 0, c, ray, fade, 1);
      put(-k, 0, c, ray, fade, 1);
    }
    const diag = Math.round(2 * grow);
    for (let k = 1; k <= diag; k++) {
      const alpha = 0.85 - 0.25 * k;
      put(1 + k, -1 - k, '/', dim, alpha, 1);
      put(-1 - k, -1 - k, '\\', dim, alpha, 1);
      put(1 + k, 1 + k, '\\', dim, alpha, 1);
      put(-1 - k, 1 + k, '/', dim, alpha, 1);
    }
    // A few glints around it.
    for (let i = 0; i < 6; i++) {
      const tw = Math.sin(this.elapsed * (1.3 + i * 0.4) + i * 2.1);
      if (tw < 0.2) continue;
      const ang = i * 1.047 + 0.5;
      put(Math.round(Math.cos(ang) * 6 * grow), Math.round(Math.sin(ang) * 3.2 * grow), ':', dim, tw * 0.8, 0);
    }
  }

  // ---------- Step 4 ----------

  /** The light string: colored bulbs winding down from the star, hidden where it passes behind. */
  /** Decorations appear one by one as the head of the string of lights winds past them. */
  /** Lays a thin glyph over a cell, unless something nearer is there; see overCells. */
  private overlay(col: number, row: number, depth: number, char: number, color: number, alpha: number, glow: number, top = false): boolean {
    const grid = this.grid;
    if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows || alpha <= 0.01) return false;
    const i = row * grid.cols + col;
    if (!top && depth >= grid.depth[i]) return false;
    this.overCells.push(i);
    this.overChars.push(char);
    this.overColors.push(color);
    this.overAlphas.push(Math.min(1, alpha));
    this.overGlows.push(glow);
    this.overTop.push(top);
    return true;
  }

  private plotDecorations(progress: Readonly<SceneProgress>): void {
    const shown = progress.lights;
    if (shown <= 0.002 || progress.tree < 0.01) return;
    const grid = this.grid;
    const a = this.atlas;
    const headY = lightStringPoint(this.shape, Math.min(1, shown)).y;
    const ball = a.charId('@');
    for (let i = 0; i < this.decorations.length; i++) {
      const o = this.decorations[i];
      const pop = Math.min(1, (o.y - headY) / (0.04 * TREE_HEIGHT) + (shown >= 1 ? 1 : 0));
      if (pop <= 0.05) continue;
      if (!this.cam.project(o.x, o.y, o.z, true)) continue;
      const col = Math.floor(this.cam.sx / grid.cw);
      const row = Math.floor(this.cam.sy / grid.ch);
      const depth = this.cam.depth - 7;
      const alpha = Math.min(1, pop) * progress.tree;
      const kind = i % DECORATION_COLORS.length;
      const [darkHex, litHex] = DECORATION_COLORS[kind];
      const dark = a.colorId(darkHex);
      const lit = a.colorId(litHex);
      if (kind === DECORATION_COLORS.length - 1) {
        // A small star: a bright '*' with short twinkling arms, laid over the foliage.
        const tw = 0.75 + 0.25 * Math.sin(this.elapsed * 3 + i * 1.3);
        if (!this.overlay(col, row, depth, a.charId('*'), lit, alpha * tw, 1)) continue;
        this.overlay(col - 1, row, depth, a.charId('-'), dark, alpha * tw * 0.8, 0);
        this.overlay(col + 1, row, depth, a.charId('-'), dark, alpha * tw * 0.8, 0);
        this.overlay(col, row - 1, depth, a.charId('|'), dark, alpha * tw * 0.7, 0);
        this.overlay(col, row + 1, depth, a.charId('|'), dark, alpha * tw * 0.7, 0);
        continue;
      }
      // A ball 3 cells wide and 2 high, lit on its upper left, with a cap on top.
      if (!grid.plot(col, row, depth, ball, lit, alpha, 1, KIND_OTHER)) continue;
      grid.plot(col + 1, row, depth, ball, lit, alpha, 0, KIND_OTHER);
      grid.plot(col + 2, row, depth, ball, dark, alpha, 0, KIND_OTHER);
      this.overlay(col + 1, row - 1, depth, a.charId('^'), lit, alpha * 0.8, 0);
      if (pop > 0.6) {
        for (let dc = 0; dc < 3; dc++) grid.plot(col + dc, row + 1, depth, ball, dark, alpha * (dc === 2 ? 0.8 : 1), 0, KIND_OTHER);
      }
    }
  }

  private plotLights(progress: Readonly<SceneProgress>): void {
    const shown = progress.lights;
    if (shown <= 0.002 || progress.tree < 0.01) return;
    const grid = this.grid;
    const cam = this.cam;
    const a = this.atlas;
    const colors = LIGHT_PALETTE.map((c) => a.colorId(c));
    const bulb = a.charId('@');
    const wireChar = a.charId('=');
    const sparkle = a.charId('*');
    const sparkleColor = a.colorId('#FFF6DC');
    const n = Math.ceil(((LIGHT_TURNS * 2 * Math.PI * 0.55 * TREE_MAX_RADIUS * cam.unitPx) / grid.cw) * 1.3);
    if (this.lightPoints.length !== n + 1) {
      this.lightPoints = Array.from({ length: n + 1 }, (_, k) => lightStringPoint(this.shape, k / n));
    }
    const last = Math.floor(shown * n);
    const bulbs = Math.floor(LIGHT_TURNS * BULBS_PER_TURN);
    // The wire: one row of '=' laid over the foliage, each stretch in the color of the bulb it
    // leads from; hidden where the tree is in front of it.
    let prev = -1;
    for (let k = 0; k <= last; k++) {
      const p = this.lightPoints[k];
      if (!cam.project(p.x, p.y, p.z, true)) continue;
      const col = Math.floor(cam.sx / grid.cw);
      const row = Math.floor(cam.sy / grid.ch);
      if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) continue;
      const i = row * grid.cols + col;
      if (i === prev) continue;
      prev = i;
      const seg = Math.floor((k / n) * bulbs - 0.5);
      // A soft halo in its own color keeps the wire from sinking into the foliage.
      this.overlay(col, row, cam.depth - 3, wireChar, colors[(((seg % colors.length) + colors.length) % colors.length)], 1, 1);
    }
    // Bulbs: two bright '@' each with a soft glow, evenly spaced on the wire.
    const shownBulbs = Math.floor(shown * bulbs + 0.5);
    for (let b = 0; b < shownBulbs; b++) {
      const k = Math.min(n, Math.round(((b + 0.5) / bulbs) * n));
      const p = this.lightPoints[k];
      if (!cam.project(p.x, p.y, p.z, true)) continue;
      // Soft, steady bulbs; now and then one of them twinkles. From step 7 (sky) every bulb
      // also swells and dims out of phase with its neighbors, and twinkles far more often.
      const sp = progress.sky;
      const twinkle = Math.sin(this.elapsed * 1.3 + b * 2.71) > 0.95 - 0.3 * sp;
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.2 + b * 2.39);
      const bulbAlpha = 1 - 0.45 * sp * (1 - pulse);
      const bulbGlow = sp > 0.5 && pulse > 0.75 ? 3 : 2;
      const color = colors[b % colors.length];
      const c0 = Math.floor(cam.sx / grid.cw);
      const r0 = Math.floor(cam.sy / grid.ch);
      // Two cells wide: about as wide as a row is tall, so the bulb reads as a round light.
      grid.plot(c0, r0, cam.depth - 5, bulb, color, bulbAlpha, bulbGlow, KIND_OTHER);
      grid.plot(c0 + 1, r0, cam.depth - 5, bulb, color, bulbAlpha, bulbGlow, KIND_OTHER);
      // A twinkle: a small warm-white '*' over the bulb.
      if (twinkle) this.overlay(c0, r0, cam.depth - 6, sparkle, sparkleColor, 1, 1, true);
    }
    // The head of the string, while it is still winding down: a small sparkle.
    if (shown < 1) {
      const p = lightStringPoint(this.shape, shown);
      if (!cam.project(p.x, p.y, p.z, true) || cam.front < -0.3 * TREE_MAX_RADIUS) return;
      const c0 = Math.floor(cam.sx / grid.cw);
      const r0 = Math.floor(cam.sy / grid.ch);
      const hot = a.colorId('#F2E3B0');
      const put = (dc: number, dr: number, c: string, alpha: number, glow: number) =>
        this.overlay(c0 + dc, r0 + dr, 0, a.charId(c), hot, alpha, glow, true);
      put(0, 0, '*', 0.95, 1);
      for (const d of [1, 2, 3]) {
        put(d, 0, d === 3 ? '.' : '-', 1 - d * 0.25, 1);
        put(-d, 0, d === 3 ? '.' : '-', 1 - d * 0.25, 1);
      }
      put(0, -1, '|', 0.8, 1);
      put(0, 1, '|', 0.8, 1);
    }
  }

  // ---------- Step 5: gift boxes ----------

  /**
   * Gift boxes standing round the foot, turning with the tree. Each box drops in after the one
   * before, bounces and settles. Returns the glyph samples written.
   */
  private plotGifts(presence: number, seconds: number): number {
    if (presence < 0.01) return 0;
    const cosR = Math.cos(this.cam.rotY);
    const sinR = Math.sin(this.cam.rotY);
    let written = 0;
    for (let i = 0; i < this.gifts.length; i++) {
      const g = this.gifts[i];
      const age = giftAge(seconds, g.order);
      if (age <= 0) continue;
      written += this.plotBox(i, TREE_BASE_Y + giftLift(age) * g.h, giftAlpha(age) * presence, cosR, sinR);
    }
    return written;
  }

  /**
   * One box with its floor at height y0: the top and the sides that face the camera, each sampled
   * about twice per cell between its four projected corners. The top is always the brightest
   * face; the sides take the tree's light (left lit, right in shade), and the glyph changes with
   * the brightness. A ribbon crosses the top and runs down the middle of each side; a bow sits on top.
   */
  private plotBox(index: number, y0: number, alpha: number, cosR: number, sinR: number): number {
    const g = this.gifts[index];
    const cam = this.cam;
    const grid = this.grid;
    const a = this.atlas;
    const [boxHex, ribbonHex] = this.giftShades[index];
    const boxIds = boxHex.map((c) => a.colorId(c));
    const ribbonIds = ribbonHex.map((c) => a.colorId(c));
    const glyphIds = GIFT_GLYPHS.map((c) => a.charId(c));
    const cy = Math.cos(g.yaw);
    const sy = Math.sin(g.yaw);
    const hw = g.w / 2;
    const hd = g.d / 2;
    const y1 = y0 + g.h;
    // Ribbon half width, as a fraction of each half side.
    const rib = Math.max(1.6, 0.1 * Math.min(g.w, g.d));
    const ribU = rib / hw;
    const ribV = rib / hd;
    // View position of a local point (u, v in -1..1 across width and depth).
    const viewX = (u: number, v: number) => {
      const tx = g.x + u * hw * cy - v * hd * sy;
      const tz = g.z + u * hw * sy + v * hd * cy;
      return [tx * cosR - tz * sinR, tx * sinR + tz * cosR];
    };
    const camY = CAM_DIST * Math.sin(TILT);
    const camZ = CAM_DIST * Math.cos(TILT);
    const [lx, , lz] = LIGHT;
    let written = 0;

    // A face: corner (s, t) = (0, 0), (1, 0), (0, 1), (1, 1) as view points; returns false if hidden.
    const px = new Float32Array(4);
    const py = new Float32Array(4);
    const pd = new Float32Array(4);
    const face = (pts: number[][], light: number, ribbon: (s: number, t: number) => boolean, side = false) => {
      for (let k = 0; k < 4; k++) {
        if (!cam.projectView(pts[k][0], pts[k][1], pts[k][2])) return;
        px[k] = cam.sx;
        py[k] = cam.sy;
        pd[k] = cam.depth;
      }
      const ns = Math.max(2, Math.ceil(Math.max(Math.abs(px[1] - px[0]) / grid.cw, Math.abs(py[1] - py[0]) / grid.ch) * 2) + 1);
      const nt = Math.max(2, Math.ceil(Math.max(Math.abs(px[2] - px[0]) / grid.cw, Math.abs(py[2] - py[0]) / grid.ch) * 2) + 1);
      for (let j = 0; j <= nt; j++) {
        const t = j / nt;
        for (let i = 0; i <= ns; i++) {
          const s = i / ns;
          const w0 = (1 - s) * (1 - t);
          const w1 = s * (1 - t);
          const w2 = (1 - s) * t;
          const w3 = s * t;
          const x = px[0] * w0 + px[1] * w1 + px[2] * w2 + px[3] * w3;
          const yy = py[0] * w0 + py[1] * w1 + py[2] * w2 + py[3] * w3;
          const col = Math.floor(x / grid.cw);
          const row = Math.floor(yy / grid.ch);
          // A side's top row catches the light where it meets the top, and its corners fall off a
          // little: that crisp outline is what makes the box read as a box. A very faint grain
          // keeps a face from being one flat pattern without turning into speckle.
          let edge = 0;
          if (side) {
            // About two samples per cell: the first two rows / columns make up the edge cell.
            if (j <= 1) edge += GIFT_EDGE_LIGHT;
            else if (j >= nt - 1) edge -= GIFT_CORNER_DARK;
            if (i <= 1 || i >= ns - 1) edge -= GIFT_CORNER_DARK;
          }
          const level = Math.min(0.999, Math.max(0, light + edge + 0.04 * (hash01(col, row, 41 + index) - 0.5)));
          const k = Math.floor(level * GIFT_SHADES);
          const onRibbon = ribbon(s, t);
          const ids = onRibbon ? ribbonIds : boxIds;
          const depth = pd[0] * w0 + pd[1] * w1 + pd[2] * w2 + pd[3] * w3;
          if (grid.plot(col, row, depth, glyphIds[Math.min(GIFT_GLYPHS.length - 1, k + (onRibbon ? 1 : 0))], ids[k], alpha, 0, KIND_OTHER)) written++;
        }
      }
    };

    // Top: corners (-1,-1), (1,-1), (-1,1), (1,1) in (u, v).
    const c00 = viewX(-1, -1);
    const c10 = viewX(1, -1);
    const c01 = viewX(-1, 1);
    const c11 = viewX(1, 1);
    face(
      [
        [c00[0], y1, c00[1]],
        [c10[0], y1, c10[1]],
        [c01[0], y1, c01[1]],
        [c11[0], y1, c11[1]],
      ],
      GIFT_TOP_LIGHT,
      (s, t) => Math.abs(2 * s - 1) < ribU || Math.abs(2 * t - 1) < ribV,
    );
    // Sides: +u, -u (spanning v), +v, -v (spanning u). Drawn only when facing the camera.
    const sides: Array<[number, number, number[], number[], boolean]> = [
      [1, 0, c10, c11, false],
      [-1, 0, c00, c01, false],
      [0, 1, c01, c11, true],
      [0, -1, c00, c10, true],
    ];
    for (const [nu, nv, e0, e1, alongU] of sides) {
      // Outward normal in the view.
      const tnx = nu * cy - nv * sy;
      const tnz = nu * sy + nv * cy;
      const nx = tnx * cosR - tnz * sinR;
      const nz = tnx * sinR + tnz * cosR;
      const mx = (e0[0] + e1[0]) / 2;
      const mz = (e0[1] + e1[1]) / 2;
      if (nx * (0 - mx) + nz * (camZ - mz) + 0 * camY <= 0) continue;
      const lit = Math.max(0, nx * lx + nz * lz);
      const light = GIFT_SIDE_DARK + (GIFT_SIDE_LIT - GIFT_SIDE_DARK) * lit;
      const ribW = alongU ? ribU : ribV;
      face(
        [
          [e0[0], y1, e0[1]],
          [e1[0], y1, e1[1]],
          [e0[0], y0, e0[1]],
          [e1[0], y0, e1[1]],
        ],
        light,
        (s) => Math.abs(2 * s - 1) < ribW,
        true,
      );
    }

    // The bow: loops and a knot just above the middle of the top.
    if (cam.project(g.x, y1 + 1.5, g.z, true)) {
      const c0 = Math.floor(cam.sx / grid.cw);
      const r0 = Math.floor(cam.sy / grid.ch) - 1;
      const lit = ribbonIds[GIFT_SHADES - 1];
      const mid = ribbonIds[GIFT_SHADES - 2];
      const bow = Math.min(g.w, g.d) > 20 ? '((@))' : '(@)';
      const half = (bow.length - 1) / 2;
      for (let k = 0; k < bow.length; k++) {
        const ch = bow[k];
        if (grid.plot(c0 - half + k, r0, cam.depth - 2, a.charId(ch), ch === '@' ? lit : mid, alpha, ch === '@' ? 1 : 0, KIND_OTHER)) written++;
      }
    }
    return written;
  }

  // ---------- Step 6: aurora ----------

  /** The aurora curtain over the upper sky, under everything in the glyph layer. */
  private drawAurora(strength: number): void {
    if (strength < 0.005) return;
    // Cells made bigger by the automatic quality: a coarser curtain, repainted every other frame.
    const low = this.cellScale > 1.2;
    this.aurora.resize(this.width, this.height, low ? AURORA_DIV_LOW : AURORA_DIV);
    if (!low || strength < 1 || (this.auroraTick++ & 1) === 0) this.aurora.paint(this.elapsed, strength);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.aurora.canvas, 0, 0, this.canvas.width, this.canvas.height * AURORA_BOTTOM);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Small twinkling glyphs in the curtain; set behind the stars, which keep their cells. */
  private plotAuroraSparkles(strength: number): void {
    if (strength < 0.02) return;
    const grid = this.grid;
    const a = this.atlas;
    const n = this.cellScale > 1.2 ? this.auroraSparkles.length >> 1 : this.auroraSparkles.length;
    const t = this.elapsed;
    for (let i = 0; i < n; i++) {
      const sp = this.auroraSparkles[i];
      const band = AURORA_BANDS[sp.band];
      const y = bandEdge(band, sp.x, t) - sp.u * band.height;
      const m = auroraMask(sp.x, y, this.aurora.clears) * bandEnvelope(band, sp.x);
      if (m < 0.15) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * sp.speed + sp.phase);
      if (tw < 0.3) continue;
      const char = tw > 0.93 ? '+' : tw > 0.65 ? ':' : '.';
      grid.plotAt(sp.x * this.width, y * this.height, SKY_DEPTH + 5, a.charId(char), a.colorId(this.sparkleColors[i]), strength * m * (0.3 + 0.6 * tw), 0, KIND_OTHER);
    }
  }

  // ---------- Step 7: constellation lines and shooting stars ----------

  /** True when nothing nearer than the sky stars (tree, moon, ground...) holds the cell at (x, y) CSS px. */
  private skyClear(x: number, y: number): boolean {
    const grid = this.grid;
    const col = Math.floor(x / grid.cw);
    const row = Math.floor(y / grid.ch);
    if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return false;
    return grid.depth[row * grid.cols + col] >= SKY_DEPTH;
  }

  /**
   * Adds the stretch from (x0, y0) to (x1, y1), CSS px, to the current path of the glyph layer,
   * skipping the pieces where something in the grid is in front of the sky.
   */
  private skyPath(x0: number, y0: number, x1: number, y1: number): void {
    const l = this.lctx;
    const d = this.dpr;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / this.grid.cw));
    let drawing = false;
    for (let k = 0; k < steps; k++) {
      const a = k / steps;
      const b = (k + 1) / steps;
      const ok = this.skyClear(x0 + (x1 - x0) * (a + b) * 0.5, y0 + (y1 - y0) * (a + b) * 0.5);
      if (!ok) {
        drawing = false;
        continue;
      }
      if (!drawing) l.moveTo((x0 + (x1 - x0) * a) * d, (y0 + (y1 - y0) * a) * d);
      l.lineTo((x0 + (x1 - x0) * b) * d, (y0 + (y1 - y0) * b) * d);
      drawing = true;
    }
  }

  /**
   * Each figure's lines run one after another (the figures together), then stay; from step 7 a shooting star crosses the upper
   * sky now and then. Both are thin strokes on the glyph layer (the bloom gives them a halo) and
   * both are hidden wherever the tree or the moon stands in front.
   */
  private drawSkyLines(progress: Readonly<SceneProgress>): void {
    if (progress.sky < 0.01 || progress.skyTime <= 0) return;
    const l = this.lctx;
    const d = this.dpr;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.lineCap = 'round';
    l.strokeStyle = LINE_COLOR;
    l.beginPath();
    const gap = this.grid.ch * 1.1;
    for (const fig of this.figures) {
      const lines = fig.c.lines;
      for (let i = 0; i < lines.length; i++) {
        const f = constellationLine(progress.skyTime, i, lines.length);
        if (f <= 0) continue;
        const [ia, ib] = lines[i];
        const A = fig.px[ia];
        const B = fig.px[ib];
        const len = Math.hypot(B.x - A.x, B.y - A.y);
        // Stop short of both stars so the line does not run over them.
        const ux = (B.x - A.x) / len;
        const uy = (B.y - A.y) / len;
        const g = Math.min(gap, 0.3 * len);
        const run = Math.max(0, len - 2 * g) * f;
        const sx = A.x + ux * g;
        const sy = A.y + uy * g;
        this.skyPath(sx, sy, sx + ux * run, sy + uy * run);
      }
    }
    const level = smoothstep(0, 1, progress.sky);
    l.globalAlpha = 0.14 * level;
    l.lineWidth = 3.4 * d;
    l.stroke();
    l.globalAlpha = LINE_ALPHA * level;
    l.lineWidth = Math.max(1, 0.9 * d);
    l.stroke();
    l.globalAlpha = 1;

    // The shooting star, only while step 7 holds (never after a reset).
    const hit = progress.sky >= 1 ? meteorAt(progress.skyTime) : null;
    if (!hit) return;
    const { meteor: m, age } = hit;
    const W = this.width;
    const H = this.height;
    const dx = m.dir * Math.cos(m.angle);
    const dy = Math.sin(m.angle);
    const x0 = m.x * W;
    const y0 = m.y * H;
    const floor = METEOR_FLOOR * H;
    const travel = Math.max(60, Math.min(0.32 * W, (floor - 0.06 * H - y0) / dy));
    const hx = x0 + dx * travel * age;
    const hy = y0 + dy * travel * age;
    const fade = smoothstep(0, 0.12, age) * (1 - smoothstep(0.75, 1, age));
    const tail = m.tail * Math.min(1, age * 4);
    const pieces = Math.max(4, Math.ceil(tail / 3));
    l.strokeStyle = METEOR_HEAD;
    for (let k = 0; k < pieces; k++) {
      const u0 = k / pieces;
      const u1 = (k + 1) / pieces;
      const ax = hx - dx * tail * u0;
      const ay = hy - dy * tail * u0;
      const bx = hx - dx * tail * u1;
      const by = hy - dy * tail * u1;
      if (ay > floor || !this.skyClear((ax + bx) / 2, (ay + by) / 2)) continue;
      l.globalAlpha = fade * 0.85 * Math.pow(1 - u0, 1.6);
      l.lineWidth = Math.max(1, 1.7 * d * (1 - 0.6 * u0));
      l.beginPath();
      l.moveTo(ax * d, ay * d);
      l.lineTo(bx * d, by * d);
      l.stroke();
    }
    if (hy <= floor && this.skyClear(hx, hy)) {
      const a = this.atlas;
      const id = a.sprite(a.charId('*'), a.colorId(METEOR_HEAD), this.px, 1);
      if (id >= 0) {
        const img = a.source();
        l.globalAlpha = fade;
        l.drawImage(img, a.sx[id], a.sy[id], a.sw[id], a.sh[id], hx * d - a.sw[id] / 2, hy * d - a.sh[id] / 2, a.sw[id], a.sh[id]);
      }
    }
    l.globalAlpha = 1;
  }

  // ---------- (+) Sprinkled snow, spin sparkles ----------

  /** Sprinkled snow in front of everything: tiny glyphs that sway and glitter as they fall. */
  private drawSprinkle(): void {
    const list = this.snowSystem.sprinkle;
    if (list.length === 0) return;
    const a = this.atlas;
    const ctx = this.ctx;
    const d = this.dpr;
    const k = Math.max(0.8, this.height / 720);
    const ids: number[] = [];
    for (let g = 0; g < SPRINKLE_GLYPHS.length; g++) {
      for (let c = 0; c < SPRINKLE_COLORS.length; c++) {
        ids.push(a.sprite(a.charId(SPRINKLE_GLYPHS[g]), a.colorId(SPRINKLE_COLORS[c]), glyphPx((5.5 + 1.5 * g) * k * d), g >= 1 ? 1 : 0));
      }
    }
    const img = a.source();
    const t = this.elapsed;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const f of list) {
      const id = ids[f.glyph * SPRINKLE_COLORS.length + f.color];
      if (id < 0) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * f.twinkle + f.phase);
      const bottom = Math.min(1, Math.max(0, (this.height - f.y) / 60));
      const alpha = (0.55 + 0.45 * tw * tw) * bottom;
      if (alpha <= 0.02) continue;
      ctx.globalAlpha = alpha;
      const x = (f.x + Math.sin(t * f.swaySpeed + f.phase) * f.sway) * d;
      const w = a.sw[id];
      const h = a.sh[id];
      ctx.drawImage(img, a.sx[id], a.sy[id], w, h, x - w / 2, f.y * d - h / 2, w, h);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }

  /**
   * While the tree spins fast, a few sparkles leave the foliage along the turn and outward, fall a
   * little and fade out over SPARK_LIFE; they are placed in the grid, so the tree hides those behind it.
   */
  private updateSpinSparks(dt: number, progress: Readonly<SceneProgress>, max: number): void {
    const sparks = this.spinSparks;
    const rng = this.sparkRng;
    if (progress.spin > 0.25 && progress.tree > 0.5) {
      this.sparkAccumulator += dt * 60 * progress.spin;
      const shape = this.shape;
      const c = Math.cos(this.cam.rotY);
      const s = Math.sin(this.cam.rotY);
      while (this.sparkAccumulator >= 1) {
        this.sparkAccumulator -= 1;
        if (sparks.length >= max) continue;
        const y = shape.foliageBottomY + (0.1 + 0.8 * rng()) * (shape.topY - shape.foliageBottomY);
        // Mostly from the visible side of the tree.
        const view = (rng() - 0.5) * Math.PI * 1.4 + Math.PI / 2;
        const p = shape.surfacePoint(y, view - this.cam.rotY, 1.04);
        const x = p.x * c - p.z * s;
        const z = p.x * s + p.z * c;
        const r = Math.hypot(x, z) || 1;
        const along = 50 + 60 * rng();
        const out = 20 + 35 * rng();
        sparks.push({
          x,
          y,
          z,
          vx: (-z / r) * along + (x / r) * out,
          vy: 10 + 30 * rng(),
          vz: (x / r) * along + (z / r) * out,
          age: 0,
          color: Math.floor(rng() * SPARK_COLORS.length),
        });
      }
    } else {
      this.sparkAccumulator = 0;
    }
    if (sparks.length === 0) return;
    const grid = this.grid;
    const a = this.atlas;
    const cam = this.cam;
    const colors = SPARK_COLORS.map((h) => a.colorId(h));
    const glyphs = ['*', '+', '.'].map((g) => a.charId(g));
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.age += dt;
      if (p.age >= SPARK_LIFE) {
        sparks[i] = sparks[sparks.length - 1];
        sparks.pop();
        continue;
      }
      p.vy -= 40 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (!cam.projectView(p.x, p.y, p.z)) continue;
      const life = p.age / SPARK_LIFE;
      const glyph = glyphs[life < 0.5 ? 0 : life < 0.8 ? 1 : 2];
      const alpha = Math.min(1, 1.25 * (1 - life)) * (0.8 + 0.2 * Math.sin(this.elapsed * 14 + i));
      grid.plotAt(cam.sx, cam.sy, cam.depth - 2, glyph, colors[p.color], alpha, life < 0.6 ? 2 : 1, KIND_OTHER);
    }
  }

  // ---------- Drawing ----------

  /** Draws every written cell into the glyph layer; returns the number of tree cells. */
  private drawGrid(): number {
    const grid = this.grid;
    const ctx = this.lctx;
    const a = this.atlas;
    const { cols, used, char, color, alpha, glow, kind } = grid;
    const px = this.px;
    const redraw = this.treeRedraw;
    // Sprites first: any sprite made this frame is missing from an older snapshot of the atlas.
    // Tree cells need none on a frame that reuses the cached tree.
    if (this.spriteIds.length < grid.n) this.spriteIds = new Int32Array(used.length);
    if (this.spriteToCache.length < grid.n) this.spriteToCache = new Uint8Array(used.length);
    if (this.cachedTree.length !== cols * grid.rows) this.cachedTree = new Uint8Array(cols * grid.rows);
    const ids = this.spriteIds;
    const toCache = this.spriteToCache;
    const cached = this.cachedTree;
    if (redraw) cached.fill(0);
    let tree = 0;
    for (let k = 0; k < grid.n; k++) {
      const i = used[k];
      const isTree = kind[i] === KIND_TREE;
      if (isTree) tree++;
      toCache[k] = 0;
      if (isTree && redraw) {
        toCache[k] = 1;
        cached[i] = 1;
      } else if (isTree && cached[i]) {
        // Already in the cached tree.
        ids[k] = -1;
        continue;
      }
      // A tree cell missing from the cache (a bauble or bulb sat on it then and has moved on)
      // is drawn straight onto the layer, so the cache never shows a hole.
      ids[k] = a.sprite(char[i], color[i], px, glow[i]);
    }
    const over = this.overCells;
    const overIds = over.map((_, k) => a.sprite(this.overChars[k], this.overColors[k], px, this.overGlows[k]));
    const img = a.source();
    const dcw = grid.cw * this.dpr;
    const dch = grid.ch * this.dpr;
    // One pass per target: the tree's glyphs into its cache (when redrawn), the rest onto the layer.
    const pass = (target: CanvasRenderingContext2D, cachePass: boolean) => {
      let current = 1;
      target.globalAlpha = 1;
      for (let k = 0; k < grid.n; k++) {
        const id = ids[k];
        if (id < 0 || (toCache[k] === 1) !== cachePass) continue;
        const i = used[k];
        const col = i % cols;
        const row = (i - col) / cols;
        const al = alpha[i];
        if (al !== current) {
          target.globalAlpha = al;
          current = al;
        }
        const w = a.sw[id];
        const h = a.sh[id];
        target.drawImage(img, a.sx[id], a.sy[id], w, h, (col + 0.5) * dcw - w / 2, (row + 0.5) * dch - h / 2, w, h);
      }
      target.globalAlpha = 1;
    };
    if (redraw) {
      const t = this.tctx;
      t.setTransform(1, 0, 0, 1, 0, 0);
      t.clearRect(0, 0, this.treeCache.width, this.treeCache.height);
      if (tree > 0) pass(t, true);
      this.treeCacheValid = true;
    }
    // The ground under covered cells is already empty in the ground layer (see flushGround).
    if (tree > 0) ctx.drawImage(this.treeCache, 0, 0);
    pass(ctx, false);
    // Thin glyphs over the foliage; a bulb, bauble or star in the cell stays in front of them.
    for (let k = 0; k < over.length; k++) {
      const i = over[k];
      if (!this.overTop[k] && kind[i] === KIND_OTHER) continue;
      const id = overIds[k];
      if (id < 0) continue;
      ctx.globalAlpha = this.overAlphas[k];
      const col = i % cols;
      const row = (i - col) / cols;
      const w = a.sw[id];
      const h = a.sh[id];
      ctx.drawImage(img, a.sx[id], a.sy[id], w, h, (col + 0.5) * dcw - w / 2, (row + 0.5) * dch - h / 2, w, h);
    }
    ctx.globalAlpha = 1;
    return tree;
  }

  /**
   * Cheap bloom: the glyph layer shrunk to 1/4 then 1/8 (each step averages pixels, which
   * blurs) and stretched back on top. A canvas blur filter would cost far more per frame.
   */
  private applyBloom(): void {
    const b = this.bctx;
    b.globalCompositeOperation = 'copy';
    b.drawImage(this.layer, 0, 0, this.bloom.width, this.bloom.height);
    const s = this.bsctx;
    s.globalCompositeOperation = 'copy';
    s.drawImage(this.bloom, 0, 0, this.bloomSmall.width, this.bloomSmall.height);
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.bloom, 0, 0, this.canvas.width, this.canvas.height);
    ctx.globalAlpha = 0.13;
    ctx.drawImage(this.bloomSmall, 0, 0, this.canvas.width, this.canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  public destroy(): void {
    window.removeEventListener('resize', this.handleResize);
  }
}
