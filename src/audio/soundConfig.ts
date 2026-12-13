import type { Rng } from '../scenes/random';

/**
 * Every number of the sound lives here: scale, frequencies, durations, levels.
 * A level is the peak amplitude of one voice before the main bus (compressor, then the master gain).
 */
export const SOUND = {
  /** Master gain after the compressor. */
  master: 0.5,
  compressor: { threshold: -18, knee: 12, ratio: 4, attack: 0.004, release: 0.25 },
  /** Short notes playing at once; past this the oldest is dropped. */
  maxVoices: 24,
  /** Seconds: sound button fade, fade-out on replay, ambience coming back after replay. */
  toggleFade: 0.3,
  resetFade: 0.5,
  ambienceReturn: 1.5,
  /** Seconds a stolen voice takes to fade out. */
  stealFade: 0.03,

  /** Major pentatonic scale from C. */
  root: 261.63,
  pentatonic: [0, 2, 4, 7, 9] as readonly number[],

  wind: { lowpass: 520, q: 0.4, level: 0.07, lfoRates: [0.047, 0.11] as readonly number[], lfoDepth: 0.025, fadeIn: 4 },
  chime: { gapMin: 4, gapMax: 9, firstDelay: 2.5, level: 0.06, decay: 3.2, degreeMin: 10, degreeMax: 17 },

  drop: { from: 1500, to: 360, fall: 0.11, length: 0.3, level: 0.28, ripples: 3, rippleGap: 0.13, rippleLevel: 0.07 },
  rustle: { band: 3200, q: 0.7, length: 0.9, level: 0.035 },

  grow: { from: 82.4, to: 110, length: 2.6, level: 0.1 },
  ting: { level: 0.07, length: 0.7, perSecond: 6, degreeMin: 12, degreeMax: 19 },

  star: { degrees: [15, 17, 19, 22] as readonly number[], length: 1.5, level: 0.07, sweepFrom: 1800, sweepTo: 4200, sweepLevel: 0.025 },

  lights: { notesPerTurn: 3, length: 0.9, level: 0.05, firstDegree: 10, shake: 4, shakeLevel: 0.022 },

  gift: { from: 150, to: 58, length: 0.22, level: 0.17, hopLevel: 0.35, sparkleLevel: 0.035 },

  aurora: { notes: [130.81, 196.0, 246.94, 329.63] as readonly number[], cutoff: 900, rise: 3, peak: 0.05, hold: 0.022 },

  line: { level: 0.05, length: 1.1, secondFigureOffset: 2, secondFigureLevel: 0.75, firstDegree: 14 },
  meteor: { length: 0.8, from: 2600, to: 1100, level: 0.035, noiseLevel: 0.03, sparkles: 3 },

  gliss: { length: 1, notes: 10, fromDegree: 21, toDegree: 8, level: 0.05 },

  sprinkle: { maxPerSecond: 4, minPerSecond: 1.5, fullCount: 400, levelMin: 0.004, levelMax: 0.012, degreeMin: 15, degreeMax: 21 },
  /** Rustle of the falling snow: very soft, low band-passed noise with a gentle slow sway, a little louder with more flakes. */
  sprinkleHiss: { band: 1500, q: 0.45, level: 0.012, wobbleRate: 2.2, wobbleDepth: 0.12, step: 0.03, glide: 0.8 },
  spin: { band: 420, bandRange: 900, q: 0.9, level: 0.06, step: 0.02, sparksPerSecond: 4, sparkLevel: 0.03 },
} as const;

/** Frequency of pentatonic `degree` (degree 0 is `root`, every 5 degrees go up an octave). */
export function pentatonicFreq(degree: number, root: number = SOUND.root, scale: readonly number[] = SOUND.pentatonic): number {
  const n = scale.length;
  const octave = Math.floor(degree / n);
  const step = scale[((degree % n) + n) % n];
  return root * Math.pow(2, octave + step / 12);
}

/**
 * 0..1 envelope of a note `length` seconds long: linear rise over `attack`, then an exponential decay
 * pulled to exactly 0 at the end (never cut off). 0 outside [0, length].
 */
export function envelopeAt(t: number, length: number, attack: number, sharpness = 5): number {
  if (t <= 0 || t >= length) return 0;
  if (t < attack) return t / attack;
  const x = (t - attack) / (length - attack);
  const tail = Math.exp(-sharpness * x);
  const end = Math.exp(-sharpness);
  return (tail - end) / (1 - end);
}

/** `points` samples of the envelope for setValueCurveAtTime; first and last are 0. */
export function envelopeCurve(points: number, attackFrac: number, sharpness = 5): Float32Array {
  const out = new Float32Array(points);
  for (let i = 0; i < points; i++) out[i] = envelopeAt(i / (points - 1), 1, attackFrac, sharpness);
  out[0] = 0;
  out[points - 1] = 0;
  return out;
}

/** Swell then hold: 0 to 1 over `riseFrac`, then eases to `hold` and stays. */
export function swellCurve(points: number, riseFrac: number, hold: number): Float32Array {
  const out = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1);
    if (x < riseFrac) {
      const u = x / riseFrac;
      out[i] = u * u * (3 - 2 * u);
    } else {
      const u = (x - riseFrac) / (1 - riseFrac);
      out[i] = 1 + (hold - 1) * (u * u * (3 - 2 * u));
    }
  }
  out[0] = 0;
  return out;
}

/**
 * Voices playing, in start order. `add` returns the id to drop (the oldest) when over the limit,
 * or -1. Allocates nothing while running.
 */
export class VoiceLimiter {
  private readonly ids: Int32Array;
  private head = 0;
  private count = 0;

  constructor(public readonly max: number) {
    this.ids = new Int32Array(max);
  }

  public size(): number {
    return this.count;
  }

  public add(id: number): number {
    let evicted = -1;
    if (this.count === this.max) {
      evicted = this.ids[this.head];
      this.head = (this.head + 1) % this.max;
      this.count--;
    }
    this.ids[(this.head + this.count) % this.max] = id;
    this.count++;
    return evicted;
  }

  /** Forget a voice that ended by itself; false if unknown. */
  public remove(id: number): boolean {
    for (let k = 0; k < this.count; k++) {
      const at = (this.head + k) % this.max;
      if (this.ids[at] !== id) continue;
      for (let j = k; j < this.count - 1; j++) {
        this.ids[(this.head + j) % this.max] = this.ids[(this.head + j + 1) % this.max];
      }
      this.count--;
      return true;
    }
    return false;
  }

  public clear(): void {
    this.head = 0;
    this.count = 0;
  }
}

/** Seconds to the next ambience chime, in [gapMin, gapMax]. */
export function nextChimeGap(rng: Rng): number {
  return SOUND.chime.gapMin + (SOUND.chime.gapMax - SOUND.chime.gapMin) * rng();
}

/** Degree of an ambience chime, random in [degreeMin, degreeMax]. */
export function chimeDegree(rng: Rng): number {
  const { degreeMin, degreeMax } = SOUND.chime;
  return degreeMin + Math.floor(rng() * (degreeMax - degreeMin + 1));
}

/** Allows an event once at least 1/perSecond seconds have passed since the last allowed one. */
export class RateLimiter {
  private last = -Infinity;

  constructor(private readonly perSecond: number) {}

  public allow(now: number): boolean {
    if (now - this.last < 1 / this.perSecond) return false;
    this.last = now;
    return true;
  }

  public reset(): void {
    this.last = -Infinity;
  }
}

/** Degree of light-string note `index`: one group of `notesPerTurn` per turn, each group higher. */
export function lightsDegree(index: number): number {
  const { notesPerTurn, firstDegree } = SOUND.lights;
  const turn = Math.floor(index / notesPerTurn);
  return firstDegree + turn + (index % notesPerTurn);
}

/** Degree of glissando note `k` of `n`, from high to low. */
export function glissDegree(k: number, n: number = SOUND.gliss.notes): number {
  const { fromDegree, toDegree } = SOUND.gliss;
  return Math.round(fromDegree + ((toDegree - fromDegree) * k) / Math.max(1, n - 1));
}
