import { GlyphParticle } from '../types';

const GROUND_Y = -117;

export function createReindeerParticles(): GlyphParticle[] {
  const particles: GlyphParticle[] = [];

  // Place reindeer in front of the tree, facing slightly right-forward for a clear 3D profile
  const originX = 10;
  const originZ = 92;
  const yaw = -0.35;

  const pushPoint = (
    lx: number,
    ly: number,
    lz: number,
    char: string,
    color: string,
    baseSize = 11.5,
    glow = 0.55,
    alpha = 0.92
  ) => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const rx = lx * c - lz * s;
    const rz = lx * s + lz * c;
    particles.push({
      x: originX + rx,
      y: GROUND_Y + ly,
      z: originZ + rz,
      char,
      color,
      baseSize,
      group: 'reindeer',
      phase: (lx + ly + lz) * 0.08,
      alpha,
      glow,
    });
  };

  // 1. Torso (3D ellipsoid along X-axis: length ~34, height ~14, depth ~12)
  for (let u = -1; u <= 1; u += 0.28) {
    const x = u * 18;
    const ringRadiusY = 7.5 * Math.sqrt(Math.max(0.05, 1 - u * u * 0.85));
    const ringRadiusZ = 6.5 * Math.sqrt(Math.max(0.05, 1 - u * u * 0.85));
    const count = 10;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const y = 26 + Math.sin(a) * ringRadiusY;
      const z = Math.cos(a) * ringRadiusZ;
      pushPoint(
        x,
        y,
        z,
        i % 2 === 0 ? '#' : '*',
        Math.sin(a) > 0.3 ? '#fde68a' : '#f59e0b',
        11,
        0.45
      );
    }
  }

  // 2. Four legs (front-left, front-right, back-left, back-right)
  const legPositions: Array<[number, number]> = [
    [12, 4.5],
    [12, -4.5],
    [-13, 4.5],
    [-13, -4.5],
  ];
  for (const [lx, lz] of legPositions) {
    for (let y = 1; y <= 21; y += 4.2) {
      const isHoof = y < 3;
      pushPoint(
        lx,
        y,
        lz,
        isHoof ? '=' : '|',
        isHoof ? '#fef3c7' : '#d97706',
        11,
        isHoof ? 0.6 : 0.3
      );
    }
  }

  // 3. Tail
  pushPoint(-20, 31, 0, '*', '#fef3c7', 12, 0.7);
  pushPoint(-23, 33, 0, '^', '#fde68a', 11, 0.6);

  // 4. Neck (slanted forward & up from x=13, y=30 to x=21, y=45)
  for (let s = 0; s <= 1; s += 0.2) {
    const nx = 13 + s * 8;
    const ny = 30 + s * 15;
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2;
      pushPoint(
        nx + Math.cos(ang) * 2.5,
        ny,
        Math.sin(ang) * 3.8,
        '+',
        '#fbbf24',
        11,
        0.5
      );
    }
  }

  // 5. Head & Snout
  const headX = 23;
  const headY = 47;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    pushPoint(
      headX + Math.cos(ang) * 4.5,
      headY + Math.sin(ang) * 3.8,
      Math.cos(ang) * 2.5,
      'o',
      '#fde68a',
      11.5,
      0.55
    );
  }
  // Snout
  pushPoint(29, 46, 0, '=', '#fcd34d', 11.5, 0.55);
  // Rudolph glowing red nose!
  pushPoint(33, 46.5, 0, '@', '#ff2e63', 15, 1.0, 1.0);
  // Eyes
  pushPoint(24, 49, 3.2, '*', '#ffffff', 10.5, 0.9);
  pushPoint(24, 49, -3.2, '*', '#ffffff', 10.5, 0.9);

  // 6. Branching 3D Antlers (Left & Right)
  for (const side of [-1, 1]) {
    // Main antler beam
    for (let step = 1; step <= 4; step++) {
      const ax = 20 - step * 1.4;
      const ay = 51 + step * 4.2;
      const az = side * (2.5 + step * 2.6);
      pushPoint(ax, ay, az, side > 0 ? '/' : '\\', '#fef9c3', 12, 0.75);

      // Tines / branches
      if (step === 2 || step === 3) {
        pushPoint(ax + 3.2, ay + 2.5, az + side * 1.2, '*', '#fef08a', 11.5, 0.8);
      }
    }
    // Antler tip glow
    pushPoint(14.4, 68, side * 13, '+', '#ffffff', 12, 0.85);
  }

  return particles;
}
