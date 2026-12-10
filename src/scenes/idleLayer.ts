import { GlyphParticle } from '../types';

const IDLE_CHARS = ['.', ':', '*', '.', ':', '+'] as const;

export function createIdleParticles(): GlyphParticle[] {
  const particles: GlyphParticle[] = [];

  // Gentle breathing core cluster at center
  particles.push({
    x: 0,
    y: -10,
    z: 0,
    char: '*',
    color: '#7dd3fc',
    baseSize: 18,
    group: 'idle',
    phase: 0,
    alpha: 0.9,
    glow: 0.85,
  });

  const rings = [18, 34, 52];
  rings.forEach((r, ringIdx) => {
    const count = 8 + ringIdx * 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ringIdx * 0.4;
      const tiltY = Math.sin(a * 2 + ringIdx) * 8;
      particles.push({
        x: Math.cos(a) * r,
        y: -10 + tiltY,
        z: Math.sin(a) * r,
        char: IDLE_CHARS[(i + ringIdx) % IDLE_CHARS.length],
        color: ringIdx === 0 ? '#bae6fd' : '#38bdf8',
        baseSize: 11.5 - ringIdx * 1.2,
        group: 'idle',
        phase: a + ringIdx * 0.9,
        alpha: 0.72 - ringIdx * 0.14,
        glow: ringIdx === 0 ? 0.65 : 0.25,
      });
    }
  });

  return particles;
}
