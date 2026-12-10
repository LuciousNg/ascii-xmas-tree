import { GlyphParticle } from '../types';

const TREE_BASE_Y = -115;
const TREE_HEIGHT = 235;
const TREE_MAX_RADIUS = 92;
const TREE_CHARS = ['^', '*', '+', '#', '/', '\\', 'o'] as const;
const TREE_COLORS = ['#10b981', '#34d399', '#2dd4bf', '#6ee7b7', '#059669'] as const;

export function createTreeParticles(): GlyphParticle[] {
  const particles: GlyphParticle[] = [];

  // 1. Trunk at the base
  for (let y = 0; y < 22; y += 5.5) {
    const ringCount = 10;
    const radius = 10;
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2;
      particles.push({
        x: Math.cos(angle) * radius,
        y: TREE_BASE_Y + y,
        z: Math.sin(angle) * radius,
        char: '|',
        color: '#b45309',
        baseSize: 12,
        group: 'tree',
        phase: angle,
        alpha: 0.85,
        glow: 0.15,
        t: y / TREE_HEIGHT,
      });
    }
  }

  // 2. Main double-helix / spiral pine cone
  const spiralCount = 520;
  const turns = 11.5;
  for (let i = 0; i < spiralCount; i++) {
    const t = i / (spiralCount - 1); // 0 at base -> 1 at tip
    const y = TREE_BASE_Y + 14 + t * (TREE_HEIGHT - 14);

    // Tiered pine silhouette modulation
    const tierWave = 1 + 0.14 * Math.sin(t * Math.PI * 12);
    const radius = (1 - t) * TREE_MAX_RADIUS * tierWave + 2.5;
    const angle = t * Math.PI * 2 * turns;

    const char = TREE_CHARS[i % TREE_CHARS.length];
    const color = TREE_COLORS[i % TREE_COLORS.length];

    particles.push({
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      char,
      color,
      baseSize: 11.5 + (1 - t) * 2.5,
      group: 'tree',
      phase: angle * 0.5,
      alpha: 0.72 + 0.25 * (1 - t * 0.3),
      glow: t > 0.82 ? 0.55 : 0.25,
      t,
    });

    // Secondary offset branch fill for lush 3D volume
    if (i % 2 === 0) {
      const offsetAngle = angle + Math.PI * 0.68;
      const innerRadius = radius * 0.82;
      particles.push({
        x: Math.cos(offsetAngle) * innerRadius,
        y: y + 1.5,
        z: Math.sin(offsetAngle) * innerRadius,
        char: i % 4 === 0 ? '*' : '^',
        color: '#34d399',
        baseSize: 10.5 + (1 - t) * 2,
        group: 'tree',
        phase: offsetAngle,
        alpha: 0.58,
        glow: 0.2,
        t,
      });
    }
  }

  // 3. Top Star (3D glowing star at tip)
  const starCenterY = TREE_BASE_Y + TREE_HEIGHT + 16;
  particles.push({
    x: 0,
    y: starCenterY,
    z: 0,
    char: '@',
    color: '#fef08a',
    baseSize: 22,
    group: 'star',
    phase: 0,
    alpha: 1,
    glow: 1,
    t: 1,
  });

  // 5-pointed star rays in XY and ZY planes for 3D look
  const points = 5;
  for (let p = 0; p < points; p++) {
    const outerAngle = (p / points) * Math.PI * 2 - Math.PI / 2;
    for (let step = 1; step <= 3; step++) {
      const r = step * 6.5;
      const char = step === 3 ? '*' : '+';
      const color = step === 1 ? '#fde047' : '#facc15';
      particles.push({
        x: Math.cos(outerAngle) * r,
        y: starCenterY + Math.sin(outerAngle) * r,
        z: 0,
        char,
        color,
        baseSize: 16 - step * 2,
        group: 'star',
        phase: p * 1.1 + step * 0.4,
        alpha: 0.95,
        glow: 0.9,
        t: 1,
      });

      // Perpendicular Z-plane glint
      particles.push({
        x: 0,
        y: starCenterY + Math.sin(outerAngle) * r * 0.85,
        z: Math.cos(outerAngle) * r * 0.85,
        char: step === 3 ? '.' : '*',
        color: '#fef9c3',
        baseSize: 13 - step * 1.5,
        group: 'star',
        phase: p * 1.1 + 1.5,
        alpha: 0.8,
        glow: 0.85,
        t: 1,
      });
    }
  }

  return particles;
}
