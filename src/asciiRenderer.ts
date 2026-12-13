import { createAuroraParticles } from './scenes/auroraLayer';
import { createGiftsParticles } from './scenes/giftsLayer';
import {
  buildGround,
  buildSprout,
  GRASS_COLORS,
  GROUND_GLYPHS,
  GROUND_RADIUS,
  GroundParticles,
  SOIL_COLORS,
  SPROUT_HEIGHT,
  SproutGlyph,
} from './scenes/groundLayer';
import { createStarField, drawMoonSprite, MOON, SKY_HORIZON, SKY_TOP, SkyStar, starLight } from './scenes/idleLayer';
import { createLightsParticles } from './scenes/lightsLayer';
import { SNOW_LAYERS, SnowSystem } from './scenes/snowSystem';
import { GLYPH_FONT_FAMILY, GlyphAtlas, glyphPx } from './scenes/spriteAtlas';
import {
  DROP_END,
  dropFall,
  foliageReveal,
  grassGrowth,
  groundFront,
  groundReveal,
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
  TREE_BASE_Y,
  TREE_GLYPHS,
  TREE_HEIGHT,
  TREE_MAX_RADIUS,
  TREE_PARTICLES_FLOOR,
  TREE_PARTICLES_MAX,
  TREE_TOP_Y,
  TreeParticles,
  TreeShape,
} from './scenes/treeLayer';
import { COLOR_THEMES, ColorThemeId, GlyphParticle, SceneProgress } from './types';

// One turn in 20 s normally, one turn in 4 s while the wrist shakes.
const ROT_SPEED_BASE = (Math.PI * 2) / 20;
const ROT_SPEED_FAST = (Math.PI * 2) / 4;

// Camera: a little above the tree, looking slightly down.
const CAM_DIST = 700;
const TILT = 0.2;
const COS_T = Math.cos(TILT);
const SIN_T = Math.sin(TILT);
/** Share of the window height the tree takes, and where its foot sits. */
const TREE_SCREEN_SHARE = 0.7;
const TREE_FOOT_Y = 0.885;
const TREE_MAX_WIDTH_SHARE = 0.9;

// Depth buckets: particles are grouped by depth and drawn far to near, no per-particle sort.
const DEPTH_BUCKETS = 48;
const DEPTH_NEAR = CAM_DIST - 280;
const DEPTH_FAR = CAM_DIST + 280;

const SHADE_LEVELS = 10;
const SNOW_TIP_COLOR = '#DCEFF0';
const TRUNK_COLORS = ['#3A2414', '#5A3920', '#7A4E2C'] as const;
const STAR_COLOR = '#FFE8A3';
const SKY_SNOW_COLOR = '#DCE8FF';
const STAR_DOT_COLOR = '#EAF0FF';

// Automatic quality: average frame time over a window; above the limit, drop particles.
const QUALITY_WINDOW_S = 2;
const QUALITY_LIMIT_MS = 20;
const QUALITY_STEP = 0.83;

const LIGHT_PALETTE = ['#FF4D6D', '#FFD166', '#4CC9F0', '#B388FF', '#FF9F1C'] as const;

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
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export interface RendererStats {
  treeParticles: number;
  treeParticlesMax: number;
  treeParticlesFloor: number;
  drawn: number;
  sprites: number;
  frameMs: number;
}

/** Growable list of things to draw this frame, in device pixels. */
class DrawList {
  public n = 0;
  public x = new Float32Array(8192);
  public y = new Float32Array(8192);
  public depth = new Float32Array(8192);
  public alpha = new Float32Array(8192);
  public sprite = new Int32Array(8192);
  public lighter = new Uint8Array(8192);
  public order = new Int32Array(8192);
  private readonly counts = new Int32Array(DEPTH_BUCKETS + 1);

  public push(x: number, y: number, depth: number, alpha: number, sprite: number, lighter: boolean): void {
    if (sprite < 0) return;
    if (this.n === this.x.length) this.grow();
    const i = this.n++;
    this.x[i] = x;
    this.y[i] = y;
    this.depth[i] = depth;
    this.alpha[i] = alpha > 1 ? 1 : alpha;
    this.sprite[i] = sprite;
    this.lighter[i] = lighter ? 1 : 0;
  }

  private grow(): void {
    const size = this.x.length * 2;
    const f = (a: Float32Array) => {
      const b = new Float32Array(size);
      b.set(a);
      return b;
    };
    this.x = f(this.x);
    this.y = f(this.y);
    this.depth = f(this.depth);
    this.alpha = f(this.alpha);
    const s = new Int32Array(size);
    s.set(this.sprite);
    this.sprite = s;
    const l = new Uint8Array(size);
    l.set(this.lighter);
    this.lighter = l;
    this.order = new Int32Array(size);
  }

  /** Counting sort by depth bucket, far buckets first. */
  public sort(): void {
    const counts = this.counts;
    counts.fill(0);
    const scale = DEPTH_BUCKETS / (DEPTH_FAR - DEPTH_NEAR);
    const bucketOf = (d: number) => {
      const b = DEPTH_BUCKETS - 1 - Math.floor((d - DEPTH_NEAR) * scale);
      return b < 0 ? 0 : b >= DEPTH_BUCKETS ? DEPTH_BUCKETS - 1 : b;
    };
    for (let i = 0; i < this.n; i++) counts[bucketOf(this.depth[i]) + 1]++;
    for (let b = 1; b <= DEPTH_BUCKETS; b++) counts[b] += counts[b - 1];
    for (let i = 0; i < this.n; i++) this.order[counts[bucketOf(this.depth[i])]++] = i;
  }
}

export class AsciiRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly layer: HTMLCanvasElement;
  private readonly lctx: CanvasRenderingContext2D;
  private readonly bloom: HTMLCanvasElement;
  private readonly bloomSmall: HTMLCanvasElement;
  private readonly bsctx: CanvasRenderingContext2D;
  private readonly bctx: CanvasRenderingContext2D;
  private readonly atlas = new GlyphAtlas();
  private readonly list = new DrawList();

  private width = 0;
  private height = 0;
  private dpr = 1;
  /** World units to CSS px at the camera distance. */
  private unitPx = 1;
  private fov = 1;
  private cx = 0;
  private cy = 0;
  private skyGradient: CanvasGradient | null = null;
  private moonSprite: HTMLCanvasElement | null = null;
  private readonly starDot: HTMLCanvasElement;

  private readonly shape: TreeShape;
  private readonly tree: TreeParticles;
  private readonly ornaments: Ornament[];
  private readonly ground: GroundParticles;
  private readonly sprout: SproutGlyph[];
  private readonly stars: SkyStar[];
  private readonly lightsParticles: GlyphParticle[];
  private readonly giftsParticles: GlyphParticle[];
  private readonly auroraParticles: GlyphParticle[];
  private readonly snowSystem: SnowSystem;

  private treeCount = TREE_PARTICLES_MAX;
  private qualityTime = 0;
  private qualityMs = 0;
  private qualityFrames = 0;
  private frameMs = 16.7;
  private lastFrameMs = 16.7;

  // Atlas ids.
  private readonly treeGlyphIds: number[];
  private readonly groundGlyphIds: number[];
  private readonly shadeColorIds = new Map<ColorThemeId, number[]>();
  private readonly outerColorIds = new Map<ColorThemeId, number>();
  private readonly snowTipColorId: number;
  private readonly trunkColorIds: number[];
  private readonly soilColorIds: number[];
  private readonly grassColorIds: number[];

  private elapsed = 0;
  private rotY = 0;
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
    this.bloom = document.createElement('canvas');
    this.bctx = this.bloom.getContext('2d')!;
    this.bloomSmall = document.createElement('canvas');
    this.bsctx = this.bloomSmall.getContext('2d')!;
    this.starDot = this.createStarDot();

    const model = buildTree();
    this.shape = model.shape;
    this.tree = model.particles;
    this.ornaments = buildOrnaments(this.shape);
    this.ground = buildGround();
    this.sprout = buildSprout();
    this.stars = createStarField();
    this.lightsParticles = createLightsParticles(this.shape);
    this.giftsParticles = createGiftsParticles();
    this.auroraParticles = createAuroraParticles();
    this.snowSystem = new SnowSystem();

    const a = this.atlas;
    this.treeGlyphIds = TREE_GLYPHS.map((c) => a.charId(c));
    this.groundGlyphIds = GROUND_GLYPHS.map((c) => a.charId(c));
    this.snowTipColorId = a.colorId(SNOW_TIP_COLOR);
    this.trunkColorIds = TRUNK_COLORS.map((c) => a.colorId(c));
    this.soilColorIds = SOIL_COLORS.map((c) => a.colorId(c));
    this.grassColorIds = GRASS_COLORS.map((c) => a.colorId(c));

    // Sprites drawn before the web font arrives would keep the fallback font.
    void document.fonts?.load(`600 16px ${GLYPH_FONT_FAMILY}`).then(() => this.atlas.clear());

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
    this.layer.width = this.canvas.width;
    this.layer.height = this.canvas.height;
    this.bloom.width = Math.max(1, Math.ceil(this.canvas.width / 4));
    this.bloom.height = Math.max(1, Math.ceil(this.canvas.height / 4));
    this.bloomSmall.width = Math.max(1, Math.ceil(this.canvas.width / 8));
    this.bloomSmall.height = Math.max(1, Math.ceil(this.canvas.height / 8));

    // 70% of the height for the tree, unless the window is too narrow for its width.
    const byHeight = (TREE_SCREEN_SHARE * this.height) / (TREE_HEIGHT * COS_T);
    const byWidth = (TREE_MAX_WIDTH_SHARE * this.width) / (2 * TREE_MAX_RADIUS * 1.12);
    this.unitPx = Math.min(byHeight, byWidth);
    this.fov = this.unitPx * CAM_DIST;
    this.cx = this.width * 0.5;
    this.cy = TREE_FOOT_Y * this.height + TREE_BASE_Y * COS_T * this.unitPx;

    const g = this.ctx.createLinearGradient(0, 0, 0, this.height * 0.88);
    g.addColorStop(0, SKY_TOP);
    g.addColorStop(1, SKY_HORIZON);
    this.skyGradient = g;
    const moonR = MOON.radius * Math.min(this.width, this.height) * this.dpr;
    this.moonSprite = drawMoonSprite(Math.max(8, moonR));
  }

  public getStats(): RendererStats {
    return {
      treeParticles: this.treeCount,
      treeParticlesMax: this.tree.count,
      treeParticlesFloor: TREE_PARTICLES_FLOOR,
      drawn: this.list.n,
      sprites: this.atlas.spriteCount(),
      frameMs: this.frameMs,
    };
  }

  public getTreeShape(): TreeShape {
    return this.shape;
  }

  public render(dt: number, progress: Readonly<SceneProgress>, theme: ColorThemeId, sprinkleX: number | null): void {
    this.trackQuality(dt);
    if (this.atlas.isFull()) this.atlas.clear();
    this.elapsed += dt;
    this.rotY += dt * (ROT_SPEED_BASE + (ROT_SPEED_FAST - ROT_SPEED_BASE) * progress.spin);
    this.snowSystem.update(dt);
    this.snowSystem.updateFingerSnow(dt, this.elapsed, this.width, this.height, sprinkleX);

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.skyGradient ?? SKY_TOP;
    ctx.fillRect(0, 0, this.width, this.height);

    this.drawStars();
    this.drawMoon();
    this.drawSnow(0, 2);
    this.drawGroundShade(progress);
    this.drawTreeHalo(progress, theme);
    this.drawDrop(progress);

    // 3D glyphs into their own layer, which also feeds the bloom.
    const list = this.list;
    list.n = 0;
    this.collectGround(progress);
    this.collectSprout(progress);
    this.collectTree(progress, theme);
    this.collectOrnaments(progress);
    this.collectSweep(progress, theme);
    this.collectPlaceholders(progress);

    const hasStar = progress.star > 0.01;
    if (list.n > 0 || hasStar) {
      const l = this.lctx;
      l.setTransform(1, 0, 0, 1, 0, 0);
      l.globalCompositeOperation = 'source-over';
      l.globalAlpha = 1;
      l.clearRect(0, 0, this.layer.width, this.layer.height);
      this.drawList();
      if (hasStar) this.drawTopStar(progress);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.layer, 0, 0);
      this.applyBloom();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    this.drawSnow(2, 3);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (progress.sky > 0.01) this.renderSkyPlaceholder(progress.sky);
    this.snowSystem.renderFingerSnow(ctx, this.elapsed, this.height);
    this.atlas.refreshSnapshot();
  }

  /** Drops particles by about 17% after a 2 s window whose frames average over 20 ms. */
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
    if (avg > QUALITY_LIMIT_MS && this.treeCount > TREE_PARTICLES_FLOOR) {
      this.treeCount = Math.max(TREE_PARTICLES_FLOOR, Math.round(this.treeCount * QUALITY_STEP));
    }
    this.qualityTime = 0;
    this.qualityMs = 0;
    this.qualityFrames = 0;
  }

  // ---------- Sky ----------

  private createStarDot(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, STAR_DOT_COLOR);
    grad.addColorStop(0.25, 'rgba(234, 240, 255, 0.85)');
    grad.addColorStop(0.55, 'rgba(234, 240, 255, 0.18)');
    grad.addColorStop(1, 'rgba(234, 240, 255, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return c;
  }

  private drawStars(): void {
    const ctx = this.ctx;
    const k = this.height / 720;
    for (const s of this.stars) {
      const light = starLight(s, this.elapsed);
      if (light <= 0.02) continue;
      const r = s.size * 2.6 * Math.max(0.8, k);
      ctx.globalAlpha = light;
      ctx.drawImage(this.starDot, s.x * this.width - r, s.y * this.height - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  private drawMoon(): void {
    if (!this.moonSprite) return;
    const w = this.moonSprite.width / this.dpr;
    this.ctx.drawImage(this.moonSprite, MOON.x * this.width - w / 2, MOON.y * this.height - w / 2, w, w);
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

  // ---------- Projection ----------

  private projX = 0;
  private projY = 0;
  private projDepth = 0;
  private projScale = 0;
  /** Rotated z before the tilt: positive toward the viewer. */
  private projFront = 0;

  /** World point to device pixels; `spin` applies the tree rotation. */
  private project(x: number, y: number, z: number, spin: boolean): boolean {
    let rx = x;
    let rz1 = z;
    if (spin) {
      const c = Math.cos(this.rotY);
      const s = Math.sin(this.rotY);
      rx = x * c - z * s;
      rz1 = x * s + z * c;
    }
    const ry = y * COS_T - rz1 * SIN_T;
    const rz = y * SIN_T + rz1 * COS_T;
    const depth = CAM_DIST - rz;
    if (depth <= 60) return false;
    const scale = this.fov / depth;
    this.projX = (this.cx + rx * scale) * this.dpr;
    this.projY = (this.cy - ry * scale) * this.dpr;
    this.projDepth = depth;
    this.projScale = scale * this.dpr;
    this.projFront = rz1;
    return true;
  }

  // ---------- Step 1 ----------

  private drawDrop(progress: Readonly<SceneProgress>): void {
    const t = progress.sprout;
    if (t <= 0 || t >= DROP_END + 0.16 || progress.ground < 0.01) return;
    const ctx = this.ctx;
    if (!this.project(0, TREE_BASE_Y, 0, false)) return;
    const groundY = this.projY / this.dpr;
    const x = this.cx;
    const r = Math.max(4, this.height * 0.011);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (t < DROP_END) {
      const fall = dropFall(t);
      const y = -r * 3 + fall * (groundY + r * 3 - r);
      // A faint trail, then the drop: a circle with a pointed top.
      for (let i = 1; i <= 3; i++) {
        ctx.globalAlpha = 0.18 / i;
        ctx.fillStyle = '#9EDCFF';
        ctx.beginPath();
        ctx.arc(x, y - r * (1.6 + i * 1.5), r * (0.5 - i * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
      const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.2, r * 0.1, x, y, r * 1.2);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.5, '#CDEFFF');
      grad.addColorStop(1, '#5FB8F0');
      ctx.globalAlpha = 0.95;
      ctx.shadowColor = '#8FD6FF';
      ctx.shadowBlur = r * 2.2;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2.4);
      ctx.bezierCurveTo(x + r * 0.35, y - r * 1.3, x + r, y - r * 0.6, x + r, y);
      ctx.arc(x, y, r, 0, Math.PI);
      ctx.bezierCurveTo(x - r, y - r * 0.6, x - r * 0.35, y - r * 1.3, x, y - r * 2.4);
      ctx.fill();
    } else {
      // Splash: a few droplets thrown up and out, falling back.
      const tau = (t - DROP_END) * SPROUT_SECONDS;
      const fade = 1 - smoothstep(0, 0.16, t - DROP_END);
      ctx.fillStyle = '#BFE9FF';
      ctx.shadowColor = '#8FD6FF';
      ctx.shadowBlur = r;
      for (let i = 0; i < 10; i++) {
        const a = Math.PI * (0.12 + 0.76 * (i / 9));
        const v = this.height * (0.16 + 0.07 * ((i * 7) % 3));
        const px = x + Math.cos(a) * v * tau * 0.8;
        const py = groundY - Math.sin(a) * v * tau + 0.9 * this.height * tau * tau;
        ctx.globalAlpha = 0.85 * fade;
        ctx.beginPath();
        ctx.arc(px, Math.min(py, groundY), r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** A dark soft disc under the glyphs so the ground reads as a surface; grows with the ripples. */
  private drawGroundShade(progress: Readonly<SceneProgress>): void {
    const reach = Math.min(1, groundFront(progress.sprout)) * progress.ground;
    if (reach < 0.01) return;
    if (!this.project(0, TREE_BASE_Y, 0, false)) return;
    const ctx = this.ctx;
    const x = this.projX / this.dpr;
    const y = this.projY / this.dpr;
    const rx = GROUND_RADIUS * reach * this.unitPx;
    const ry = rx * SIN_T * 1.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, `rgba(36, 50, 80, ${0.55 * progress.ground})`);
    grad.addColorStop(0.6, `rgba(26, 36, 60, ${0.35 * progress.ground})`);
    grad.addColorStop(1, 'rgba(19, 26, 46, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private collectGround(progress: Readonly<SceneProgress>): void {
    const presence = progress.ground;
    if (presence < 0.01) return;
    const t = progress.sprout;
    const a = this.atlas;
    const list = this.list;

    // Ripples on the ground plane.
    const ripple = a.charId('~');
    const rippleColor = a.colorId('#9FDFFF');
    for (let ring = 0; ring < RIPPLE_COUNT; ring++) {
      const alpha = rippleAlpha(t, ring) * presence;
      if (alpha <= 0.01) continue;
      const radius = rippleRadius(t, ring) * GROUND_RADIUS * 0.85;
      const pts = Math.max(24, Math.round(radius * 0.6));
      for (let i = 0; i < pts; i++) {
        const ang = (i / pts) * Math.PI * 2;
        if (!this.project(Math.cos(ang) * radius, TREE_BASE_Y, Math.sin(ang) * radius, false)) continue;
        const id = a.sprite(ripple, rippleColor, glyphPx(4.2 * this.projScale), 1);
        list.push(this.projX, this.projY, this.projDepth + 200, alpha * 0.85, id, true);
      }
    }

    const g = this.ground;
    for (let i = 0; i < g.count; i++) {
      const r01 = g.r01[i];
      const reveal = groundReveal(t, r01);
      if (reveal <= 0.01) continue;
      const blade = g.blade[i];
      let alpha = reveal * presence * (1 - 0.85 * Math.pow(r01, 2.5));
      let y = TREE_BASE_Y;
      let x = g.x[i];
      let size = g.size[i];
      let colorId: number;
      if (blade > 0) {
        const grow = grassGrowth(t, r01);
        if (grow <= 0.01) continue;
        y += blade * grow * 0.6;
        x += Math.sin(this.elapsed * 1.2 + g.phase[i]) * 0.5 * grow;
        size *= 0.4 + 0.6 * grow;
        alpha *= 0.85;
        colorId = this.grassColorIds[g.color[i]];
      } else {
        alpha *= 0.7;
        colorId = this.soilColorIds[g.color[i]];
      }
      if (!this.project(x, y, g.z[i], false)) continue;
      const id = a.sprite(this.groundGlyphIds[g.glyph[i]], colorId, glyphPx(size * this.projScale), 0);
      // The ground lies under everything standing on it.
      list.push(this.projX, this.projY, this.projDepth + 200, alpha, id, false);
    }
  }

  private collectSprout(progress: Readonly<SceneProgress>): void {
    const grow = sproutGrowth(progress.sprout);
    const alpha = progress.ground * (1 - smoothstep(0, 0.14, progress.growth));
    if (grow <= 0.01 || alpha <= 0.01) return;
    const a = this.atlas;
    // Soft glow around the sprout.
    if (this.project(0, TREE_BASE_Y + SPROUT_HEIGHT * 0.5 * grow, 0, false)) {
      const ctx = this.ctx;
      const x = this.projX / this.dpr;
      const y = this.projY / this.dpr;
      const r = SPROUT_HEIGHT * 1.6 * this.unitPx;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, `rgba(124, 224, 163, ${0.28 * alpha * Math.min(1, grow)})`);
      glow.addColorStop(1, 'rgba(124, 224, 163, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (const s of this.sprout) {
      const y = TREE_BASE_Y + (s.y - TREE_BASE_Y) * grow;
      if (!this.project(s.x * Math.min(1, grow), y, s.z * Math.min(1, grow), true)) continue;
      const id = a.sprite(a.charId(s.char), a.colorId(s.color), glyphPx(s.size * this.projScale * (0.5 + 0.5 * Math.min(1, grow))), 1);
      this.list.push(this.projX, this.projY, this.projDepth, alpha, id, false);
    }
  }

  // ---------- Step 2: tree, sweep, baubles ----------

  private themeShades(theme: ColorThemeId): number[] {
    let ids = this.shadeColorIds.get(theme);
    if (!ids) {
      const { inner, outer } = COLOR_THEMES[theme];
      ids = [];
      for (let i = 0; i < SHADE_LEVELS; i++) ids.push(this.atlas.colorId(mixHex(inner, outer, i / (SHADE_LEVELS - 1))));
      this.shadeColorIds.set(theme, ids);
      this.outerColorIds.set(theme, this.atlas.colorId(mixHex(outer, '#FFFFFF', 0.35)));
    }
    return ids;
  }

  private drawTreeHalo(progress: Readonly<SceneProgress>, theme: ColorThemeId): void {
    const presence = progress.tree * smoothstep(0, 0.7, progress.growth);
    if (presence < 0.01) return;
    const ctx = this.ctx;
    const [r, g, b] = hexToRgb(COLOR_THEMES[theme].outer);
    const x = this.cx;
    const y = this.cy - 10 * this.unitPx;
    const radius = TREE_HEIGHT * 0.62 * this.unitPx;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.07 * presence})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  private collectTree(progress: Readonly<SceneProgress>, theme: ColorThemeId): void {
    const presence = progress.tree;
    if (presence < 0.01) return;
    const g = progress.growth;
    const growing = g < 1;
    const shades = this.themeShades(theme);
    const p = this.tree;
    const a = this.atlas;
    const list = this.list;
    const t = this.elapsed;
    const n = Math.min(this.treeCount, p.count);
    const cosR = Math.cos(this.rotY);
    const sinR = Math.sin(this.rotY);
    const fov = this.fov;
    const dpr = this.dpr;
    const cx = this.cx;
    const cy = this.cy;

    for (let i = 0; i < n; i++) {
      const hN = p.h[i];
      const reveal = growing ? foliageReveal(g, hN) : 1;
      if (reveal <= 0.01) continue;
      let shade = p.shade[i];
      let x = p.x[i];
      let z = p.z[i];
      const y = p.y[i];
      // Wind: branch tips move most, the trunk not at all.
      if (p.trunk[i] === 0) {
        const w = 0.9 * shade * (0.4 + hN);
        x += Math.sin(t * 1.3 + p.phase[i] + hN * 2) * w;
        z += Math.cos(t * 1.05 + p.phase[i] * 1.3) * w * 0.7;
      }
      if (reveal < 1) {
        // Freshly reached by the sweep: slightly outside, lighter, smaller.
        const out = 1 + (1 - reveal) * 0.25;
        x *= out;
        z *= out;
        shade = Math.min(1, shade + (1 - reveal) * 0.8);
      }
      const rx = x * cosR - z * sinR;
      const rz1 = x * sinR + z * cosR;
      const front = rz1 / TREE_MAX_RADIUS;
      // Deep inside and on the far side: hidden behind the near foliage, not worth a draw call.
      if (front < -0.15 && shade < 0.45 && p.trunk[i] === 0) continue;
      const ry = y * COS_T - rz1 * SIN_T;
      const depth = CAM_DIST - (y * SIN_T + rz1 * COS_T);
      const scale = (fov / depth) * dpr;
      const light = 0.42 + 0.58 * Math.min(1, Math.max(0, front * 0.5 + 0.5));
      let alpha: number;
      let colorId: number;
      let glow = 0;
      if (p.trunk[i] === 1) {
        colorId = this.trunkColorIds[Math.min(2, Math.floor(shade * 3))];
        alpha = 0.9 * light;
      } else if (p.snow[i] === 1) {
        colorId = this.snowTipColorId;
        alpha = 0.85 * light;
      } else {
        const level = Math.min(SHADE_LEVELS - 1, Math.floor(shade * SHADE_LEVELS));
        colorId = shades[level];
        alpha = (0.6 + 0.4 * shade) * light;
        if (level >= 7) glow = 1;
      }
      alpha *= reveal * presence;
      if (alpha < 0.04) continue;
      const size = p.size[i] * scale * (0.5 + 0.5 * reveal);
      const id = a.sprite(this.treeGlyphIds[p.glyph[i]], colorId, glyphPx(size), glow);
      list.push((cx + rx * (fov / depth)) * dpr, (cy - ry * (fov / depth)) * dpr, depth, alpha, id, false);
    }
  }

  private collectOrnaments(progress: Readonly<SceneProgress>): void {
    if (progress.tree < 0.01 || progress.growth <= 0) return;
    const a = this.atlas;
    const color = a.colorId(ORNAMENT_COLOR);
    const total = this.ornaments.length;
    for (const o of this.ornaments) {
      const pop = ornamentReveal(progress.growth, o.order, total);
      if (pop <= 0.01) continue;
      if (!this.project(o.x, o.y, o.z, true)) continue;
      const front = Math.min(1, Math.max(0, this.projFront / TREE_MAX_RADIUS * 0.5 + 0.5));
      const alpha = Math.min(1, pop) * progress.tree * (0.5 + 0.5 * front);
      const px = 5.2 * this.projScale * pop;
      this.list.push(this.projX, this.projY, this.projDepth - 2, alpha, a.ball(color, glyphPx(px)), false);
    }
  }

  /** The glowing ring that climbs the tree in a spiral while the foliage forms. */
  private collectSweep(progress: Readonly<SceneProgress>, theme: ColorThemeId): void {
    const glow = sweepGlow(progress.growth) * progress.tree;
    if (glow <= 0.01) return;
    this.themeShades(theme);
    const a = this.atlas;
    const outer = this.outerColorIds.get(theme)!;
    const white = a.colorId('#F4FFF8');
    const star = a.charId('*');
    const plus = a.charId('+');
    const dot = a.charId('.');
    const front = sweepHeight(progress.growth);
    const head = progress.growth * Math.PI * 2 * 6;
    const shape = this.shape;
    const radiusAt = (y: number, ang: number) => Math.max(shape.radiusAt(y, ang), shape.trunkRadius) * 1.12 + 3;

    const trail = 64;
    for (let strand = 0; strand < 2; strand++) {
      for (let k = 0; k < trail; k++) {
        const h = Math.min(1, front) - k * 0.0065;
        if (h < 0) break;
        const y = TREE_BASE_Y + h * TREE_HEIGHT;
        const ang = head + strand * Math.PI - k * 0.16;
        const r = radiusAt(y, ang);
        if (!this.project(Math.cos(ang) * r, y, Math.sin(ang) * r, true)) continue;
        const fade = Math.pow(1 - k / trail, 1.6);
        const glyph = k < 3 ? star : k < 22 ? plus : dot;
        const color = k < 8 ? white : outer;
        const id = a.sprite(glyph, color, glyphPx((k < 3 ? 6 : 4.5) * this.projScale), 2);
        this.list.push(this.projX, this.projY, this.projDepth, glow * fade, id, true);
      }
    }
    // The ring itself at the sweep front.
    const y = TREE_BASE_Y + Math.min(1, front) * TREE_HEIGHT;
    const pts = 44;
    for (let i = 0; i < pts; i++) {
      const ang = (i / pts) * Math.PI * 2;
      const r = radiusAt(y, ang);
      if (!this.project(Math.cos(ang) * r, y, Math.sin(ang) * r, true)) continue;
      const id = a.sprite(dot, outer, glyphPx(4.5 * this.projScale), 2);
      this.list.push(this.projX, this.projY, this.projDepth, glow * 0.55, id, true);
    }
  }

  // ---------- Step 3 ----------

  private drawTopStar(progress: Readonly<SceneProgress>): void {
    const tip = this.shape.tip();
    if (!this.project(tip.x, TREE_TOP_Y + 9, tip.z, true)) return;
    const appear = smoothstep(0, 1, progress.star);
    const flash = progress.starFlash;
    const ctx = this.lctx;
    const x = this.projX;
    const y = this.projY;
    const r = 8 * this.projScale * appear * (1 + 0.45 * flash);
    if (r < 0.5) return;
    const color = mixHex(STAR_COLOR, '#FFFFFF', flash * 0.8);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Halo.
    const halo = r * (3 + 3 * flash);
    const hg = ctx.createRadialGradient(x, y, 0, x, y, halo);
    hg.addColorStop(0, `rgba(255, 232, 163, ${(0.3 + 0.45 * flash) * appear})`);
    hg.addColorStop(1, 'rgba(255, 232, 163, 0)');
    ctx.fillStyle = hg;
    ctx.fillRect(x - halo, y - halo, halo * 2, halo * 2);
    // Cross rays.
    const ray = r * (2.3 + 3.6 * flash);
    const width = Math.max(1, r * (0.1 + 0.06 * flash));
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const lg = ctx.createLinearGradient(x, y, x + dx * ray, y + dy * ray);
      lg.addColorStop(0, `rgba(255, 244, 214, ${(0.75 + 0.25 * flash) * appear})`);
      lg.addColorStop(1, 'rgba(255, 244, 214, 0)');
      ctx.fillStyle = lg;
      if (dx !== 0) ctx.fillRect(x, y - width / 2, dx * ray, width);
      else ctx.fillRect(x - width / 2, y, width, dy * ray);
    }
    // Five-pointed star.
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = appear;
    ctx.shadowColor = STAR_COLOR;
    ctx.shadowBlur = r * (0.8 + flash);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = x + Math.cos(ang) * rr;
      const py = y + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------- Steps 4-6 placeholders (G4 replaces them) ----------

  private collectPlaceholders(progress: Readonly<SceneProgress>): void {
    const a = this.atlas;
    const push = (p: GlyphParticle, x: number, y: number, z: number, spin: boolean, alpha: number, size: number, color: string, lighter: boolean) => {
      if (alpha <= 0.02 || !this.project(x, y, z, spin)) return;
      const id = a.sprite(a.charId(p.char), a.colorId(color), glyphPx(size * 0.55 * this.projScale), lighter ? 2 : 0);
      this.list.push(this.projX, this.projY, this.projDepth, alpha, id, lighter);
    };
    if (progress.lights > 0.01) {
      for (const p of this.lightsParticles) {
        const t = p.t ?? 0;
        const l = smoothstep(0, 1, (progress.lights - (1 - t) * 0.78) / 0.22);
        const twinkle = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(this.elapsed * 3 + p.phase));
        push(p, p.x, p.y, p.z, true, (p.alpha ?? 1) * l * twinkle, p.baseSize * 1.8 * (0.7 + 0.3 * l), LIGHT_PALETTE[(p.paletteIndex ?? 0) % LIGHT_PALETTE.length], true);
      }
    }
    if (progress.gifts > 0.01) {
      const g = smoothstep(0, 1, progress.gifts);
      for (const p of this.giftsParticles) {
        push(p, p.x * 1.5, p.y - (1 - g) * 20, p.z * 1.5, true, (p.alpha ?? 0.85) * g, p.baseSize * (0.65 + 0.35 * g), p.color, false);
      }
    }
    if (progress.aurora > 0.01) {
      const au = smoothstep(0, 1, progress.aurora);
      for (const p of this.auroraParticles) {
        const y = p.y + Math.sin(this.elapsed * 1.9 + p.phase) * 16;
        const z = p.z + Math.cos(this.elapsed * 1.4 + p.phase) * 14;
        push(p, p.x, y, z, false, (p.alpha ?? 0.6) * au * (0.62 + 0.38 * Math.sin(this.elapsed * 2.4 + p.phase)), p.baseSize, p.color, true);
      }
    }
  }

  // ---------- Drawing ----------

  private drawList(): void {
    const list = this.list;
    list.sort();
    const ctx = this.lctx;
    const a = this.atlas;
    const img = a.source();
    const { sx, sy, sw, sh } = a;
    let lighter = 0;
    ctx.globalCompositeOperation = 'source-over';
    for (let k = 0; k < list.n; k++) {
      const i = list.order[k];
      const id = list.sprite[i];
      const l = list.lighter[i];
      if (l !== lighter) {
        ctx.globalCompositeOperation = l ? 'lighter' : 'source-over';
        lighter = l;
      }
      ctx.globalAlpha = list.alpha[i];
      const w = sw[id];
      const h = sh[id];
      ctx.drawImage(img, sx[id], sy[id], w, h, list.x[i] - w / 2, list.y[i] - h / 2, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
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
    ctx.globalAlpha = 0.3;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.bloom, 0, 0, this.canvas.width, this.canvas.height);
    ctx.globalAlpha = 0.35;
    ctx.drawImage(this.bloomSmall, 0, 0, this.canvas.width, this.canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private renderSkyPlaceholder(level: number): void {
    const ctx = this.ctx;
    const cx = this.width * 0.32;
    const cy = this.height * 0.2;
    const pts = SKY_PLACEHOLDER.map(([dx, dy]) => [cx + dx * this.width, cy + dy * this.width] as const);
    const a = smoothstep(0, 1, level);
    ctx.save();
    ctx.globalAlpha = 0.5 * a;
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 12px ${GLYPH_FONT_FAMILY}`;
    for (const [x, y] of pts) ctx.fillText('*', x, y);
    ctx.restore();
  }

  public destroy(): void {
    window.removeEventListener('resize', this.handleResize);
  }
}
