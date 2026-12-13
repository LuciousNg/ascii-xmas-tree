import { GESTURE_CONFIG, GestureConfig } from './config';

export interface DebugInfo {
  raw: string;
  handCount: number;
  state: number;
  lockMs: number;
  pending: string;
  progress: number;
  metrics: Record<string, string>;
  fps: number;
  /** Tree particles drawn now, generated, and the floor of the automatic quality. */
  treeParticles: number;
  treeParticlesMax: number;
  treeParticlesFloor: number;
  frameMs: number;
  renderMs: number;
  /** AudioContext state and voices playing. */
  audio: string;
}

const REFRESH_MS = 100;

/** Toggled with key D. Shows live gesture data and lets the thresholds be edited. */
export class DebugPanel {
  private readonly root: HTMLElement;
  private readonly infoEl: HTMLElement;
  private visible = false;
  private lastRender = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'debug-panel is-hidden';

    const title = document.createElement('div');
    title.className = 'debug-title';
    title.textContent = 'Debug | D: hide | 0-7: jump to step | R: replay | L: record 3 s';

    this.infoEl = document.createElement('pre');
    this.infoEl.className = 'debug-info';

    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Gesture thresholds (live edit)';
    const configEl = document.createElement('div');
    configEl.className = 'debug-config';
    details.append(summary, configEl);

    for (const key of Object.keys(GESTURE_CONFIG) as Array<keyof GestureConfig>) {
      const label = document.createElement('label');
      const name = document.createElement('span');
      name.textContent = key;
      const input = document.createElement('input');
      input.type = 'number';
      input.step = 'any';
      input.value = String(GESTURE_CONFIG[key]);
      input.addEventListener('change', () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) GESTURE_CONFIG[key] = v;
        else input.value = String(GESTURE_CONFIG[key]);
      });
      label.append(name, input);
      configEl.appendChild(label);
    }

    this.root.append(title, this.infoEl, details);
    parent.appendChild(this.root);
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public toggle(): boolean {
    this.visible = !this.visible;
    this.root.classList.toggle('is-hidden', !this.visible);
    return this.visible;
  }

  public update(info: DebugInfo, nowMs: number): void {
    if (!this.visible || nowMs - this.lastRender < REFRESH_MS) return;
    this.lastRender = nowMs;

    const lines = [
      `FPS: ${info.fps.toFixed(0)} (${info.frameMs.toFixed(1)} ms/frame, render ${info.renderMs.toFixed(1)} ms)`,
      `Tree cells: ${info.treeParticles}/${info.treeParticlesMax} (floor ${info.treeParticlesFloor})`,
      info.audio,
      `Current step: ${info.state}`,
      `Locked for: ${Math.ceil(info.lockMs)} ms`,
      `Hands: ${info.handCount}`,
      `Raw gesture: ${info.raw}`,
      `Waiting for: ${info.pending}`,
      `Progress: ${Math.round(info.progress * 100)}%`,
      ...Object.entries(info.metrics).map(([k, v]) => `${k}: ${v}`),
    ];
    this.infoEl.textContent = lines.join('\n');
  }
}
