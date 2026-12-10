import { Point2D } from './gestureRecognizer';
import { createAuroraParticles } from './scenes/auroraLayer';
import { createGiftsParticles } from './scenes/giftsLayer';
import { createGroundParticles } from './scenes/groundLayer';
import { createIdleParticles } from './scenes/idleLayer';
import { createLightsParticles } from './scenes/lightsLayer';
import { MeteorSystem } from './scenes/meteorsLayer';
import { createReindeerParticles } from './scenes/reindeerLayer';
import { SnowSystem } from './scenes/snowSystem';
import { createTreeParticles } from './scenes/treeLayer';
import { ColorThemeId, GlyphParticle, SceneProgress } from './types';

interface ProjectedParticle {
  sx: number;
  sy: number;
  depth: number;
  size: number;
  alpha: number;
  char: string;
  color: string;
  glow: number;
}

export interface SprinkleInput {
  emitting: boolean;
  pointer: Point2D | null;
}

const BG_COLOR = '#07090d';
const FONT_FAMILY = "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace";

const THEME_TREE_COLORS: Record<ColorThemeId, readonly string[]> = {
  0: ['#10b981', '#34d399', '#2dd4bf', '#6ee7b7', '#059669'],
  1: ['#38bdf8', '#7dd3fc', '#bae6fd', '#e0f2fe', '#94a3b8'],
  2: ['#fbbf24', '#f59e0b', '#fcd34d', '#fde68a', '#d97706'],
};

const THEME_LIGHT_PALETTES: Record<ColorThemeId, readonly string[]> = {
  0: ['#ff4d6d', '#ffd166', '#38bdf8', '#e879f9', '#fb923c', '#4ade80'],
  1: ['#e0f2fe', '#7dd3fc', '#a5f3fc', '#c4b5fd', '#ffffff', '#38bdf8'],
  2: ['#fef08a', '#fbbf24', '#fb923c', '#f87171', '#fde047', '#ffffff'],
};

const THEME_STAR_COLORS: Record<ColorThemeId, string> = {
  0: '#fef08a',
  1: '#e0f2fe',
  2: '#fde047',
};

function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

export class AsciiRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  private width = 0;
  private height = 0;
  private dpr = 1;

  private readonly idleParticles: GlyphParticle[];
  private readonly groundParticles: GlyphParticle[];
  private readonly treeParticles: GlyphParticle[];
  private readonly lightsParticles: GlyphParticle[];
  private readonly giftsParticles: GlyphParticle[];
  private readonly reindeerParticles: GlyphParticle[];
  private readonly auroraParticles: GlyphParticle[];
  private readonly meteorSystem: MeteorSystem;
  private readonly snowSystem: SnowSystem;

  private readonly activePool: GlyphParticle[] = [];
  private readonly projectedPool: ProjectedParticle[] = [];

  private elapsed = 0;
  private mainRotY = 0;
  private groundRotY = 0;
  private readonly handleResize: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D context for AsciiRenderer');
    }
    this.ctx = context;

    this.idleParticles = createIdleParticles();
    this.groundParticles = createGroundParticles();
    this.treeParticles = createTreeParticles();
    this.lightsParticles = createLightsParticles();
    this.giftsParticles = createGiftsParticles();
    this.reindeerParticles = createReindeerParticles();
    this.auroraParticles = createAuroraParticles();
    this.meteorSystem = new MeteorSystem(7);
    this.snowSystem = new SnowSystem(280);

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
  }

  public render(
    dt: number,
    progress: Readonly<SceneProgress>,
    theme: ColorThemeId,
    sprinkle: SprinkleInput
  ): void {
    this.elapsed += dt;
    this.mainRotY += dt * 0.42;
    this.groundRotY += dt * 0.16;

    this.snowSystem.update(dt, this.elapsed, progress.snowIntensity);
    this.snowSystem.updateFingerSnow(
      dt,
      this.elapsed,
      this.width,
      this.height,
      sprinkle.emitting,
      sprinkle.pointer
    );
    this.meteorSystem.update(dt, progress.meteors > 0.02);

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Deep night background
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle radial hologram glow behind the tree
    const cx = this.width * 0.5;
    const cy = this.height * 0.52;
    const minDim = Math.min(this.width, this.height);
    const bgGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, minDim * 0.55);
    if (progress.aurora > 0.25) {
      bgGlow.addColorStop(0, 'rgba(52, 211, 153, 0.1)');
      bgGlow.addColorStop(0.5, 'rgba(139, 92, 246, 0.05)');
    } else {
      bgGlow.addColorStop(
        0,
        progress.lights > 0.2 ? 'rgba(16, 185, 129, 0.09)' : 'rgba(14, 165, 233, 0.06)'
      );
      bgGlow.addColorStop(0.55, 'rgba(15, 23, 42, 0.03)');
    }
    bgGlow.addColorStop(1, 'rgba(7, 9, 13, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, this.width, this.height);

    // Gather active particles
    this.activePool.length = 0;
    if (progress.idle > 0.01) {
      for (const p of this.idleParticles) this.activePool.push(p);
    }
    if (progress.ground > 0.01) {
      for (const p of this.groundParticles) this.activePool.push(p);
    }
    if (progress.tree > 0.01) {
      for (const p of this.treeParticles) this.activePool.push(p);
    }
    if (progress.lights > 0.01 || progress.sparseLights > 0.01) {
      for (const p of this.lightsParticles) this.activePool.push(p);
    }
    if (progress.gifts > 0.01) {
      for (const p of this.giftsParticles) this.activePool.push(p);
    }
    if (progress.reindeer > 0.01) {
      for (const p of this.reindeerParticles) this.activePool.push(p);
    }
    if (progress.aurora > 0.01) {
      for (const p of this.auroraParticles) this.activePool.push(p);
    }
    if (progress.meteors > 0.01) {
      this.meteorSystem.appendParticles(this.activePool, smoothstep(progress.meteors));
    }
    this.snowSystem.appendActive(this.activePool, progress.snowIntensity);

    // Camera & rotation parameters
    const sceneScale = Math.max(0.65, Math.min(1.35, minDim / 680));
    const fov = 520 * sceneScale;
    const cameraDistance = 420;
    const tiltX = 0.22;
    const cosTilt = Math.cos(tiltX);
    const sinTilt = Math.sin(tiltX);

    const treePalette = THEME_TREE_COLORS[theme];
    const lightPalette = THEME_LIGHT_PALETTES[theme];
    const starColor = THEME_STAR_COLORS[theme];

    this.projectedPool.length = 0;

    for (let i = 0; i < this.activePool.length; i++) {
      const p = this.activePool[i];
      let x = p.x;
      let y = p.y;
      let z = p.z;
      let alpha = p.alpha ?? 0.85;
      let size = p.baseSize;
      let glow = p.glow ?? 0.2;
      let color = p.color;

      if (p.group === 'idle') {
        const breath = 0.65 + 0.35 * Math.sin(this.elapsed * 1.6 + p.phase);
        alpha *= smoothstep(progress.idle) * breath;
        size *= 0.92 + 0.14 * breath;
      } else if (p.group === 'ground') {
        alpha *= smoothstep(progress.ground) * (0.85 + 0.15 * Math.sin(this.elapsed * 2 + p.phase));
      } else if (p.group === 'tree') {
        const t = p.t ?? 0;
        const reveal = Math.max(0, Math.min(1, (progress.tree - t * 0.65) / 0.35));
        if (reveal <= 0.01) continue;
        const swirl = (1 - reveal) * 2.2;
        const cs = Math.cos(swirl);
        const ss = Math.sin(swirl);
        const sx = x * cs - z * ss;
        const sz = x * ss + z * cs;
        x = sx * (0.35 + 0.65 * reveal);
        z = sz * (0.35 + 0.65 * reveal);
        y -= (1 - reveal) * 24;
        alpha *= reveal;
        if (color !== '#b45309') {
          color = treePalette[i % treePalette.length];
        }
      } else if (p.group === 'star') {
        const starReveal = Math.max(0, Math.min(1, (progress.tree - 0.68) / 0.32));
        if (starReveal <= 0.01) continue;
        // One-shot flash burst when ornaments reach the top in State 3, then steady normal light
        const flash = progress.starFlash;
        size *= starReveal * (1 + flash * 0.72);
        alpha *= starReveal * Math.min(1, 0.88 + flash * 0.2);
        glow = Math.min(1, 0.5 + flash * 0.5);
        color = flash > 0.25 ? '#ffffff' : starColor;
      } else if (p.group === 'lights') {
        const t = p.t ?? 0;
        const isSparseOrnament = (p.paletteIndex ?? 0) === 0 || (p.paletteIndex ?? 0) === 3;
        const sparseLevel = isSparseOrnament ? progress.sparseLights * 0.78 : 0;
        const climbLevel =
          progress.lights > 0.01 ? smoothstep((progress.lights - t * 0.78) / 0.22) : 0;
        const l = Math.max(sparseLevel, climbLevel);
        if (l <= 0.02) continue;

        const baseTwinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.elapsed * 4.5 + p.phase));
        const waveChase = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(this.elapsed * 7.2 - t * 10));
        const twinkle = baseTwinkle * (1 - progress.meteors) + waveChase * progress.meteors;

        alpha *= l * twinkle;
        size *= (0.72 + 0.28 * l) * (0.85 + 0.28 * twinkle);
        glow *= l * twinkle;
        color = lightPalette[(p.paletteIndex ?? 0) % lightPalette.length];
      } else if (p.group === 'gifts') {
        const g = smoothstep(progress.gifts);
        y -= (1 - g) * 20;
        alpha *= g;
        size *= 0.65 + 0.35 * g;
      } else if (p.group === 'reindeer') {
        const r = smoothstep(progress.reindeer);
        y += Math.sin(this.elapsed * 2.2 + p.phase * 0.2) * 1.2 - (1 - r) * 16;
        alpha *= r;
        size *= 0.72 + 0.28 * r;
      } else if (p.group === 'aurora') {
        const a = smoothstep(progress.aurora);
        y += Math.sin(this.elapsed * 1.9 + p.phase) * 16;
        z += Math.cos(this.elapsed * 1.4 + p.phase) * 14;
        alpha *= a * (0.62 + 0.38 * Math.sin(this.elapsed * 2.4 + p.phase));
      } else if (p.group === 'snow') {
        alpha *= 0.45 + 0.55 * progress.snowIntensity;
      }

      if (alpha <= 0.02) continue;

      let rx = x;
      let rz1 = z;
      if (p.group !== 'meteors' && p.group !== 'aurora') {
        const rotY =
          p.group === 'ground'
            ? this.groundRotY
            : p.group === 'snow' || p.group === 'idle'
              ? this.mainRotY * 0.25
              : this.mainRotY;
        const cosY = Math.cos(rotY);
        const sinY = Math.sin(rotY);
        rx = x * cosY - z * sinY;
        rz1 = x * sinY + z * cosY;
      }

      const ry = y * cosTilt - rz1 * sinTilt;
      const rz = y * sinTilt + rz1 * cosTilt;

      const depth = cameraDistance - rz;
      if (depth <= 45) continue;

      const projScale = fov / depth;
      const sx = cx + rx * projScale;
      const sy = cy - ry * projScale;

      if (sx < -40 || sx > this.width + 40 || sy < -40 || sy > this.height + 40) {
        continue;
      }

      const depthFade = Math.max(0.28, Math.min(1.15, 420 / depth));
      this.projectedPool.push({
        sx,
        sy,
        depth,
        size: size * projScale,
        alpha: Math.min(1, alpha * depthFade),
        char: p.char,
        color,
        glow,
      });
    }

    // Painter's algorithm: draw farthest particles first
    this.projectedPool.sort((a, b) => b.depth - a.depth);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < this.projectedPool.length; i++) {
      const pt = this.projectedPool[i];
      const fontSize = Math.max(7, Math.round(pt.size));

      if (pt.glow >= 0.6) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.font = `700 ${Math.round(fontSize * 1.45)}px ${FONT_FAMILY}`;
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = pt.alpha * 0.28;
        ctx.fillText(pt.char, pt.sx, pt.sy);
      }

      ctx.globalCompositeOperation = pt.glow >= 0.45 ? 'lighter' : 'source-over';
      ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`;
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = pt.alpha;
      ctx.fillText(pt.char, pt.sx, pt.sy);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Render finger-tracked delicate snow in screen space on top
    this.snowSystem.renderFingerSnow(ctx, this.elapsed, this.height);
  }

  public destroy(): void {
    window.removeEventListener('resize', this.handleResize);
  }
}
