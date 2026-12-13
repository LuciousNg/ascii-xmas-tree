import { GESTURE_CONFIG } from './config';
import {
  COLOR_THEMES,
  ColorThemeId,
  FINAL_STATE,
  LAST_SEQUENTIAL_STATE,
  SceneProgress,
  StateId,
} from './types';
import { auroraReveal, GROWTH_SECONDS, spinLevel, SPROUT_SECONDS, THEME_SPREAD_SECONDS } from './scenes/timeline';

type StateListener = (state: StateId) => void;
type ThemeListener = (theme: ColorThemeId) => void;

const STAR_FLASH_DURATION = 0.6;
const FIRST_TREE_STATE: StateId = 2;

function damp(current: number, target: number, speed: number, dt: number): number {
  const factor = 1 - Math.exp(-speed * dt);
  return current + (target - current) * factor;
}

function initialProgress(): SceneProgress {
  return {
    ground: 0,
    sprout: 0,
    tree: 0,
    growth: 0,
    star: 0,
    starFlash: 0,
    lights: 0,
    gifts: 0,
    giftsTime: 0,
    aurora: 0,
    auroraTime: 0,
    sky: 0,
    skyTime: 0,
    snowIntensity: 0.06,
    spin: 0,
    themeFrom: 0,
    themeSpread: 1,
    resetCount: 0,
  };
}

/**
 * Steps 0-6 advance strictly one at a time. From step 6 the heart (step 7, once)
 * and the extra gestures unlock. Every gesture confirmation starts a cooldown,
 * measured in real milliseconds passed in by the caller.
 */
export class StateMachine {
  private currentState: StateId = 0;
  private currentTheme: ColorThemeId = 0;
  private lockedUntilMs = 0;
  private sprinkleX: number | null = null;
  private spinning = false;
  private starFlashAge = 0;
  private stateListeners = new Set<StateListener>();
  private themeListeners = new Set<ThemeListener>();
  private progress: SceneProgress = initialProgress();

  public getState(): StateId {
    return this.currentState;
  }

  public getTheme(): ColorThemeId {
    return this.currentTheme;
  }

  public getNextStep(): StateId | null {
    if (this.currentState >= FINAL_STATE) return null;
    return (this.currentState + 1) as StateId;
  }

  public extrasUnlocked(): boolean {
    return this.currentState >= LAST_SEQUENTIAL_STATE;
  }

  public canChangeThemeManually(): boolean {
    return this.currentState >= FIRST_TREE_STATE;
  }

  public isLocked(nowMs: number): boolean {
    return nowMs < this.lockedUntilMs;
  }

  public lockRemainingMs(nowMs: number): number {
    return Math.max(0, this.lockedUntilMs - nowMs);
  }

  /** Gesture-driven step: only state + 1, never while the cooldown runs. */
  public tryAdvance(target: StateId, nowMs: number): boolean {
    if (this.isLocked(nowMs)) return false;
    if (this.getNextStep() !== target) return false;
    this.setState(target);
    this.lock(nowMs);
    return true;
  }

  /** V sign: available from step 6, shares the cooldown with steps. */
  public tryGestureTheme(nowMs: number): boolean {
    if (!this.extrasUnlocked() || this.isLocked(nowMs)) return false;
    this.cycleTheme();
    this.lock(nowMs);
    return true;
  }

  /** Manual button: available as soon as the tree exists. */
  public changeThemeManually(): boolean {
    if (!this.canChangeThemeManually()) return false;
    this.cycleTheme();
    return true;
  }

  public setSprinkle(x: number | null): void {
    this.sprinkleX = this.extrasUnlocked() ? x : null;
  }

  public getSprinkleX(): number | null {
    return this.sprinkleX;
  }

  public setSpinning(active: boolean): void {
    this.spinning = this.extrasUnlocked() && active;
  }

  public isSpinning(): boolean {
    return this.spinning;
  }

  public reset(): void {
    this.lockedUntilMs = 0;
    this.sprinkleX = null;
    this.spinning = false;
    const p = this.progress;
    p.spin = 0;
    p.themeFrom = 0;
    p.themeSpread = 1;
    p.resetCount++;
    if (this.currentTheme !== 0) {
      this.currentTheme = 0;
      this.emitTheme();
    }
    this.setState(0, true);
  }

  /** Debug keys 0-7: jump directly, ignoring order and cooldown. */
  public debugSetState(id: StateId): void {
    this.lockedUntilMs = 0;
    if (id < LAST_SEQUENTIAL_STATE) {
      this.sprinkleX = null;
      this.spinning = false;
    }
    this.setState(id);
    // Earlier steps show finished, so a jump to step 3 does not replay the growth.
    const p = this.progress;
    if (id >= 2) {
      p.ground = 1;
      p.sprout = 1;
    }
    if (id >= 3) {
      p.tree = 1;
      p.growth = 1;
    }
  }

  public subscribe(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.currentState);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public subscribeTheme(listener: ThemeListener): () => void {
    this.themeListeners.add(listener);
    listener(this.currentTheme);
    return () => {
      this.themeListeners.delete(listener);
    };
  }

  public getProgress(): Readonly<SceneProgress> {
    return this.progress;
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.1);
    const s = this.currentState;
    const p = this.progress;

    // Presence fades in and out; the timelines run forward only while their step is reached
    // and restart from 0 once the scene has faded away (after a reset).
    p.ground = damp(p.ground, s >= 1 ? 1 : 0, s >= 1 ? 4.2 : 2.2, clampedDt);
    p.tree = damp(p.tree, s >= 2 ? 1 : 0, 2.2, clampedDt);
    if (s >= 1) p.sprout = Math.min(1, p.sprout + clampedDt / SPROUT_SECONDS);
    else if (p.ground < 0.01) p.sprout = 0;
    if (s >= 2) p.growth = Math.min(1, p.growth + clampedDt / GROWTH_SECONDS);
    else if (p.tree < 0.01) p.growth = 0;
    p.star = damp(p.star, s >= 3 ? 1 : 0, 5.0, clampedDt);

    if (s >= 4) {
      p.lights = Math.min(1, p.lights + clampedDt * 0.25);
    } else {
      p.lights = damp(p.lights, 0, 3.2, clampedDt);
    }

    if (this.starFlashAge > 0) {
      this.starFlashAge += clampedDt;
      if (this.starFlashAge >= STAR_FLASH_DURATION) {
        this.starFlashAge = 0;
        p.starFlash = 0;
      } else {
        const norm = this.starFlashAge / STAR_FLASH_DURATION;
        p.starFlash = Math.sin(Math.pow(norm, 0.55) * Math.PI);
      }
    }

    // Gifts and aurora run their own clocks from their step on; after a reset they fade out
    // and the clocks start over once they are gone.
    if (s >= 5) {
      p.gifts = 1;
      p.giftsTime += clampedDt;
    } else {
      p.gifts = damp(p.gifts, 0, 2.8, clampedDt);
      if (p.gifts < 0.01) p.giftsTime = 0;
    }
    if (s >= 6) {
      p.auroraTime += clampedDt;
      p.aurora = auroraReveal(p.auroraTime);
    } else {
      p.aurora = damp(p.aurora, 0, 1.6, clampedDt);
      if (p.aurora < 0.01) p.auroraTime = 0;
    }
    if (s >= 7) {
      p.sky = 1;
      p.skyTime += clampedDt;
    } else {
      p.sky = damp(p.sky, 0, 2.2, clampedDt);
      if (p.sky < 0.01) p.skyTime = 0;
    }
    p.snowIntensity = damp(p.snowIntensity, s === 0 ? 0.06 : 0.22, 2.2, clampedDt);
    p.spin = spinLevel(p.spin, this.spinning, clampedDt);
    p.themeSpread = Math.min(1, p.themeSpread + clampedDt / THEME_SPREAD_SECONDS);
  }

  private lock(nowMs: number): void {
    this.lockedUntilMs = nowMs + GESTURE_CONFIG.stepCooldownMs;
  }

  /** The new colors spread from the tip; a change halfway through starts from the colors mostly shown. */
  private cycleTheme(): void {
    const p = this.progress;
    if (p.themeSpread >= 0.5) p.themeFrom = this.currentTheme;
    p.themeSpread = 0;
    this.currentTheme = ((this.currentTheme + 1) % COLOR_THEMES.length) as ColorThemeId;
    this.emitTheme();
  }

  private emitTheme(): void {
    for (const listener of this.themeListeners) listener(this.currentTheme);
  }

  private setState(id: StateId, force = false): void {
    const prev = this.currentState;
    if (prev === id && !force) return;

    if (id < 3) {
      this.starFlashAge = 0;
      this.progress.starFlash = 0;
    } else if (prev < 3) {
      this.starFlashAge = 0.001;
    }

    this.currentState = id;
    for (const listener of this.stateListeners) listener(id);
  }
}
