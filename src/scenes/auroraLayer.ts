import { GlyphParticle } from '../types';

const AURORA_CHARS = ['~', '*', ':', '+', '=', '~'] as const;
const AURORA_BANDS = [
  { baseY: 95, z: -155, color: '#34d399', phaseOffset: 0 },
  { baseY: 118, z: -175, color: '#38bdf8', phaseOffset: 1.4 },
  { baseY: 138, z: -190, color: '#c084fc', phaseOffset: 2.8 },
] as const;

export function createAuroraParticles(): GlyphParticle[] {
  const particles: GlyphParticle[] = [];

  AURORA_BANDS.forEach((band, bandIdx) => {
    const cols = 38;
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1); // 0..1
      const x = (u - 0.5) * 440;
      for (let row = 0; row < 3; row++) {
        particles.push({
          x,
          y: band.baseY + row * 11,
          z: band.z + Math.sin(u * Math.PI * 2 + band.phaseOffset) * 26,
          char: AURORA_CHARS[(c + row + bandIdx) % AURORA_CHARS.length],
          color: band.color,
          baseSize: 13.5 - row * 1.2,
          group: 'aurora',
          phase: u * 4.5 + band.phaseOffset + row * 0.6,
          alpha: (0.65 - row * 0.14),
          glow: row === 0 ? 0.75 : 0.4,
          t: u,
        });
      }
    }
  });

  return particles;
}
