import { GlyphParticle } from '../types';

const TREE_BASE_Y = -115;
const TREE_HEIGHT = 235;
const TREE_MAX_RADIUS = 92;

export const LIGHT_PALETTE = [
  '#ff4d6d', // Red
  '#ffd166', // Warm Gold
  '#38bdf8', // Sky Blue
  '#e879f9', // Pink / Violet
  '#fb923c', // Orange
  '#4ade80', // Bright Green
] as const;

const LIGHT_CHARS = ['o', '*', '@', '+'] as const;

export function createLightsParticles(): GlyphParticle[] {
  const particles: GlyphParticle[] = [];
  const count = 135;
  const turns = 7.5;

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const y = TREE_BASE_Y + 20 + t * (TREE_HEIGHT - 28);
    const tierWave = 1 + 0.14 * Math.sin(t * Math.PI * 12);
    const radius = ((1 - t) * TREE_MAX_RADIUS * tierWave + 3.5) * 1.03;
    const angle = t * Math.PI * 2 * turns + Math.PI * 0.35;

    const paletteIndex = i % LIGHT_PALETTE.length;
    particles.push({
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      char: LIGHT_CHARS[i % LIGHT_CHARS.length],
      color: LIGHT_PALETTE[paletteIndex],
      baseSize: 13.5,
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
