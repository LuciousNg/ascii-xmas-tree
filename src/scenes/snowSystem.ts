import { GlyphParticle } from '../types';

const SNOW_CHARS = ['*', '.', '+', 'o', '*'] as const;
const FINGER_SNOW_CHARS = ['·', '.', '*', '+', '✧'] as const;
const FINGER_SNOW_COLORS = ['#f8fafc', '#e0f2fe', '#bae6fd', '#fef9c3'] as const;
const FONT_FAMILY = "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace";

interface SnowFlake extends GlyphParticle {
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  originX: number;
  originZ: number;
}

interface FingerSnowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  char: string;
  color: string;
  phase: number;
}

export class SnowSystem {
  private readonly flakes: SnowFlake[] = [];
  private readonly fingerFlakes: FingerSnowParticle[] = [];
  private spawnAccumulator = 0;

  constructor(maxFlakes = 280) {
    for (let i = 0; i < maxFlakes; i++) {
      const x = (Math.random() - 0.5) * 440;
      const z = (Math.random() - 0.5) * 440;
      const y = -125 + Math.random() * 310;
      const isHero = i % 5 === 0;

      this.flakes.push({
        x,
        y,
        z,
        originX: x,
        originZ: z,
        char: SNOW_CHARS[i % SNOW_CHARS.length],
        color: isHero ? '#ffffff' : '#bae6fd',
        baseSize: isHero ? 12.5 : 8.5 + Math.random() * 3,
        group: 'snow',
        phase: Math.random() * Math.PI * 2,
        alpha: 0.45 + Math.random() * 0.45,
        glow: isHero ? 0.7 : 0.25,
        speedY: 18 + Math.random() * 26,
        swayAmp: 6 + Math.random() * 14,
        swaySpeed: 0.7 + Math.random() * 1.3,
      });
    }
  }

  public update(dt: number, elapsed: number, intensity: number): void {
    const speedBoost = 1 + intensity * 1.35;
    const activeCount = Math.max(20, Math.floor(this.flakes.length * intensity));

    for (let i = 0; i < activeCount; i++) {
      const f = this.flakes[i];
      f.y -= f.speedY * speedBoost * dt;
      f.x = f.originX + Math.sin(elapsed * f.swaySpeed + f.phase) * f.swayAmp;
      f.z = f.originZ + Math.cos(elapsed * f.swaySpeed * 0.8 + f.phase) * (f.swayAmp * 0.6);

      if (f.y < -126) {
        f.y = 185 + Math.random() * 20;
        f.originX = (Math.random() - 0.5) * 440;
        f.originZ = (Math.random() - 0.5) * 440;
      }
    }
  }

  public appendActive(out: GlyphParticle[], intensity: number): void {
    const activeCount = Math.max(20, Math.floor(this.flakes.length * intensity));
    for (let i = 0; i < activeCount; i++) {
      out.push(this.flakes[i]);
    }
  }

  /**
   * Emits soft sparkle snow particles at the finger screen position while active,
   * and updates all existing particles until they fade out or hit the bottom.
   */
  public updateFingerSnow(
    dt: number,
    elapsed: number,
    width: number,
    height: number,
    emitting: boolean,
    pointerNorm: { x: number; y: number } | null
  ): void {
    if (emitting && pointerNorm) {
      this.spawnAccumulator += dt * 42; // ~42 delicate particles/sec
      const px = pointerNorm.x * width;
      const py = pointerNorm.y * height;

      while (this.spawnAccumulator >= 1 && this.fingerFlakes.length < 220) {
        this.spawnAccumulator -= 1;
        const idx = Math.floor(Math.random() * FINGER_SNOW_CHARS.length);
        const colorIdx = Math.floor(Math.random() * FINGER_SNOW_COLORS.length);
        this.fingerFlakes.push({
          x: px + (Math.random() - 0.5) * 26,
          y: py + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 24,
          vy: 42 + Math.random() * 58,
          life: 0,
          maxLife: 2.2 + Math.random() * 1.4,
          size: 8.5 + Math.random() * 3.5,
          char: FINGER_SNOW_CHARS[idx],
          color: FINGER_SNOW_COLORS[colorIdx],
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else {
      this.spawnAccumulator = 0;
    }

    for (let i = this.fingerFlakes.length - 1; i >= 0; i--) {
      const f = this.fingerFlakes[i];
      f.life += dt;
      f.vy += 18 * dt; // Gentle gravity
      f.x += (f.vx + Math.sin(elapsed * 2.6 + f.phase) * 14) * dt;
      f.y += f.vy * dt;

      if (f.life >= f.maxLife || f.y > height + 20) {
        this.fingerFlakes.splice(i, 1);
      }
    }
  }

  public renderFingerSnow(ctx: CanvasRenderingContext2D, elapsed: number, height: number): void {
    if (this.fingerFlakes.length === 0) return;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 4;

    for (let i = 0; i < this.fingerFlakes.length; i++) {
      const f = this.fingerFlakes[i];
      const lifeRatio = f.life / f.maxLife;
      const fadeIn = Math.min(1, f.life / 0.12);
      const fadeOut = Math.max(0, 1 - Math.pow(lifeRatio, 1.6));
      const bottomFade = Math.max(0, Math.min(1, (height - f.y) / 60));
      const softTwinkle = 0.65 + 0.35 * Math.sin(elapsed * 5.2 + f.phase);
      const alpha = 0.72 * fadeIn * fadeOut * bottomFade * softTwinkle;

      if (alpha <= 0.02) continue;

      ctx.font = `500 ${Math.round(f.size)}px ${FONT_FAMILY}`;
      ctx.fillStyle = f.color;
      ctx.shadowColor = f.color;
      ctx.globalAlpha = alpha;
      ctx.fillText(f.char, f.x, f.y);
    }

    ctx.restore();
  }
}
