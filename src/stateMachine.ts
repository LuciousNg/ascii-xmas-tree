import { SceneProgress, StateId } from './types';

type StateListener = (state: StateId) => void;

function damp(current: number, target: number, speed: number, dt: number): number {
  const factor = 1 - Math.exp(-speed * dt);
  return current + (target - current) * factor;
}

export class StateMachine {
  private currentState: StateId = 1;
  private listeners = new Set<StateListener>();

  private progress: SceneProgress = {
    ground: 0,
    tree: 0,
    lights: 0,
    gifts: 0,
    reindeer: 0,
    snowIntensity: 0.22,
  };

  public getState(): StateId {
    return this.currentState;
  }

  public setState(id: StateId): void {
    if (this.currentState === id) return;
    this.currentState = id;
    for (const listener of this.listeners) {
      listener(id);
    }
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.currentState);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getProgress(): Readonly<SceneProgress> {
    return this.progress;
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.1);
    const s = this.currentState;

    const targetGround = 1;
    const targetTree = s >= 2 ? 1 : 0;
    const targetLights = s >= 3 ? 1 : 0;
    const targetGifts = s >= 4 ? 1 : 0;
    const targetReindeer = s >= 5 ? 1 : 0;
    const targetSnow = s >= 5 ? 1 : 0.22;

    this.progress.ground = damp(this.progress.ground, targetGround, 4.2, clampedDt);
    this.progress.tree = damp(this.progress.tree, targetTree, 2.2, clampedDt);
    this.progress.lights = damp(this.progress.lights, targetLights, 3.2, clampedDt);
    this.progress.gifts = damp(this.progress.gifts, targetGifts, 2.8, clampedDt);
    this.progress.reindeer = damp(this.progress.reindeer, targetReindeer, 2.4, clampedDt);
    this.progress.snowIntensity = damp(this.progress.snowIntensity, targetSnow, 2.0, clampedDt);
  }
}
