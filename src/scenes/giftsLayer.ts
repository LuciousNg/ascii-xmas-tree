import { GlyphParticle } from '../types';

interface GiftSpec {
  cx: number;
  cz: number;
  size: number;
  yaw: number;
  boxColor: string;
  ribbonColor: string;
}

const GROUND_Y = -117;

const GIFT_SPECS: readonly GiftSpec[] = [
  { cx: -56, cz: 36, size: 22, yaw: 0.4, boxColor: '#ef4444', ribbonColor: '#fde047' },
  { cx: 54, cz: 42, size: 20, yaw: -0.5, boxColor: '#3b82f6', ribbonColor: '#f8fafc' },
  { cx: -32, cz: -58, size: 24, yaw: 0.85, boxColor: '#a855f7', ribbonColor: '#facc15' },
  { cx: 62, cz: -34, size: 18, yaw: 0.2, boxColor: '#14b8a6', ribbonColor: '#fb7185' },
  { cx: 8, cz: -66, size: 17, yaw: -0.7, boxColor: '#f97316', ribbonColor: '#fef08a' },
];

function rotateYPoint(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x * c - z * s, x * s + z * c];
}

export function createGiftsParticles(): GlyphParticle[] {
  const particles: GlyphParticle[] = [];

  GIFT_SPECS.forEach((gift, idx) => {
    const half = gift.size / 2;
    const step = gift.size / 3;

    // Build 3D cube lattice (outer shell only)
    for (let lx = -half; lx <= half + 0.01; lx += step) {
      for (let ly = 0; ly <= gift.size + 0.01; ly += step) {
        for (let lz = -half; lz <= half + 0.01; lz += step) {
          const onXEdge = Math.abs(Math.abs(lx) - half) < 1;
          const onYEdge = ly < 1 || Math.abs(ly - gift.size) < 1;
          const onZEdge = Math.abs(Math.abs(lz) - half) < 1;

          // Keep only surface points
          if (!onXEdge && !onYEdge && !onZEdge) continue;

          const isRibbon =
            Math.abs(lx) < 1.5 ||
            Math.abs(lz) < 1.5 ||
            (Math.abs(ly - gift.size * 0.5) < 1.5 && (onXEdge || onZEdge));

          const [rx, rz] = rotateYPoint(lx, lz, gift.yaw);
          const char = isRibbon
            ? '@'
            : onXEdge && onZEdge
              ? '+'
              : onYEdge
                ? '='
                : '#';

          particles.push({
            x: gift.cx + rx,
            y: GROUND_Y + ly,
            z: gift.cz + rz,
            char,
            color: isRibbon ? gift.ribbonColor : gift.boxColor,
            baseSize: isRibbon ? 11.5 : 10.5,
            group: 'gifts',
            phase: idx * 1.3 + ly * 0.05,
            alpha: 0.9,
            glow: isRibbon ? 0.65 : 0.2,
            t: idx / GIFT_SPECS.length,
          });
        }
      }
    }

    // Bow loops on top of the gift
    const bowY = GROUND_Y + gift.size + 4.5;
    const bowOffsets: Array<[number, number, string]> = [
      [-4.5, 0, '*'],
      [4.5, 0, '*'],
      [0, -4.5, '*'],
      [0, 4.5, '*'],
      [0, 0, '@'],
    ];
    for (const [bx, bz, ch] of bowOffsets) {
      const [rx, rz] = rotateYPoint(bx, bz, gift.yaw);
      particles.push({
        x: gift.cx + rx,
        y: bowY,
        z: gift.cz + rz,
        char: ch,
        color: gift.ribbonColor,
        baseSize: 12.5,
        group: 'gifts',
        phase: idx * 1.7,
        alpha: 0.95,
        glow: 0.8,
        t: idx / GIFT_SPECS.length,
      });
    }
  });

  return particles;
}
