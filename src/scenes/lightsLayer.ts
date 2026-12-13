import { GlyphParticle } from '../types';
import { TreeShape } from './treeLayer';

// Placeholder for step 4 until G4: bulbs on a spiral over the tree surface.
export const LIGHT_PALETTE = ['#FF4D6D', '#FFD166', '#4CC9F0', '#B388FF', '#FF9F1C'] as const;

const LIGHT_CHARS = ['o', '*', 'o', '+'] as const;

export function createLightsParticles(shape: TreeShape): GlyphParticle[] {
  const particles: GlyphParticle[] = [];
  const count = 120;
  const turns = 5.5;
  const low = shape.foliageBottomY + 0.03 * shape.height;
  const high = shape.topY - 0.04 * shape.height;

  for (let i = 0; i < count; i++) {
    // t = 1 at the top: the string starts at the star.
    const t = 1 - i / (count - 1);
    const y = low + t * (high - low);
    const angle = (1 - t) * Math.PI * 2 * turns;
    const p = shape.surfacePoint(y, angle, 1.03);
    const paletteIndex = i % LIGHT_PALETTE.length;
    particles.push({
      x: p.x,
      y: p.y,
      z: p.z,
      char: LIGHT_CHARS[i % LIGHT_CHARS.length],
      color: LIGHT_PALETTE[paletteIndex],
      baseSize: 7,
      group: 'lights',
      phase: i * 0.65,
      alpha: 0.95,
      glow: 0.95,
      t,
      paletteIndex,
    });
  }

  return particles;
}
