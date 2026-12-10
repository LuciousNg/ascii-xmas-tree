import { ColorThemeId, SceneProgress, StateId } from './types';

type StateListener = (state: StateId) => void;
type ThemeListener = (theme: ColorThemeId) => void;

function damp(current: number, target: number, speed: number, dt: number): number {
  const factor = 1 - Math.exp(-speed * dt);
  return current + (target - current) * factor;
}

export class StateMachine {
  private currentState: StateId = 0;
  private currentTheme: ColorThemeId = 0;
  private stateListeners = new Set<StateListener>();
  private themeListeners = new Set<ThemeListener>();

  private progress: SceneProgress = {
    idle: 1,
    ground: 0,
    tree: 0,
    lights: 0,
    gifts: 0,
    reindeer: 0,
    calm: 0,
    meteors: 0,
    aurora: 0,
    snowIntensity: 0.06,
  };

  public getState(): StateId {
    return this.currentState;
  }

  public getNextExpectedState(): StateId | null {
    if (this.currentState >= 9) return null;
    return (this.currentState + 1) as StateId;
  }

  public getTheme(): ColorThemeId {
    return this.currentTheme;
  }

  public cycleTheme(): ColorThemeId {
    this.currentTheme = ((this.currentTheme + 1) % 3) as ColorThemeId;
    for (const listener of this.themeListeners) {
      listener(this.currentTheme);
    }
    return this.currentTheme;
  }

  public setState(id: StateId): void {
    if (this.currentState === id) {
      if (id === 8) this.cycleTheme();
      return;
    }
    this.currentState = id;
    if (id === 8) {
      this.cycleTheme();
    }
    for (const listener of this.stateListeners) {
      listener(id);
    }
  }

  /**
   * Strict sequential transition for hand gestures:
   * Only advances current -> current + 1, never skips, never goes backward or to 0.
   */
  public tryGestureAdvance(detected: StateId | null): boolean {
    if (detected === null) return false;
    const expected = this.getNextExpectedState();
    if (expected === null || detected !== expected) return false;
    this.setState(expected);
    return true;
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

    const targetIdle = s === 0 ? 1 : 0;
    const targetGround = s >= 1 ? 1 : 0;
    const targetTree = s >= 2 ? 1 : 0;
    const targetLights = s >= 3 ? 1 : 0;
    const targetGifts = s >= 4 ? 1 : 0;
    const targetReindeer = s >= 5 ? 1 : 0;
    const targetCalm = s === 6 ? 1 : 0;
    const targetMeteors = s >= 7 ? 1 : 0;
    const targetAurora = s >= 9 ? 1 : 0;

    let targetSnow = 0.06;
    if (s === 0) targetSnow = 0.06;
    else if (s <= 4) targetSnow = 0.22;
    else if (s === 5) targetSnow = 0.82;
    else if (s === 6) targetSnow = 0.35;
    else if (s <= 8) targetSnow = 0.65;
    else targetSnow = 1.0;

    this.progress.idle = damp(this.progress.idle, targetIdle, 3.8, clampedDt);
    this.progress.ground = damp(this.progress.ground, targetGround, 4.2, clampedDt);
    this.progress.tree = damp(this.progress.tree, targetTree, 2.2, clampedDt);
    this.progress.lights = damp(this.progress.lights, targetLights, 3.2, clampedDt);
    this.progress.gifts = damp(this.progress.gifts, targetGifts, 2.8, clampedDt);
    this.progress.reindeer = damp(this.progress.reindeer, targetReindeer, 2.4, clampedDt);
    this.progress.calm = damp(this.progress.calm, targetCalm, 2.2, clampedDt);
    this.progress.meteors = damp(this.progress.meteors, targetMeteors, 3.0, clampedDt);
    this.progress.aurora = damp(this.progress.aurora, targetAurora, 2.0, clampedDt);
    this.progress.snowIntensity = damp(this.progress.snowIntensity, targetSnow, 2.0, clampedDt);
  }
}
