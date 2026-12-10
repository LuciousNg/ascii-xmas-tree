import { GlyphParticle } from '../types';

interface Meteor {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

const METEOR_COLORS = ['#fef08a', '#7dd3fc', '#f9a8d4', '#a7f3d0'] as const;
const TAIL_CHARS = ['@', '*', '+', '-', ':', '.'] as const;

export class MeteorSystem {
  private readonly meteors: Meteor[] = [];

  constructor(count = 7) {
    for (let i = 0; i < count; i++) {
      const m = this.spawnMeteor(i);
      // Stagger initial lifetimes so meteors appear continuously
      m.life = (i / count) * m.maxLife;
      this.meteors.push(m);
    }
  }

  private spawnMeteor(idx: number): Meteor {
    const fromLeft = idx % 2 === 0;
    const x = fromLeft ? -220 - Math.random() * 80 : 220 + Math.random() * 80;
    const y = 95 + Math.random() * 95;
    const z = -150 + Math.random() * 110;
    const speed = 150 + Math.random() * 90;
    const vx = fromLeft ? speed : -speed;
    const vy = -(42 + Math.random() * 35);

    return {
      x,
      y,
      z,
      vx,
      vy,
      life: 0,
      maxLife: 1.5 + Math.random() * 1.1,
      color: METEOR_COLORS[idx % METEOR_COLORS.length],
    };
  }

  public update(dt: number, active: boolean): void {
    if (!active) return;

    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      m.life += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if (m.life >= m.maxLife) {
        this.meteors[i] = this.spawnMeteor(i);
      }
    }
  }

  public appendParticles(out: GlyphParticle[], strength: number): void {
    if (strength <= 0.01) return;

    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      const lifeFade = Math.sin(Math.min(1, m.life / m.maxLife) * Math.PI);
      if (lifeFade <= 0.02) continue;

      for (let t = 0; t < TAIL_CHARS.length; t++) {
        const tailFactor = t * 0.055;
        const fade = Math.max(0.1, 1 - t / TAIL_CHARS.length);
        out.push({
          x: m.x - m.vx * tailFactor,
          y: m.y - m.vy * tailFactor,
          z: m.z,
          char: TAIL_CHARS[t],
          color: t === 0 ? '#ffffff' : m.color,
          baseSize: t === 0 ? 15 : 12 - t * 0.9,
          group: 'meteors',
          phase: i * 0.7 + t * 0.3,
          alpha: strength * lifeFade * fade,
          glow: t <= 1 ? 0.95 : 0.45,
        });
      }
    }
  }
}
