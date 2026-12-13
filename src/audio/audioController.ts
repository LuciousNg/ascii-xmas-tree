import type { SceneProgress, StateId } from '../types';
import { SceneMarks, SoundCues } from './soundCues';
import { SoundEngine } from './soundEngine';

/**
 * Owns the AudioContext. Nothing exists or plays before `start()`, which must run inside the Start
 * button's click (autoplay policy). The sound button fades in and out; muted stays muted across a
 * replay. A hidden tab suspends the context and a visible one resumes it.
 */
export class AudioController {
  private ctx: AudioContext | null = null;
  private engine: SoundEngine | null = null;
  private readonly cues: SoundCues;
  private wantOn = true;
  private readonly onVisibility = () => {
    if (!this.ctx) return;
    if (document.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  };

  constructor(marks: SceneMarks) {
    this.cues = new SoundCues(marks);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  public isPlaying(): boolean {
    return this.engine !== null && this.wantOn;
  }

  /** Start button: creates (or resumes) the context and starts the snowy ambience. */
  public async start(): Promise<void> {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.engine = new SoundEngine(this.ctx);
      this.engine.setEnabled(this.wantOn, 0);
      this.engine.startAmbience(this.ctx.currentTime + 0.05);
    }
    if (this.ctx.state === 'suspended' && !document.hidden) await this.ctx.resume();
  }

  /** Sound button. Before Start it only records the choice. */
  public async toggle(): Promise<boolean> {
    this.wantOn = !this.wantOn;
    if (this.engine) {
      if (this.wantOn) await this.start();
      this.engine.setEnabled(this.wantOn);
    }
    return this.isPlaying();
  }

  /** Once per frame: compares the scene with the last frame and plays what has just happened. */
  public update(state: StateId, progress: Readonly<SceneProgress>, dt: number, sprinkleCount: number, sparkCount: number): void {
    const running = this.engine !== null && this.ctx?.state === 'running';
    this.cues.update(running ? this.engine : null, state, progress, dt, sprinkleCount, sparkCount);
    if (running) this.engine!.update();
  }

  /** For the debug panel. */
  public debugLine(): string {
    if (!this.ctx || !this.engine) return 'Audio: not started';
    return `Audio: ${this.ctx.state}${this.wantOn ? '' : ' (muted)'}, voices ${this.engine.voiceCount()}`;
  }

  public destroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
    this.engine = null;
  }
}
