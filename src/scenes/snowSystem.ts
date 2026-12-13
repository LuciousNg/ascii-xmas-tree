import { mulberry32 } from './random';

/** Sprinkled snow: tiny glittering flakes, at most this many at once (fewer at low quality). */
export const SPRINKLE_MAX = 250;
export const SPRINKLE_MAX_LOW = 150;
/** New flakes a second while the hand sprinkles. */
const SPRINKLE_RATE = 48;
/** Glyphs from small to large, and their colors (white, ice, pale gold). */
export const SPRINKLE_GLYPHS = ['.', '+', '*'] as const;
export const SPRINKLE_COLORS = ['#FFFFFF', '#DDF0FF', '#FFF3C4'] as const;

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

export interface SprinkleFlake {
  /** CSS px, y from the top. */
  x: number;
  y: number;
  /** Fall speed, window heights a second. */
  vy: number;
  /** Side to side sway: size in px, speed, phase. */
  sway: number;
  swaySpeed: number;
  phase: number;
  /** Index into SPRINKLE_GLYPHS and SPRINKLE_COLORS. */
  glyph: number;
  color: number;
  twinkle: number;
}

export class SnowSystem {
  public readonly flakes: Flake[] = [];
  public readonly sprinkle: SprinkleFlake[] = [];
  private spawnAccumulator = 0;
  private readonly rng = mulberry32(905);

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
   * While the hand sprinkles (x01 is its horizontal position, 0..1, already mirrored), new
   * flakes start just above the top edge under it, spread a little; the column follows the
   * hand. With the hand down no new flake starts and the falling ones finish their fall.
   */
  public updateSprinkle(dt: number, width: number, height: number, x01: number | null, max = SPRINKLE_MAX): void {
    const rng = this.rng;
    if (x01 !== null) {
      this.spawnAccumulator += dt * SPRINKLE_RATE;
      while (this.spawnAccumulator >= 1) {
        this.spawnAccumulator -= 1;
        if (this.sprinkle.length >= max) continue;
        const big = rng();
        this.sprinkle.push({
          x: x01 * width + (rng() + rng() + rng() - 1.5) * 22,
          y: -4 - rng() * 10,
          vy: 0.11 + 0.07 * rng(),
          sway: 4 + 10 * rng(),
          swaySpeed: 1.2 + 1.6 * rng(),
          phase: rng() * Math.PI * 2,
          glyph: big < 0.62 ? 0 : big < 0.88 ? 1 : 2,
          color: Math.floor(rng() * SPRINKLE_COLORS.length),
          twinkle: 3 + 5 * rng(),
        });
      }
    } else {
      this.spawnAccumulator = 0;
    }
    const list = this.sprinkle;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      f.y += f.vy * height * dt;
      if (f.y > height + 12) {
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  }

  public clearSprinkle(): void {
    this.sprinkle.length = 0;
    this.spawnAccumulator = 0;
  }
}
