// Step 7: constellations, whose stars sit in the sky from step 0, joined by thin lines (two
// figures from a pool of 11 each play, one on narrow windows); and shooting stars from then on.
// Pure data and layout here; drawing is in asciiRenderer.ts.

import { mulberry32 } from './random';

export interface ConstellationStar {
  name: string;
  /** Degrees, x to the right (west on the sky), y down (south). */
  x: number;
  y: number;
  /** 0..1, how much it stands out among the stars (see StarPoint.mag). */
  mag: number;
  /** Faint tint once the figure lights up; the others take the plain star color. */
  tint?: string;
}

export interface Constellation {
  name: string;
  stars: readonly ConstellationStar[];
  /** Star index pairs, in the order they are drawn. */
  lines: ReadonlyArray<readonly [number, number]>;
}

const ORANGE = '#FFD3A6';
const BLUE_WHITE = '#D9E7FF';

/** Stars as [name, x, y, mag, tint?]; lines as name pairs. Positions from RA/Dec, east to the left. */
function figure(
  name: string,
  stars: ReadonlyArray<readonly [string, number, number, number, string?]>,
  lines: ReadonlyArray<readonly [string, string]>
): Constellation {
  const list = stars.map(([n, x, y, mag, tint]) => (tint ? { name: n, x, y, mag, tint } : { name: n, x, y, mag }));
  const at = (n: string) => {
    const i = list.findIndex((s) => s.name === n);
    if (i < 0) throw new Error(`${name}: no star ${n}`);
    return i;
  };
  return { name, stars: list, lines: lines.map(([a, b]) => [at(a), at(b)] as const) };
}

/** Orion: the shoulders, the head, the belt, the feet, and two stars of the sword. */
export const ORION = figure(
  'Thợ Săn (Orion)',
  [
    ['Betelgeuse', -3.7, -7.4, 1, ORANGE],
    ['Bellatrix', 3.7, -6.3, 0.7],
    ['Meissa', 1.3, -9.9, 0.4],
    ['Alnitak', -0.2, 1.9, 0.75],
    ['Alnilam', 1.0, 1.2, 0.8],
    ['Mintaka', 2.0, 0.3, 0.7],
    ['Saiph', -1.95, 9.7, 0.7],
    ['Rigel', 6.4, 8.2, 1, BLUE_WHITE],
    ['42 Ori', 1.2, 4.8, 0.2],
    ['Hatysa', 1.2, 5.9, 0.3],
  ],
  [
    ['Meissa', 'Betelgeuse'],
    ['Meissa', 'Bellatrix'],
    ['Betelgeuse', 'Alnitak'],
    ['Bellatrix', 'Mintaka'],
    ['Alnitak', 'Alnilam'],
    ['Alnilam', 'Mintaka'],
    ['Alnitak', 'Saiph'],
    ['Mintaka', 'Rigel'],
  ]
);

/** The pool: each play shows two of these (one on a narrow or portrait window). */
export const CONSTELLATIONS: readonly Constellation[] = [
  ORION,
  figure(
    'Gấu Lớn (Bắc Đẩu)',
    [
      ['Dubhe', 11.5, -6.75, 0.85, ORANGE],
      ['Merak', 11.8, -1.4, 0.7],
      ['Phecda', 4.3, 1.3, 0.65],
      ['Megrez', 1.2, -2.0, 0.4],
      ['Alioth', -4.3, -0.96, 0.85],
      ['Mizar', -8.6, 0.1, 0.7],
      ['Alkaid', -12.0, 5.7, 0.8],
    ],
    [
      ['Alkaid', 'Mizar'],
      ['Mizar', 'Alioth'],
      ['Alioth', 'Megrez'],
      ['Megrez', 'Dubhe'],
      ['Dubhe', 'Merak'],
      ['Merak', 'Phecda'],
      ['Phecda', 'Megrez'],
    ]
  ),
  figure(
    'Tiên Hậu (Cassiopeia)',
    [
      ['Caph', 6.6, 0.9, 0.7],
      ['Schedar', 2.7, 3.5, 0.8, ORANGE],
      ['Navi', 0.65, -0.7, 0.8],
      ['Ruchbah', -3.0, -0.2, 0.6],
      ['Segin', -6.6, -3.7, 0.5],
    ],
    [
      ['Caph', 'Schedar'],
      ['Schedar', 'Navi'],
      ['Navi', 'Ruchbah'],
      ['Ruchbah', 'Segin'],
    ]
  ),
  figure(
    'Thiên Nga (Cygnus)',
    [
      ['Deneb', -5.7, -7.3, 1],
      ['Sadr', -2.0, -2.3, 0.7],
      ['Gienah', -6.6, 4.0, 0.6],
      ['Fawaris', 5.2, -7.1, 0.55],
      ['Eta Cyg', 3.1, 2.9, 0.3],
      ['Albireo', 7.9, 10.0, 0.55, ORANGE],
    ],
    [
      ['Deneb', 'Sadr'],
      ['Sadr', 'Eta Cyg'],
      ['Eta Cyg', 'Albireo'],
      ['Fawaris', 'Sadr'],
      ['Sadr', 'Gienah'],
    ]
  ),
  figure(
    'Sư Tử (Leo)',
    [
      ['Regulus', 9.4, 7.0, 1, BLUE_WHITE],
      ['Eta Leo', 9.7, 2.2, 0.45],
      ['Algieba', 6.65, -0.8, 0.8, ORANGE],
      ['Adhafera', 7.4, -4.4, 0.4],
      ['Rasalas', 13.1, -7.0, 0.35],
      ['Epsilon Leo', 14.7, -4.8, 0.45],
      ['Zosma', -6.2, -1.5, 0.6],
      ['Chertan', -6.3, 3.6, 0.45],
      ['Denebola', -14.5, 4.4, 0.75],
    ],
    [
      ['Regulus', 'Eta Leo'],
      ['Eta Leo', 'Algieba'],
      ['Algieba', 'Adhafera'],
      ['Adhafera', 'Rasalas'],
      ['Rasalas', 'Epsilon Leo'],
      ['Algieba', 'Zosma'],
      ['Zosma', 'Denebola'],
      ['Denebola', 'Chertan'],
      ['Chertan', 'Regulus'],
      ['Zosma', 'Chertan'],
    ]
  ),
  figure(
    'Bọ Cạp (Scorpius)',
    [
      ['Acrab', 9.9, -12.2, 0.55],
      ['Dschubba', 11.0, -9.4, 0.6],
      ['Fang', 11.2, -5.9, 0.4],
      ['Alniyat', 6.5, -6.4, 0.4],
      ['Antares', 4.8, -5.6, 1, '#FFC4A0'],
      ['Paikauhale', 3.4, -3.8, 0.35],
      ['Larawag', 0.4, 2.3, 0.5],
      ['Mu Sco', 0, 6.0, 0.4],
      ['Zeta Sco', -0.5, 10.4, 0.35],
      ['Eta Sco', -4.25, 11.2, 0.35],
      ['Sargas', -9.6, 11.0, 0.6],
      ['Iota Sco', -11.9, 8.1, 0.35],
      ['Girtab', -10.7, 7.0, 0.5],
      ['Shaula', -8.8, 5.1, 0.8, BLUE_WHITE],
    ],
    [
      ['Acrab', 'Dschubba'],
      ['Dschubba', 'Fang'],
      ['Dschubba', 'Alniyat'],
      ['Alniyat', 'Antares'],
      ['Antares', 'Paikauhale'],
      ['Paikauhale', 'Larawag'],
      ['Larawag', 'Mu Sco'],
      ['Mu Sco', 'Zeta Sco'],
      ['Zeta Sco', 'Eta Sco'],
      ['Eta Sco', 'Sargas'],
      ['Sargas', 'Iota Sco'],
      ['Iota Sco', 'Girtab'],
      ['Girtab', 'Shaula'],
    ]
  ),
  figure(
    'Song Tử (Gemini)',
    [
      ['Castor', -7.9, -7.9, 0.85],
      ['Pollux', -10.3, -4.0, 0.95, ORANGE],
      ['Tau Gem', -2.5, -6.2, 0.35],
      ['Mebsuta', 3.6, -1.1, 0.45],
      ['Tejat', 8.5, 1.5, 0.5],
      ['Propus', 10.3, 1.5, 0.4],
      ['Wasat', -4.55, 2.0, 0.45],
      ['Mekbuda', -0.9, 3.4, 0.4],
      ['Alhena', 5.1, 7.6, 0.7],
    ],
    [
      ['Castor', 'Pollux'],
      ['Castor', 'Tau Gem'],
      ['Tau Gem', 'Mebsuta'],
      ['Mebsuta', 'Tejat'],
      ['Tejat', 'Propus'],
      ['Pollux', 'Wasat'],
      ['Wasat', 'Mekbuda'],
      ['Mekbuda', 'Alhena'],
      ['Tau Gem', 'Wasat'],
    ]
  ),
  figure(
    'Kim Ngưu (Taurus)',
    [
      ['Aldebaran', 0.95, 1.5, 1, ORANGE],
      ['Elnath', -11.0, -10.6, 0.7],
      ['Tianguan', -13.7, -3.1, 0.5],
      ['Chamukuy', 2.7, 2.1, 0.4],
      ['Prima Hyadum', 4.8, 2.4, 0.45],
      ['Secunda Hyadum', 4.1, 0.5, 0.35],
      ['Ain', 2.7, -1.2, 0.45],
      ['Lambda Tau', 9.3, 5.5, 0.35],
      ['Alcyone', 12.4, -6.1, 0.45],
      ['Atlas', 11.6, -5.9, 0.25],
      ['Electra', 13.2, -6.0, 0.25],
      ['Maia', 12.9, -6.6, 0.25],
    ],
    [
      ['Lambda Tau', 'Prima Hyadum'],
      ['Prima Hyadum', 'Secunda Hyadum'],
      ['Secunda Hyadum', 'Ain'],
      ['Ain', 'Elnath'],
      ['Prima Hyadum', 'Chamukuy'],
      ['Chamukuy', 'Aldebaran'],
      ['Aldebaran', 'Tianguan'],
    ]
  ),
  figure(
    'Phi Mã (Pegasus)',
    [
      ['Markab', -1.1, 2.8, 0.75],
      ['Scheat', -0.95, -10.1, 0.75, ORANGE],
      ['Alpheratz', -16.2, -11.1, 0.8],
      ['Algenib', -17.4, 2.8, 0.6],
      ['Homam', 4.4, 7.2, 0.45],
      ['Biham', 11.9, 11.8, 0.4],
      ['Enif', 18.0, 8.1, 0.7],
      ['Matar', 4.0, -12.2, 0.45],
    ],
    [
      ['Markab', 'Scheat'],
      ['Scheat', 'Alpheratz'],
      ['Alpheratz', 'Algenib'],
      ['Algenib', 'Markab'],
      ['Markab', 'Homam'],
      ['Homam', 'Biham'],
      ['Biham', 'Enif'],
      ['Scheat', 'Matar'],
    ]
  ),
  figure(
    'Nam Thập Tự (Crux)',
    [
      ['Acrux', 0.18, 3.1, 1, BLUE_WHITE],
      ['Mimosa', -2.45, -0.3, 0.9, BLUE_WHITE],
      ['Gacrux', -0.4, -2.9, 0.8, ORANGE],
      ['Imai', 1.6, -1.25, 0.55],
      ['Ginan', 0.8, 0.4, 0.3],
    ],
    [
      ['Gacrux', 'Acrux'],
      ['Mimosa', 'Imai'],
    ]
  ),
  figure(
    'Thiên Cầm (Lyra)',
    [
      ['Vega', 2.3, -2.8, 1, BLUE_WHITE],
      ['Epsilon Lyr', 0.7, -3.6, 0.3],
      ['Zeta Lyr', 0.65, -1.6, 0.4],
      ['Delta Lyr', -1.3, -0.9, 0.4],
      ['Sulafat', -2.2, 3.3, 0.55],
      ['Sheliak', -0.4, 2.6, 0.5],
    ],
    [
      ['Vega', 'Epsilon Lyr'],
      ['Epsilon Lyr', 'Zeta Lyr'],
      ['Zeta Lyr', 'Vega'],
      ['Zeta Lyr', 'Sheliak'],
      ['Sheliak', 'Sulafat'],
      ['Sulafat', 'Delta Lyr'],
      ['Delta Lyr', 'Zeta Lyr'],
    ]
  ),
];

/** A free patch of sky for one figure, CSS px: center and the largest box the figure may fill. */
export interface SkySlot {
  cx: number;
  cy: number;
  maxW: number;
  maxH: number;
}

/** Figures are at most this tall (window height fraction), centered this far down. */
export const CONSTELLATION_HEIGHT = 0.22;
export const CONSTELLATION_Y = 0.2;
/** The side tab when open (16 + 256 px) plus 24 px of air; on phones the tab starts closed. */
const TAB_EDGE = 296;
const PHONE_WIDTH = 640;

/**
 * Where figures may go in a window. Wide windows get two patches, left and right of the tree's
 * top, between the side tab and the moon; portrait or cramped windows get one.
 */
export function constellationSlots(width: number, height: number): SkySlot[] {
  const h = height;
  const left = width > PHONE_WIDTH ? TAB_EDGE : 24;
  // The crown is about 0.083 h wide each side at the slots' lower edge; keep air around it.
  const treeGap = 0.1 * h;
  // The moon (84%, 17%, radius 7.2% of the short side) and its halo.
  const moonEdge = 0.84 * width - 0.072 * Math.min(width, height) * 1.6;
  const maxH = CONSTELLATION_HEIGHT * h;
  const cy = CONSTELLATION_Y * h;
  const slot = (l: number, r: number): SkySlot => ({ cx: (l + r) / 2, cy, maxW: Math.min(0.3 * h, r - l), maxH });
  const l0 = left;
  const r0 = width / 2 - treeGap;
  const l1 = width / 2 + treeGap;
  const r1 = moonEdge;
  if (width >= height && r0 - l0 >= 0.16 * h && r1 - l1 >= 0.16 * h) return [slot(l0, r0), slot(l1, r1)];
  if (width >= height) return [slot(l0, Math.max(r0, l0 + 0.16 * h))];
  // Portrait: the tree starts low, the whole sky left of the moon is free.
  return [{ cx: (24 + moonEdge) / 2, cy: 0.21 * h, maxW: Math.min(0.3 * h, moonEdge - 24), maxH }];
}

/** Star positions in CSS px: the figure keeps its shape, as large as its slot allows. */
export function constellationLayout(c: Constellation, slot: SkySlot): Array<{ x: number; y: number }> {
  const xs = c.stars.map((s) => s.x);
  const ys = c.stars.map((s) => s.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const scale = Math.min(slot.maxH / (y1 - y0), slot.maxW / (x1 - x0));
  return c.stars.map((s) => ({
    x: slot.cx + (s.x - (x0 + x1) / 2) * scale,
    y: slot.cy + (s.y - (y0 + y1) / 2) * scale,
  }));
}

/** Indices of `count` different figures from the pool, chosen with rng (0..1). */
export function pickConstellations(rng: () => number, count: number): number[] {
  const pool = CONSTELLATIONS.map((_, i) => i);
  const out: number[] = [];
  for (let k = 0; k < count && pool.length > 0; k++) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

// ---------- Shooting stars ----------

export interface Meteor {
  /** Seconds after step 7 started. */
  start: number;
  duration: number;
  /** Start point, window fractions. */
  x: number;
  y: number;
  /** Fall angle below the horizontal, radians; dir is +1 to the right, -1 to the left. */
  angle: number;
  dir: number;
  /** Tail length, CSS px. */
  tail: number;
}

export const METEOR_FIRST = 2;
export const METEOR_GAP_MIN = 4;
export const METEOR_GAP_MAX = 7;
/** Never lower than this (fraction of the window height). */
export const METEOR_FLOOR = 0.55;
export const METEOR_SEED = 4417;

const schedules = new Map<number, Meteor[]>();

/** Shooting stars starting up to `until` seconds after step 7, the same for the same seed. */
export function meteorSchedule(until: number, seed = METEOR_SEED): Meteor[] {
  let list = schedules.get(seed);
  if (!list) {
    list = [];
    schedules.set(seed, list);
  }
  // Extend the cached list as far as needed (the generator is replayed from the start).
  if (list.length === 0 || list[list.length - 1].start < until) {
    const rng = mulberry32(seed);
    list.length = 0;
    let t = METEOR_FIRST + (rng() - 0.5) * 0.4;
    while (t <= until + METEOR_GAP_MAX) {
      const dir = rng() < 0.5 ? -1 : 1;
      list.push({
        start: t,
        duration: 0.7 + 0.4 * rng(),
        // Start on the side it flies away from, so it crosses the sky.
        x: dir > 0 ? 0.08 + 0.45 * rng() : 0.47 + 0.45 * rng(),
        y: 0.04 + 0.16 * rng(),
        angle: ((20 + 15 * rng()) * Math.PI) / 180,
        dir,
        tail: 80 + 60 * rng(),
      });
      t += METEOR_GAP_MIN + (METEOR_GAP_MAX - METEOR_GAP_MIN) * rng();
    }
  }
  return list.filter((m) => m.start <= until);
}

/** The shooting star in flight at `seconds` after step 7 and its age 0..1, or null. */
export function meteorAt(seconds: number, seed = METEOR_SEED): { meteor: Meteor; age: number } | null {
  if (seconds <= 0) return null;
  const list = meteorSchedule(seconds, seed);
  const m = list[list.length - 1];
  if (!m || seconds >= m.start + m.duration) return null;
  return { meteor: m, age: (seconds - m.start) / m.duration };
}
