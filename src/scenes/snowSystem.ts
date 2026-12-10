import { GlyphParticle } from '../types';

const SNOW_CHARS = ['*', '.', '+', 'o', '*'] as const;

interface SnowFlake extends GlyphParticle {
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  originX: number;
  originZ: number;
}

export class SnowSystem {
  private readonly flakes: SnowFlake[] = [];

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
    // Speed ramps up noticeably during State 5 blizzard
    const speedBoost = 1 + intensity * 1.45;
    const activeCount = Math.max(24, Math.floor(this.flakes.length * intensity));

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
    const activeCount = Math.max(24, Math.floor(this.flakes.length * intensity));
    for (let i = 0; i < activeCount; i++) {
      out.push(this.flakes[i]);
    }
  }
}
