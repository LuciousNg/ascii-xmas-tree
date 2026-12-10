import { GlyphParticle } from '../types';

const SNOW_CHARS = ['*', '.', '+', 'o', '*'] as const;
const SPARKLE_CHARS = ['✦', '✧', '*', '+', '.'] as const;
const SPARKLE_COLORS = ['#ffffff', '#fef08a', '#bae6fd', '#e0f2fe', '#fde68a'] as const;

interface SnowFlake extends GlyphParticle {
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  originX: number;
  originZ: number;
}

export class SnowSystem {
  private readonly flakes: SnowFlake[] = [];
  private readonly sparkles: SnowFlake[] = [];

  constructor(maxFlakes = 280, maxSparkles = 210) {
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

    // Dedicated dense sparkle cascade centered around the tree & reindeer for State 8
    for (let i = 0; i < maxSparkles; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 12 + Math.random() * 165;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = -120 + Math.random() * 315;

      this.sparkles.push({
        x,
        y,
        z,
        originX: x,
        originZ: z,
        char: SPARKLE_CHARS[i % SPARKLE_CHARS.length],
        color: SPARKLE_COLORS[i % SPARKLE_COLORS.length],
        baseSize: i % 3 === 0 ? 15 : 11 + Math.random() * 3,
        group: 'sparkleSnow',
        phase: Math.random() * Math.PI * 2,
        alpha: 0.7 + Math.random() * 0.3,
        glow: 0.92,
        speedY: 28 + Math.random() * 34,
        swayAmp: 10 + Math.random() * 18,
        swaySpeed: 1.1 + Math.random() * 1.6,
      });
    }
  }

  public update(dt: number, elapsed: number, intensity: number, sparkleStrength: number): void {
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

    if (sparkleStrength > 0.01) {
      const sparkleCount = Math.floor(this.sparkles.length * Math.min(1, sparkleStrength * 1.1));
      for (let i = 0; i < sparkleCount; i++) {
        const s = this.sparkles[i];
        s.y -= s.speedY * dt;
        s.x = s.originX + Math.sin(elapsed * s.swaySpeed + s.phase) * s.swayAmp;
        s.z = s.originZ + Math.cos(elapsed * s.swaySpeed * 0.9 + s.phase) * (s.swayAmp * 0.75);

        if (s.y < -126) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 12 + Math.random() * 165;
          s.y = 185 + Math.random() * 25;
          s.originX = Math.cos(angle) * radius;
          s.originZ = Math.sin(angle) * radius;
        }
      }
    }
  }

  public appendActive(out: GlyphParticle[], intensity: number, sparkleStrength: number): void {
    const activeCount = Math.max(20, Math.floor(this.flakes.length * intensity));
    for (let i = 0; i < activeCount; i++) {
      out.push(this.flakes[i]);
    }

    if (sparkleStrength > 0.01) {
      const sparkleCount = Math.floor(this.sparkles.length * Math.min(1, sparkleStrength * 1.1));
      for (let i = 0; i < sparkleCount; i++) {
        out.push(this.sparkles[i]);
      }
    }
  }
}
