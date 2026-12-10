import './style.css';
import { AsciiRenderer } from './asciiRenderer';
import { GestureRecognizer } from './gestureRecognizer';
import { HandTracker, HandTrackerStatus } from './handTracker';
import { KeyboardController } from './inputKeyboard';
import { StateMachine } from './stateMachine';
import { STATES_META, StateId } from './types';

interface HudRefs {
  cameraToggleBtn: HTMLButtonElement;
  liveStatusEl: HTMLElement;
}

function createHud(root: HTMLElement, stateMachine: StateMachine): HudRefs {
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
      <div class="hud-camera-section">
        <button type="button" class="hud-cam-btn" id="camera-toggle-btn">
          Bật Camera
        </button>
        <div class="hud-live-status" id="hud-live-status">
          Camera: Đang khởi tạo...
        </div>
      </div>
    </div>
  `;

  const labelEl = root.querySelector<HTMLElement>('#hud-state-label')!;
  const descEl = root.querySelector<HTMLElement>('#hud-state-desc')!;
  const gestureEl = root.querySelector<HTMLElement>('#hud-gesture-hint')!;
  const controlsEl = root.querySelector<HTMLElement>('#hud-controls')!;
  const cameraToggleBtn = root.querySelector<HTMLButtonElement>('#camera-toggle-btn')!;
  const liveStatusEl = root.querySelector<HTMLElement>('#hud-live-status')!;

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
    gestureEl.textContent = `Cử chỉ: ${meta.gesture}`;

    for (const [id, btn] of buttons.entries()) {
      btn.classList.toggle('is-active', id === activeId);
    }
  });

  return { cameraToggleBtn, liveStatusEl };
}

function bootstrap(): void {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud');
  const cameraWidget = document.getElementById('camera-widget');
  const videoEl = document.getElementById('webcam') as HTMLVideoElement | null;
  const overlayCanvas = document.getElementById('hand-overlay') as HTMLCanvasElement | null;

  if (!canvas || !hudRoot || !cameraWidget || !videoEl || !overlayCanvas) {
    throw new Error('Missing required DOM elements in index.html');
  }

  const stateMachine = new StateMachine();
  const renderer = new AsciiRenderer(canvas);
  const keyboard = new KeyboardController(stateMachine);
  const gestureRecognizer = new GestureRecognizer();
  const { cameraToggleBtn, liveStatusEl } = createHud(hudRoot, stateMachine);

  let latestStatus: HandTrackerStatus = { state: 'idle', message: 'Đã tắt', handCount: 0 };
  let latestGestureLabel = 'Không thấy tay';

  const updateLiveStatusLine = () => {
    if (latestStatus.state === 'running') {
      liveStatusEl.classList.remove('is-error');
      liveStatusEl.textContent = `Camera: Đang chạy | Số tay: ${latestStatus.handCount} | Cử chỉ: ${latestGestureLabel}`;
    } else if (latestStatus.state === 'loading') {
      liveStatusEl.classList.remove('is-error');
      liveStatusEl.textContent = `Camera: ${latestStatus.message}`;
    } else if (latestStatus.state === 'error') {
      liveStatusEl.classList.add('is-error');
      liveStatusEl.textContent = `Camera: ${latestStatus.message} (Dùng phím 1–5)`;
    } else {
      liveStatusEl.classList.remove('is-error');
      liveStatusEl.textContent = 'Camera: Đã tắt | Dùng phím 1–5';
    }
  };

  const handTracker = new HandTracker({
    videoEl,
    overlayCanvas,
    onLandmarks: (hands) => {
      const result = gestureRecognizer.recognize(hands);
      latestGestureLabel = result.label;
      if (result.state !== null) {
        stateMachine.setState(result.state);
      }
      updateLiveStatusLine();
    },
    onStatusChange: (status) => {
      latestStatus = status;
      const isRunning = status.state === 'running';
      const isLoading = status.state === 'loading';

      cameraWidget.classList.toggle('is-hidden', !isRunning);
      cameraToggleBtn.disabled = isLoading;
      cameraToggleBtn.classList.toggle('is-active', isRunning);
      cameraToggleBtn.textContent = isLoading
        ? 'Đang mở Camera...'
        : isRunning
          ? 'Tắt Camera'
          : 'Bật Camera';

      if (!isRunning) {
        gestureRecognizer.reset();
        latestGestureLabel = 'Không thấy tay';
      }
      updateLiveStatusLine();
    },
  });

  cameraToggleBtn.addEventListener('click', () => {
    if (handTracker.isRunning()) {
      handTracker.stop();
    } else {
      void handTracker.start();
    }
  });

  // Auto-request webcam on startup (falls back gracefully to keyboard 1-5 on error/denial)
  void handTracker.start();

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
    handTracker.destroy();
    keyboard.destroy();
    renderer.destroy();
  });
}

bootstrap();
