import { createGiftsParticles } from './scenes/giftsLayer';
import { createGroundParticles } from './scenes/groundLayer';
import { createLightsParticles } from './scenes/lightsLayer';
import { createReindeerParticles } from './scenes/reindeerLayer';
import { SnowSystem } from './scenes/snowSystem';
import { createTreeParticles } from './scenes/treeLayer';
import { GlyphParticle, SceneProgress } from './types';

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

const BG_COLOR = '#07090d';
const FONT_FAMILY = "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace";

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

  private readonly groundParticles: GlyphParticle[];
  private readonly treeParticles: GlyphParticle[];
  private readonly lightsParticles: GlyphParticle[];
  private readonly giftsParticles: GlyphParticle[];
  private readonly reindeerParticles: GlyphParticle[];
  private readonly snowSystem: SnowSystem;

  private readonly activePool: GlyphParticle[] = [];
  private readonly projectedPool: ProjectedParticle[] = [];

  private elapsed = 0;
  private readonly handleResize: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D context for AsciiRenderer');
    }
    this.ctx = context;

    this.groundParticles = createGroundParticles();
    this.treeParticles = createTreeParticles();
    this.lightsParticles = createLightsParticles();
    this.giftsParticles = createGiftsParticles();
    this.reindeerParticles = createReindeerParticles();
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

  public render(dt: number, progress: Readonly<SceneProgress>): void {
    this.elapsed += dt;
    this.snowSystem.update(dt, this.elapsed, progress.snowIntensity);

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
    const bgGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, minDim * 0.52);
    bgGlow.addColorStop(0, progress.lights > 0.2 ? 'rgba(16, 185, 129, 0.09)' : 'rgba(14, 165, 233, 0.06)');
    bgGlow.addColorStop(0.55, 'rgba(15, 23, 42, 0.03)');
    bgGlow.addColorStop(1, 'rgba(7, 9, 13, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, this.width, this.height);

    // Gather active particles
    this.activePool.length = 0;
    if (progress.ground > 0.01) {
      for (const p of this.groundParticles) this.activePool.push(p);
    }
    if (progress.tree > 0.01) {
      for (const p of this.treeParticles) this.activePool.push(p);
    }
    if (progress.lights > 0.01) {
      for (const p of this.lightsParticles) this.activePool.push(p);
    }
    if (progress.gifts > 0.01) {
      for (const p of this.giftsParticles) this.activePool.push(p);
    }
    if (progress.reindeer > 0.01) {
      for (const p of this.reindeerParticles) this.activePool.push(p);
    }
    this.snowSystem.appendActive(this.activePool, progress.snowIntensity);

    // Camera & rotation parameters
    const sceneScale = Math.max(0.65, Math.min(1.35, minDim / 680));
    const fov = 520 * sceneScale;
    const cameraDistance = 420;
    const tiltX = 0.22; // Slight downward look angle
    const cosTilt = Math.cos(tiltX);
    const sinTilt = Math.sin(tiltX);

    const mainRotY = this.elapsed * 0.42;
    const groundRotY = this.elapsed * 0.16;

    this.projectedPool.length = 0;

    for (let i = 0; i < this.activePool.length; i++) {
      const p = this.activePool[i];
      let x = p.x;
      let y = p.y;
      let z = p.z;
      let alpha = p.alpha ?? 0.85;
      let size = p.baseSize;
      let glow = p.glow ?? 0.2;

      // Apply per-group animation & smooth state interpolation
      if (p.group === 'ground') {
        alpha *= progress.ground * (0.85 + 0.15 * Math.sin(this.elapsed * 2 + p.phase));
      } else if (p.group === 'tree') {
        const t = p.t ?? 0;
        const reveal = Math.max(0, Math.min(1, (progress.tree - t * 0.65) / 0.35));
        if (reveal <= 0.01) continue;
        // Spiral swirl while building up
        const swirl = (1 - reveal) * 2.2;
        const cs = Math.cos(swirl);
        const ss = Math.sin(swirl);
        const sx = x * cs - z * ss;
        const sz = x * ss + z * cs;
        x = sx * (0.35 + 0.65 * reveal);
        z = sz * (0.35 + 0.65 * reveal);
        y -= (1 - reveal) * 24;
        alpha *= reveal;
      } else if (p.group === 'star') {
        const starReveal = Math.max(0, Math.min(1, (progress.tree - 0.68) / 0.32));
        if (starReveal <= 0.01) continue;
        const pulse = 0.88 + 0.22 * Math.sin(this.elapsed * 4 + p.phase);
        size *= starReveal * pulse;
        alpha *= starReveal;
      } else if (p.group === 'lights') {
        const l = smoothstep(progress.lights);
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.elapsed * 4.8 + p.phase));
        alpha *= l * twinkle;
        size *= (0.7 + 0.3 * l) * (0.85 + 0.3 * twinkle);
        glow *= l * twinkle;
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
      } else if (p.group === 'snow') {
        alpha *= 0.5 + 0.5 * progress.snowIntensity;
      }

      if (alpha <= 0.02) continue;

      // Rotate around Y
      const rotY = p.group === 'ground' ? groundRotY : p.group === 'snow' ? mainRotY * 0.2 : mainRotY;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const rx = x * cosY - z * sinY;
      const rz1 = x * sinY + z * cosY;

      // Tilt around X (camera elevation)
      const ry = y * cosTilt - rz1 * sinTilt;
      const rz = y * sinTilt + rz1 * cosTilt;

      const depth = cameraDistance - rz;
      if (depth <= 45) continue;

      const projScale = fov / depth;
      const sx = cx + rx * projScale;
      const sy = cy - ry * projScale;

      // Cull off-screen glyphs
      if (sx < -40 || sx > this.width + 40 || sy < -40 || sy > this.height + 40) {
        continue;
      }

      // Depth attenuation
      const depthFade = Math.max(0.28, Math.min(1.15, 420 / depth));
      this.projectedPool.push({
        sx,
        sy,
        depth,
        size: size * projScale,
        alpha: Math.min(1, alpha * depthFade),
        char: p.char,
        color: p.color,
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

      // Additive glow pass for hero particles (star, lights, Rudolph nose, bright snow)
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
  }

  public destroy(): void {
    window.removeEventListener('resize', this.handleResize);
  }
}
