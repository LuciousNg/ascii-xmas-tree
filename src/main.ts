import './style.css';
import { AsciiRenderer } from './asciiRenderer';
import { KeyboardController } from './inputKeyboard';
import { StateMachine } from './stateMachine';
import { STATES_META, StateId } from './types';

function createHud(root: HTMLElement, stateMachine: StateMachine): void {
  root.innerHTML = `
    <div class="hud-card">
      <div class="hud-header">
        <span class="hud-badge">3D ASCII</span>
        <span class="hud-title">Christmas Tree</span>
      </div>
      <div class="hud-current">
        <div class="hud-state-label" id="hud-state-label"></div>
        <div class="hud-state-desc" id="hud-state-desc"></div>
        <div class="hud-gesture-hint" id="hud-gesture-hint"></div>
      </div>
      <div class="hud-controls" id="hud-controls"></div>
    </div>
  `;

  const labelEl = root.querySelector<HTMLElement>('#hud-state-label')!;
  const descEl = root.querySelector<HTMLElement>('#hud-state-desc')!;
  const gestureEl = root.querySelector<HTMLElement>('#hud-gesture-hint')!;
  const controlsEl = root.querySelector<HTMLElement>('#hud-controls')!;

  const buttons = new Map<StateId, HTMLButtonElement>();

  for (const meta of STATES_META) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hud-btn';
    btn.title = `${meta.name} (Phím ${meta.id})`;
    btn.innerHTML = `<span class="hud-key">${meta.id}</span><span class="hud-btn-name">${meta.name}</span>`;
    btn.addEventListener('click', () => {
      stateMachine.setState(meta.id);
    });
    controlsEl.appendChild(btn);
    buttons.set(meta.id, btn);
  }

  stateMachine.subscribe((activeId) => {
    const meta = STATES_META.find((m) => m.id === activeId) ?? STATES_META[0];
    labelEl.textContent = `0${meta.id} · ${meta.name}`;
    descEl.textContent = meta.description;
    gestureEl.textContent = `Cử chỉ (M2): ${meta.gesture}`;

    for (const [id, btn] of buttons.entries()) {
      btn.classList.toggle('is-active', id === activeId);
    }
  });
}

function bootstrap(): void {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud');

  if (!canvas || !hudRoot) {
    throw new Error('Missing #scene canvas or #hud container in index.html');
  }

  const stateMachine = new StateMachine();
  const renderer = new AsciiRenderer(canvas);
  const keyboard = new KeyboardController(stateMachine);
  createHud(hudRoot, stateMachine);

  let lastTime = performance.now();
  let rafId = 0;

  const tick = (now: number) => {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    stateMachine.update(dt);
    renderer.render(dt, stateMachine.getProgress());

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    keyboard.destroy();
    renderer.destroy();
  });
}

bootstrap();
