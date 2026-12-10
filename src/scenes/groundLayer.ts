import { GlyphParticle } from '../types';

const GROUND_Y = -118;
const GROUND_CHARS = ['.', ':', '-', '=', '+', '*'] as const;

export function createGroundParticles(): GlyphParticle[] {
  const particles: GlyphParticle[] = [];
  const ringRadii = [22, 40, 58, 78, 98, 120, 144, 168];

  ringRadii.forEach((radius, ringIdx) => {
    const count = Math.floor(14 + radius * 0.42);
    const char = GROUND_CHARS[Math.min(ringIdx, GROUND_CHARS.length - 1)];
    const isOuter = ringIdx >= ringRadii.length - 2;
    const color = isOuter ? '#38bdf8' : ringIdx % 2 === 0 ? '#67e8f9' : '#22d3ee';

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + ringIdx * 0.23;
      particles.push({
        x: Math.cos(angle) * radius,
        y: GROUND_Y,
        z: Math.sin(angle) * radius,
        char,
        color,
        baseSize: isOuter ? 10 : 11.5,
        group: 'ground',
        phase: angle + ringIdx * 0.7,
        alpha: 0.45 + (1 - ringIdx / ringRadii.length) * 0.4,
        glow: ringIdx === 0 ? 0.5 : 0.15,
        t: ringIdx / ringRadii.length,
      });
    }
  });

  // Radial spokes for hologram floor feel
  for (let spoke = 0; spoke < 8; spoke++) {
    const angle = (spoke / 8) * Math.PI * 2;
    for (let r = 30; r <= 155; r += 18) {
      particles.push({
        x: Math.cos(angle) * r,
        y: GROUND_Y,
        z: Math.sin(angle) * r,
        char: ':',
        color: '#0ea5e9',
        baseSize: 9.5,
        group: 'ground',
        phase: spoke * 0.8 + r * 0.03,
        alpha: 0.3,
        glow: 0.1,
        t: r / 168,
      });
    }
  }

  return particles;
}
