import { createAuroraParticles } from './scenes/auroraLayer';
import { Camera, CellGrid, hash01, KIND_OTHER, KIND_TREE } from './scenes/cellGrid';
import { createGiftsParticles } from './scenes/giftsLayer';
import {
  GROUND_COLORS,
  GROUND_GLYPHS,
  GROUND_RADIUS,
  groundSample,
  SPROUT_ART,
  SPROUT_COLORS,
  SPROUT_STEM_COLOR,
  TUFT_COLORS,
  TUFT_GLYPHS,
} from './scenes/groundLayer';
import { createStarField, MOON, moonShade, SKY_HORIZON, SKY_TOP, SkyStar, starGlyph, starLight } from './scenes/idleLayer';
import { LIGHT_PALETTE, LIGHT_TURNS, BULBS_PER_TURN, lightStringPoint } from './scenes/lightsLayer';
import { mulberry32 } from './scenes/random';
import { SNOW_LAYERS, SnowSystem } from './scenes/snowSystem';
import { GLYPH_FONT_FAMILY, GlyphAtlas, glyphPx } from './scenes/spriteAtlas';
import {
  DROP_END,
  dropFall,
  grassGrowth,
  groundFront,
  ornamentReveal,
  RIPPLE_COUNT,
  rippleAlpha,
  rippleRadius,
  smoothstep,
  SPROUT_SECONDS,
  sproutGrowth,
  sweepGlow,
  sweepHeight,
} from './scenes/timeline';
import {
  buildOrnaments,
  buildTree,
  Ornament,
  ORNAMENT_COLOR,
  rasterTree,
  SNOW_TIP_COLOR,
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
import { COLOR_THEMES, ColorThemeId, GlyphParticle, SceneProgress } from './types';

// One turn in 20 s normally, one turn in 4 s while the wrist shakes.
const ROT_SPEED_BASE = (Math.PI * 2) / 20;
const ROT_SPEED_FAST = (Math.PI * 2) / 4;

/** Font size over cell height: glyphs nearly touch, like a dense terminal. */
const GLYPH_SCALE = 1.2;
/** Depth of the sky: behind everything. */
const SKY_DEPTH = 1e6;

// Automatic quality: average frame time over a window; above the limit, cells get bigger.
const QUALITY_WINDOW_S = 2;
const QUALITY_LIMIT_MS = 20;
/** Each step drops the cell count by about 17%. */
const QUALITY_STEP = 1 / Math.sqrt(0.83);
const QUALITY_MAX_SCALE = 1.8;

const SKY_STAR_COLOR = '#EEF2FF';
const SKY_SNOW_COLOR = '#DCE8FF';
const MOON_COLORS = ['#6E6650', '#A89A6C', '#E0CF92', '#FFF0C2'] as const;
const MOON_RAMP = ['.', ':', '*', '#', '@'] as const;
const DROP_COLORS = ['#DFF6FF', '#8FCFF5'] as const;
const STAR_CORE = '#FFF4C4';
const STAR_RAY = '#F2DE96';
const STAR_DIM = '#B9A56A';
const SWEEP_PALETTE = ['#F4F1FF', '#BDEFD0', '#CDB8F5', '#F6B8DA', '#AFCBF7', '#A6E8C0'] as const;
const SPARK_COLOR = '#EAF6FF';
const ORNAMENT_LIGHT = '#FF7A86';

// Placeholder for step 7 (real constellation comes in G4): a few linked stars.
const SKY_PLACEHOLDER: ReadonlyArray<readonly [number, number]> = [
  [-0.05, 0.02],
  [-0.025, -0.02],
  [0, 0.01],
  [0.025, -0.02],
  [0.05, 0.02],
];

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

export interface RendererStats {
  /** Tree cells drawn in the last frame. */
  treeParticles: number;
  /** About how many there would be at full quality. */
  treeParticlesMax: number;
  treeParticlesFloor: number;
  drawn: number;
  sprites: number;
  frameMs: number;
}

interface Spark {
  angle: number;
  speed: number;
  phase: number;
  reach: number;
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
  private readonly stars: SkyStar[];
  private readonly giftsParticles: GlyphParticle[];
  private readonly auroraParticles: GlyphParticle[];
  private readonly sparks: Spark[];
  private readonly snowSystem: SnowSystem;

  // Ground: per-cell values that only change with the grid, and the drawn cache.
  private groundValid = false;
  private groundKey = '';
  private groundR01 = new Float32Array(0);
  private groundDepthAll = new Float32Array(0);
  private groundLevel = new Int8Array(0);
  private groundTuft = new Int8Array(0);
  private groundGx = new Float32Array(0);
  private groundGz = new Float32Array(0);
  private groundShown = 0;

  private cellScale = 1;
  private treeCells = 0;
  private qualityTime = 0;
  private qualityMs = 0;
  private qualityFrames = 0;
  private frameMs = 16.7;
  private lastFrameMs = 16.7;

  private readonly palettes = new Map<ColorThemeId, TreePalette>();
  private spriteIds = new Int32Array(0);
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
    this.bloom = document.createElement('canvas');
    this.bctx = this.bloom.getContext('2d')!;
    this.bloomSmall = document.createElement('canvas');
    this.bsctx = this.bloomSmall.getContext('2d')!;

    this.shape = buildTree();
    this.ornaments = buildOrnaments(this.shape);
    this.stars = createStarField();
    this.giftsParticles = createGiftsParticles();
    this.auroraParticles = createAuroraParticles();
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
    for (const c of [this.layer, this.groundLayer]) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    this.bloom.width = Math.max(1, Math.ceil(this.canvas.width / 4));
    this.bloom.height = Math.max(1, Math.ceil(this.canvas.height / 4));
    this.bloomSmall.width = Math.max(1, Math.ceil(this.canvas.width / 8));
    this.bloomSmall.height = Math.max(1, Math.ceil(this.canvas.height / 8));

    this.cam.fit(this.width, this.height, TREE_HEIGHT, 2 * TREE_MAX_RADIUS, TREE_BASE_Y);
    this.resizeGrid();

    const g = this.ctx.createLinearGradient(0, 0, 0, this.height);
    g.addColorStop(0, SKY_TOP);
    g.addColorStop(1, SKY_HORIZON);
    this.skyGradient = g;
  }

  private resizeGrid(): void {
    this.grid.resize(this.width, this.height, this.cellScale);
    this.px = glyphPx(this.grid.ch * this.dpr * GLYPH_SCALE);
    this.groundValid = false;
    this.groundKey = '';
  }

  public getStats(): RendererStats {
    return {
      treeParticles: this.treeCells,
      treeParticlesMax: Math.round(this.treeCells * this.cellScale * this.cellScale),
      treeParticlesFloor: TREE_CELLS_FLOOR,
      drawn: this.grid.n,
      sprites: this.atlas.spriteCount(),
      frameMs: this.frameMs,
    };
  }

  public getTreeShape(): TreeShape {
    return this.shape;
  }

  public render(dt: number, progress: Readonly<SceneProgress>, theme: ColorThemeId, sprinkleX: number | null): void {
    this.trackQuality(dt);
    if (this.atlas.isFull()) {
      this.atlas.clear();
      this.groundKey = '';
    }
    this.elapsed += dt;
    this.cam.rotY += dt * (ROT_SPEED_BASE + (ROT_SPEED_FAST - ROT_SPEED_BASE) * progress.spin);
    this.snowSystem.update(dt);
    this.snowSystem.updateFingerSnow(dt, this.elapsed, this.width, this.height, sprinkleX);

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.skyGradient ?? SKY_TOP;
    ctx.fillRect(0, 0, this.width, this.height);
    this.drawSnow(0, 2);

    // Everything else goes into the character grid, nearest glyph per cell.
    this.updateGround(progress);
    const grid = this.grid;
    grid.clear();
    this.plotSky();
    this.plotDrop(progress);
    this.plotSprout(progress);
    if (progress.tree > 0.01) {
      rasterTree(this.shape, this.cam, grid, this.palette(theme), { growth: progress.growth, presence: progress.tree });
    }
    this.plotOrnaments(progress);
    this.plotSweep(progress);
    this.plotLights(progress);
    if (progress.star > 0.01) this.plotTopStar(progress);
    this.plotPlaceholders(progress);

    const l = this.lctx;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = 1;
    l.clearRect(0, 0, this.layer.width, this.layer.height);
    if (this.groundShown > 0.01) {
      l.globalAlpha = this.groundShown;
      l.drawImage(this.groundLayer, 0, 0);
      l.globalAlpha = 1;
    }
    this.treeCells = this.drawGrid();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.layer, 0, 0);
    this.applyBloom();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.drawSnow(2, 3);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    this.snowSystem.renderFingerSnow(ctx, this.elapsed, this.height);
    this.atlas.refreshSnapshot();
  }

  /** Makes cells about 17% fewer after a 2 s window whose frames average over 20 ms. */
  private trackQuality(dt: number): void {
    const ms = dt * 1000;
    // A single long gap (tab shown again, debugger) says nothing about drawing speed;
    // a run of them does (main.ts clamps dt to 100 ms, so slow frames arrive as 100 ms).
    const spike = ms >= 100 && this.lastFrameMs < 100;
    this.lastFrameMs = ms;
    if (ms <= 0 || spike) return;
    this.frameMs = this.frameMs * 0.9 + ms * 0.1;
    this.qualityTime += dt;
    this.qualityMs += ms;
    this.qualityFrames++;
    if (this.qualityTime < QUALITY_WINDOW_S) return;
    const avg = this.qualityMs / this.qualityFrames;
    const roomLeft = this.treeCells > 0 ? this.treeCells * 0.83 >= TREE_CELLS_FLOOR : this.cellScale < QUALITY_MAX_SCALE;
    if (avg > QUALITY_LIMIT_MS && roomLeft) {
      this.cellScale *= QUALITY_STEP;
      this.resizeGrid();
    }
    this.qualityTime = 0;
    this.qualityMs = 0;
    this.qualityFrames = 0;
  }

  private palette(theme: ColorThemeId): TreePalette {
    let pal = this.palettes.get(theme);
    if (pal) return pal;
    const a = this.atlas;
    const { inner, outer } = COLOR_THEMES[theme];
    const dark = mixHex(inner, '#000000', 0.1);
    const light = mixHex(outer, '#FFFFFF', 0.22);
    const shades: number[] = [];
    for (let i = 0; i < TREE_SHADE_LEVELS; i++) {
      const t = i / (TREE_SHADE_LEVELS - 1);
      shades.push(a.colorId(t < 0.6 ? mixHex(dark, outer, t / 0.6) : mixHex(outer, light, (t - 0.6) / 0.4)));
    }
    pal = {
      ramp: TREE_RAMP.map((c) => a.charId(c)),
      shades,
      trunk: TRUNK_COLORS.map((c) => a.colorId(c)),
      trunkChar: a.charId('#'),
      snowChar: a.charId('*'),
      snowColor: a.colorId(SNOW_TIP_COLOR),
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

  private plotSky(): void {
    const grid = this.grid;
    const a = this.atlas;
    const color = a.colorId(SKY_STAR_COLOR);
    for (const s of this.stars) {
      const light = starLight(s, this.elapsed);
      if (light <= 0.04) continue;
      grid.plotAt(s.x * this.width, s.y * this.height, SKY_DEPTH, a.charId(starGlyph(s)), color, light, 0, KIND_OTHER);
    }

    // Moon: a crescent of dense glyphs with a sparse ring of dots around it.
    const r = MOON.radius * Math.min(this.width, this.height);
    const mx = MOON.x * this.width;
    const my = MOON.y * this.height;
    const { cw, ch } = grid;
    const c0 = Math.floor((mx - r * 2.4) / cw);
    const c1 = Math.ceil((mx + r * 2.4) / cw);
    const r0 = Math.floor((my - r * 2.4) / ch);
    const r1 = Math.ceil((my + r * 2.4) / ch);
    const dim = a.colorId(MOON_COLORS[0]);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const nx = ((col + 0.5) * cw - mx) / r;
        const ny = ((row + 0.5) * ch - my) / r;
        const { body, halo } = moonShade(nx, ny);
        if (body > 0) {
          const k = Math.min(MOON_RAMP.length - 1, Math.floor(body * MOON_RAMP.length));
          const ck = Math.min(MOON_COLORS.length - 1, 1 + Math.floor(body * (MOON_COLORS.length - 1)));
          grid.plot(col, row, SKY_DEPTH - 1, a.charId(MOON_RAMP[k]), a.colorId(MOON_COLORS[ck]), 1, body > 0.7 ? 2 : 1, KIND_OTHER);
        } else if (halo > 0 && hash01(col, row, 17) < halo * 0.45) {
          const tw = 0.7 + 0.3 * Math.sin(this.elapsed * 0.9 + hash01(col, row, 3) * 6.28);
          grid.plot(col, row, SKY_DEPTH - 1, a.charId(halo > 0.5 ? ':' : '.'), dim, (0.25 + 0.5 * halo) * tw, 0, KIND_OTHER);
        }
      }
    }
  }

  // ---------- Step 1 ----------

  /** Recomputes the cached ground when the grid or the step 1 timeline changes. */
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
    const t = progress.sprout;
    const key = t < 1 ? t.toFixed(3) : 'done';
    if (this.groundValid && key === this.groundKey) return;

    const cam = this.cam;
    const { cols, rows, cw, ch } = grid;
    const size = cols * rows;
    if (!this.groundValid) {
      // Values that depend only on the grid: where each cell hits the ground, and its pattern.
      this.groundR01 = new Float32Array(size).fill(Infinity);
      this.groundDepthAll = new Float32Array(size).fill(Infinity);
      this.groundLevel = new Int8Array(size).fill(-1);
      this.groundTuft = new Int8Array(size).fill(-1);
      this.groundGx = new Float32Array(size);
      this.groundGz = new Float32Array(size);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          if (!cam.groundAt((col + 0.5) * cw, (row + 0.5) * ch, TREE_BASE_Y)) continue;
          const r01 = Math.hypot(cam.gx, cam.gz) / GROUND_RADIUS;
          if (r01 > 1.05) continue;
          const i = row * cols + col;
          const s = groundSample(cam.gx, cam.gz);
          this.groundR01[i] = r01;
          this.groundDepthAll[i] = cam.gDepth;
          this.groundLevel[i] = s.level;
          this.groundTuft[i] = s.tuft;
          this.groundGx[i] = cam.gx;
          this.groundGz[i] = cam.gz;
        }
      }
      this.groundValid = true;
    }
    this.groundKey = key;

    const front = t < 1 ? groundFront(t) : 2;
    const crests: number[] = [];
    if (t < 1) {
      for (let ring = 0; ring < RIPPLE_COUNT; ring++) {
        if (rippleAlpha(t, ring) > 0.08) crests.push(rippleRadius(t, ring));
      }
    }
    const g = this.gctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.groundLayer.width, this.groundLayer.height);
    const a = this.atlas;
    const levelIds = GROUND_GLYPHS.map((c, i) => a.sprite(a.charId(c), a.colorId(GROUND_COLORS[i]), this.px, 0));
    const tuftIds = TUFT_GLYPHS.map((c, i) => a.sprite(a.charId(c), a.colorId(TUFT_COLORS[i % TUFT_COLORS.length]), this.px, 0));
    // Only now: new sprites are not in an older snapshot of the atlas.
    const img = a.source();
    const depthOut = grid.groundDepth;
    depthOut.fill(Infinity);
    const dcw = cw * this.dpr;
    const dch = ch * this.dpr;
    for (let i = 0; i < size; i++) {
      const r01 = this.groundR01[i];
      if (r01 === Infinity) continue;
      let level: number;
      let tuft = this.groundTuft[i];
      if (t < 1) {
        level = groundSample(this.groundGx[i], this.groundGz[i], front, crests).level;
        if (tuft >= 0 && grassGrowth(t, r01) < 0.5) tuft = -1;
      } else {
        level = this.groundLevel[i];
      }
      const id = tuft >= 0 && level >= 0 ? tuftIds[tuft] : level >= 0 ? levelIds[level] : -1;
      if (id < 0) continue;
      depthOut[i] = this.groundDepthAll[i];
      const col = i % cols;
      const row = (i - col) / cols;
      const w = a.sw[id];
      const h = a.sh[id];
      g.drawImage(img, a.sx[id], a.sy[id], w, h, (col + 0.5) * dcw - w / 2, (row + 0.5) * dch - h / 2, w, h);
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
    const total = this.ornaments.length;
    for (const o of this.ornaments) {
      const pop = ornamentReveal(progress.growth, o.order, total);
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
    const ringR = (ang: number) => Math.max(shape.radiusAt(y, ang), shape.trunkRadius) * 1.16 + 5;
    const colors = SWEEP_PALETTE.map((c) => a.colorId(c));
    const bar = a.charId('=');
    const full = a.charId('@');
    const dots = a.charId(':');
    const rowWorld = grid.ch / cam.unitPx;
    const rMax = ringR(0);
    const n = Math.max(24, Math.ceil(((2 * Math.PI * rMax * cam.unitPx) / grid.cw) * 1.3));
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const r = ringR(ang);
      const color = colors[Math.floor((ang / (Math.PI * 2)) * 12 + this.elapsed * 1.5) % colors.length];
      for (const k of [-1, 0, 1]) {
        if (!cam.project(Math.cos(ang) * r, y + k * rowWorld * 0.95, Math.sin(ang) * r, true)) continue;
        const outer = k !== 0;
        const char = outer ? bar : cam.front > 0 ? full : dots;
        grid.plotAt(cam.sx, cam.sy, cam.depth, char, color, glow * (outer ? 0.85 : 1), 1, KIND_OTHER);
      }
    }
    // Sparks rise from the ring and fade.
    const spark = a.colorId(SPARK_COLOR);
    for (const s of this.sparks) {
      const life = (this.elapsed * s.speed + s.phase) % 1;
      const sy = y + life * 0.22 * TREE_HEIGHT;
      const r = rMax * s.reach * (1 - 0.7 * life);
      const ang = s.angle + this.elapsed * 0.4;
      if (!cam.project(Math.cos(ang) * r, sy, Math.sin(ang) * r, true)) continue;
      const char = a.charId(life < 0.25 ? '+' : life < 0.6 ? ':' : '.');
      grid.plotAt(cam.sx, cam.sy, cam.depth, char, spark, glow * (1 - life), 1, KIND_OTHER);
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
  private plotLights(progress: Readonly<SceneProgress>): void {
    const shown = progress.lights;
    if (shown <= 0.002 || progress.tree < 0.01) return;
    const grid = this.grid;
    const cam = this.cam;
    const a = this.atlas;
    const colors = LIGHT_PALETTE.map((c) => a.colorId(c));
    const bulb = a.charId('@');
    const wire = a.charId('o');
    const rowWorld = grid.ch / cam.unitPx;
    const n = Math.ceil(((LIGHT_TURNS * 2 * Math.PI * 0.55 * TREE_MAX_RADIUS * cam.unitPx) / grid.cw) * 1.3);
    const last = Math.floor(shown * n);
    for (let k = 0; k <= last; k++) {
      const s = k / n;
      const p = lightStringPoint(this.shape, s);
      const f = (s * LIGHT_TURNS * BULBS_PER_TURN) % 1;
      const center = f > 0.25 && f < 0.75;
      const tw = 0.8 + 0.2 * Math.sin(this.elapsed * 2 + p.color * 1.7 + Math.floor(s * LIGHT_TURNS * BULBS_PER_TURN));
      for (const dy of [0, -0.95]) {
        if (!cam.project(p.x, p.y + dy * rowWorld, p.z, true)) continue;
        grid.plotAt(cam.sx, cam.sy, cam.depth - 4, center ? bulb : wire, colors[p.color], tw * (center ? 0.9 : 0.7), 0, KIND_OTHER);
      }
    }
    // The head of the string, while it is still winding down: a small sparkle.
    if (shown < 1) {
      const p = lightStringPoint(this.shape, shown);
      if (!cam.project(p.x, p.y, p.z, true) || cam.front < -0.3 * TREE_MAX_RADIUS) return;
      const c0 = Math.floor(cam.sx / grid.cw);
      const r0 = Math.floor(cam.sy / grid.ch);
      const hot = a.colorId('#F2E3B0');
      const put = (dc: number, dr: number, c: string, alpha: number, glow: number) =>
        grid.plot(c0 + dc, r0 + dr, 0, a.charId(c), hot, alpha, glow, KIND_OTHER);
      put(0, 0, '*', 0.95, 1);
      for (const d of [1, 2, 3]) {
        put(d, 0, d === 3 ? '.' : '-', 1 - d * 0.25, 1);
        put(-d, 0, d === 3 ? '.' : '-', 1 - d * 0.25, 1);
      }
      put(0, -1, '|', 0.8, 1);
      put(0, 1, '|', 0.8, 1);
    }
  }

  // ---------- Steps 5-7 placeholders (G4 replaces them) ----------

  private plotPlaceholders(progress: Readonly<SceneProgress>): void {
    const grid = this.grid;
    const a = this.atlas;
    const cam = this.cam;
    const put = (p: GlyphParticle, x: number, y: number, z: number, spin: boolean, alpha: number) => {
      if (alpha <= 0.02 || !cam.project(x, y, z, spin)) return;
      grid.plotAt(cam.sx, cam.sy, cam.depth, a.charId(p.char), a.colorId(p.color), alpha, p.glow && p.glow > 0.5 ? 1 : 0, KIND_OTHER);
    };
    if (progress.gifts > 0.01) {
      const g = smoothstep(0, 1, progress.gifts);
      for (const p of this.giftsParticles) put(p, p.x * 1.5, p.y - (1 - g) * 20, p.z * 1.5, true, (p.alpha ?? 0.85) * g);
    }
    if (progress.aurora > 0.01) {
      const au = smoothstep(0, 1, progress.aurora);
      for (const p of this.auroraParticles) {
        const y = p.y + Math.sin(this.elapsed * 1.9 + p.phase) * 16;
        const z = p.z + Math.cos(this.elapsed * 1.4 + p.phase) * 14;
        put(p, p.x, y, z, false, (p.alpha ?? 0.6) * au * (0.62 + 0.38 * Math.sin(this.elapsed * 2.4 + p.phase)));
      }
    }
    if (progress.sky > 0.01) {
      const level = smoothstep(0, 1, progress.sky);
      const cx = this.width * 0.32;
      const cy = this.height * 0.2;
      const pts = SKY_PLACEHOLDER.map(([dx, dy]) => [cx + dx * this.width, cy + dy * this.width] as const);
      const white = a.colorId('#E0F2FE');
      for (let i = 0; i + 1 < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / grid.cw);
        for (let k = 1; k < steps; k++) {
          grid.plotAt(x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps, SKY_DEPTH - 2, a.charId('.'), white, 0.5 * level, 0, KIND_OTHER);
        }
      }
      for (const [x, y] of pts) grid.plotAt(x, y, SKY_DEPTH - 3, a.charId('*'), white, level, 1, KIND_OTHER);
    }
  }

  // ---------- Drawing ----------

  /** Draws every written cell into the glyph layer; returns the number of tree cells. */
  private drawGrid(): number {
    const grid = this.grid;
    const ctx = this.lctx;
    const a = this.atlas;
    const { cols, used, char, color, alpha, glow, kind, overGround } = grid;
    const px = this.px;
    // Sprites first: any sprite made this frame is missing from an older snapshot of the atlas.
    if (this.spriteIds.length < grid.n) this.spriteIds = new Int32Array(used.length);
    const ids = this.spriteIds;
    let tree = 0;
    for (let k = 0; k < grid.n; k++) {
      const i = used[k];
      if (kind[i] === KIND_TREE) tree++;
      ids[k] = a.sprite(char[i], color[i], px, glow[i]);
    }
    const img = a.source();
    const dcw = grid.cw * this.dpr;
    const dch = grid.ch * this.dpr;
    let current = 1;
    ctx.globalAlpha = 1;
    for (let k = 0; k < grid.n; k++) {
      const id = ids[k];
      if (id < 0) continue;
      const i = used[k];
      const col = i % cols;
      const row = (i - col) / cols;
      if (overGround[i]) ctx.clearRect(col * dcw, row * dch, dcw + 1, dch + 1);
      const al = alpha[i];
      if (al !== current) {
        ctx.globalAlpha = al;
        current = al;
      }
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
    ctx.globalAlpha = 0.15;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.bloom, 0, 0, this.canvas.width, this.canvas.height);
    ctx.globalAlpha = 0.18;
    ctx.drawImage(this.bloomSmall, 0, 0, this.canvas.width, this.canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  public destroy(): void {
    window.removeEventListener('resize', this.handleResize);
  }
}
