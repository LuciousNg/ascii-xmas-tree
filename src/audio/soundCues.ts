import { LIGHT_TURNS } from '../scenes/lightsLayer';
import { meteorSchedule } from '../scenes/constellationLayer';
import { mulberry32 } from '../scenes/random';
import {
  constellationLine,
  DROP_END,
  GIFT_BOUNCE,
  GIFT_FALL,
  GIFT_STAGGER,
  REVEAL_BAND,
  sweepHeight,
} from '../scenes/timeline';
import type { SceneProgress, StateId } from '../types';
import { RateLimiter, SOUND } from './soundConfig';
import type { SoundSink } from './soundEngine';

/** Fixed facts about the scene the cues need: bauble heights (0 foot, 1 tip) and the number of boxes. */
export interface SceneMarks {
  ornamentHeights: readonly number[];
  giftCount: number;
  /** Lines of each constellation shown now, asked for when step 7 starts. */
  lineCounts: () => readonly number[];
}

/** Timelines moving more than this in one frame were jumped (debug keys), not played: no sound. */
const JUMP = { sprout: 0.2, growth: 0.15, lights: 0.15, gifts: 0.3, sky: 0.3 };
/** The grass rustle follows the drop's landing by this much of the step 1 timeline. */
const GRASS_AFTER_DROP = 0.12;
const LIGHT_NOTES = Math.floor(LIGHT_TURNS * SOUND.lights.notesPerTurn);
const HOP_AT = GIFT_FALL + 0.6 * GIFT_BOUNCE;

function crossed(prev: number, now: number, mark: number, jump: number): boolean {
  return prev < mark && now >= mark && now - prev < jump;
}

/**
 * Turns the scene's progress into sound events. Called once per frame, it only compares the
 * timelines with their values on the previous frame; a sound is made only when a timeline passes
 * one of its marks (drop landing, a bauble popping, a box landing, a line starting...).
 */
export class SoundCues {
  private readonly ornaments: number[];
  private readonly tingRate = new RateLimiter(SOUND.ting.perSecond);
  private readonly sparkRate = new RateLimiter(SOUND.spin.sparksPerSecond);
  private readonly rng = mulberry32(77);
  private prev: SceneProgress | null = null;
  private prevSparks = 0;
  private sprinkleAcc = 0;
  private lineCounts: readonly number[] = [];
  private nextMeteor = Infinity;
  private clock = 0;

  constructor(private readonly marks: SceneMarks) {
    this.ornaments = [...marks.ornamentHeights].sort((a, b) => a - b);
  }

  /**
   * `sink` is null until sound has started (before the Start button): the cues still follow the
   * scene so nothing fires late. `dt` is in seconds.
   */
  public update(sink: SoundSink | null, state: StateId, p: Readonly<SceneProgress>, dt: number, sprinkleCount: number, sparkCount: number): void {
    this.clock += dt;
    const q = this.prev;
    if (!q) {
      this.prev = { ...p };
      return;
    }
    if (p.resetCount !== q.resetCount) {
      sink?.reset();
      this.nextMeteor = Infinity;
      this.sprinkleAcc = 0;
      this.save(p, sparkCount);
      return;
    }
    if (sink) this.fire(sink, state, p, q, dt, sprinkleCount, sparkCount);
    this.save(p, sparkCount);
  }

  private fire(sink: SoundSink, state: StateId, p: Readonly<SceneProgress>, q: SceneProgress, dt: number, sprinkleCount: number, sparkCount: number): void {
    // Step 1: the drop lands, then the grass comes up.
    if (crossed(q.sprout, p.sprout, DROP_END, JUMP.sprout)) sink.drop();
    if (crossed(q.sprout, p.sprout, DROP_END + GRASS_AFTER_DROP, JUMP.sprout)) sink.rustle();

    // Step 2: the low swell, and a "ting" for each bauble as the sweep passes it (at most 6 a second).
    if (q.growth === 0 && p.growth > 0 && p.growth < JUMP.growth) sink.grow();
    if (p.growth > q.growth && p.growth - q.growth < JUMP.growth) {
      const a = sweepHeight(q.growth) - REVEAL_BAND;
      const b = sweepHeight(p.growth) - REVEAL_BAND;
      for (const h of this.ornaments) {
        if (h <= a) continue;
        if (h > b) break;
        if (this.tingRate.allow(this.clock)) sink.ting(this.degree(SOUND.ting.degreeMin, SOUND.ting.degreeMax));
      }
    }

    // Step 3: the star's chord, with its flash.
    if (q.starFlash === 0 && p.starFlash > 0 && state === 3) sink.star();

    // Step 4: the tree shakes, and the string rings a group of notes per turn as it winds down.
    if (q.lights === 0 && p.lights > 0 && p.lights < JUMP.lights) sink.lightsShake();
    if (p.lights > q.lights && p.lights - q.lights < JUMP.lights) {
      for (let i = 0; i <= LIGHT_NOTES; i++) {
        const at = (i + 0.25) / SOUND.lights.notesPerTurn / LIGHT_TURNS;
        if (at > q.lights && at <= p.lights) sink.lightsNote(i);
      }
    }

    // Step 5: each box lands, then hops once more.
    if (p.giftsTime > q.giftsTime && p.giftsTime - q.giftsTime < JUMP.gifts) {
      for (let k = 0; k < this.marks.giftCount; k++) {
        const t0 = k * GIFT_STAGGER;
        if (crossed(q.giftsTime, p.giftsTime, t0 + GIFT_FALL, JUMP.gifts)) sink.giftLand(false);
        if (crossed(q.giftsTime, p.giftsTime, t0 + HOP_AT, JUMP.gifts)) sink.giftLand(true);
      }
    }

    // Step 6: the aurora pad.
    if (q.auroraTime === 0 && p.auroraTime > 0) sink.aurora();

    // Step 7: a note as each line starts drawing, and a swish for each shooting star.
    if (p.skyTime > 0 && q.skyTime === 0) {
      this.lineCounts = this.marks.lineCounts();
      this.nextMeteor = meteorSchedule(30)[0]?.start ?? Infinity;
    }
    if (p.skyTime > q.skyTime && p.skyTime - q.skyTime < JUMP.sky) {
      this.lineCounts.forEach((count, fig) => {
        for (let i = 0; i < count; i++) {
          if (constellationLine(q.skyTime, i, count) <= 0 && constellationLine(p.skyTime, i, count) > 0) sink.lineNote(fig, i);
        }
      });
    }
    if (p.sky >= 1 && p.skyTime >= this.nextMeteor) {
      if (p.skyTime - this.nextMeteor < 0.3) sink.meteor();
      const after = this.nextMeteor;
      this.nextMeteor = meteorSchedule(p.skyTime + 10).find((m) => m.start > after)?.start ?? Infinity;
    }

    // V sign or color button: the glissando matches the 1 s spread.
    if (p.themeSpread < q.themeSpread) sink.gliss();

    // Sprinkled snow: sparkles at a rate and level following the flakes in the air.
    if (sprinkleCount > 0) {
      const s = SOUND.sprinkle;
      const density = Math.min(1, sprinkleCount / s.fullCount);
      this.sprinkleAcc += dt * (s.minPerSecond + (s.maxPerSecond - s.minPerSecond) * density);
      if (this.sprinkleAcc >= 1) {
        this.sprinkleAcc = 0;
        sink.sprinkle(density);
      }
    } else {
      this.sprinkleAcc = 0;
    }
    sink.setSprinkleHiss(Math.min(1, sprinkleCount / SOUND.sprinkle.fullCount));

    // Spin: the whoosh follows the level; new sparks thrown out ring a little.
    sink.setSpin(p.spin);
    if (sparkCount > this.prevSparks && this.sparkRate.allow(this.clock)) sink.spinSpark();
  }

  private save(p: Readonly<SceneProgress>, sparkCount: number): void {
    Object.assign(this.prev!, p);
    this.prevSparks = sparkCount;
  }

  private degree(min: number, max: number): number {
    return min + Math.floor(this.rng() * (max - min + 1));
  }
}
