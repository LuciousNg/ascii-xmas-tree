import { mulberry32 } from './random';

const FINGER_SNOW_CHARS = ['.', '.', '*', '+', '*'] as const;
const FINGER_SNOW_COLORS = ['#f8fafc', '#e0f2fe', '#bae6fd', '#fef9c3'] as const;
const FONT_FAMILY = "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace";

/** Three depths of falling snow: far is small, slow and faint; near is larger and faster. */
export interface SnowLayerSpec {
  count: number;
  /** Fall speed in viewport heights per second. */
  speed: number;
  /** Glyph size in px at a 720 px tall window. */
  size: number;
  alpha: number;
  char: string;
}

export const SNOW_LAYERS: readonly SnowLayerSpec[] = [
  { count: 80, speed: 0.022, size: 4.5, alpha: 0.3, char: '.' },
  { count: 50, speed: 0.045, size: 6.5, alpha: 0.5, char: '.' },
  { count: 18, speed: 0.085, size: 8, alpha: 0.7, char: '*' },
];

export interface Flake {
  layer: number;
  /** Viewport fractions, y from the top. */
  x: number;
  y: number;
  speed: number;
  sway: number;
  phase: number;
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
  public readonly flakes: Flake[] = [];
  private readonly fingerFlakes: FingerSnowParticle[] = [];
  private spawnAccumulator = 0;

  constructor(seed = 77) {
    const rng = mulberry32(seed);
    SNOW_LAYERS.forEach((spec, layer) => {
      for (let i = 0; i < spec.count; i++) {
        this.flakes.push({
          layer,
          x: rng(),
          y: rng(),
          speed: spec.speed * (0.75 + 0.5 * rng()),
          sway: 0.004 + 0.008 * rng() * (layer + 1),
          phase: rng() * Math.PI * 2,
        });
      }
    });
  }

  public update(dt: number): void {
    for (const f of this.flakes) {
      f.y += f.speed * dt;
      if (f.y > 1.03) {
        f.y -= 1.06;
        f.x = (f.x + 0.37) % 1;
      }
    }
  }

  /**
   * While sprinkling, emits sparkle snow from the top edge of the screen at the hand's
   * horizontal position. Existing flakes keep falling until they leave the screen.
   */
  public updateFingerSnow(
    dt: number,
    elapsed: number,
    width: number,
    height: number,
    pointerX: number | null
  ): void {
    if (pointerX !== null) {
      this.spawnAccumulator += dt * 42; // ~42 delicate particles/sec
      const px = pointerX * width;

      while (this.spawnAccumulator >= 1 && this.fingerFlakes.length < 400) {
        this.spawnAccumulator -= 1;
        const idx = Math.floor(Math.random() * FINGER_SNOW_CHARS.length);
        const colorIdx = Math.floor(Math.random() * FINGER_SNOW_COLORS.length);
        this.fingerFlakes.push({
          x: px + (Math.random() - 0.5) * 60,
          y: -10 - Math.random() * 20,
          vx: (Math.random() - 0.5) * 16,
          vy: 70 + Math.random() * 60,
          life: 0,
          maxLife: 12,
          size: 6.5 + Math.random() * 2.5,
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
