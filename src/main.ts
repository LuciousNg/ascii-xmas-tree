import './style.css';
import { AsciiRenderer } from './asciiRenderer';
import { AudioController } from './audio/audioController';
import { GestureRecognizer, GestureStabilizer, Point2D } from './gestureRecognizer';
import { HandTracker, HandTrackerStatus } from './handTracker';
import { KeyboardController } from './inputKeyboard';
import { StateMachine } from './stateMachine';
import { COLOR_THEMES, STATES_META, StateId } from './types';

interface HudRefs {
  cameraToggleBtn: HTMLButtonElement;
  musicToggleBtn: HTMLButtonElement;
  themeToggleBtn: HTMLButtonElement;
  liveStatusEl: HTMLElement;
  holdFillEl: HTMLElement;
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
        <div class="hud-next-hint" id="hud-next-hint"></div>
      </div>
      <div class="hud-controls" id="hud-controls"></div>
      <div class="hud-camera-section">
        <div class="hud-action-row">
          <button type="button" class="hud-cam-btn" id="camera-toggle-btn">
            Bật Cam
          </button>
          <button type="button" class="hud-music-btn" id="music-toggle-btn">
            Bật nhạc
          </button>
          <button type="button" class="hud-theme-btn" id="theme-toggle-btn" title="Đổi bảng màu (Phím T)">
            Màu: Classic
          </button>
        </div>
        <div class="hud-live-status" id="hud-live-status">
          Camera: Đang khởi tạo...
        </div>
        <div class="hud-hold-track" aria-hidden="true">
          <div class="hud-hold-fill" id="hud-hold-fill"></div>
        </div>
      </div>
    </div>
  `;

  const labelEl = root.querySelector<HTMLElement>('#hud-state-label')!;
  const descEl = root.querySelector<HTMLElement>('#hud-state-desc')!;
  const nextHintEl = root.querySelector<HTMLElement>('#hud-next-hint')!;
  const controlsEl = root.querySelector<HTMLElement>('#hud-controls')!;
  const cameraToggleBtn = root.querySelector<HTMLButtonElement>('#camera-toggle-btn')!;
  const musicToggleBtn = root.querySelector<HTMLButtonElement>('#music-toggle-btn')!;
  const themeToggleBtn = root.querySelector<HTMLButtonElement>('#theme-toggle-btn')!;
  const liveStatusEl = root.querySelector<HTMLElement>('#hud-live-status')!;
  const holdFillEl = root.querySelector<HTMLElement>('#hud-hold-fill')!;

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
    const nextId = stateMachine.getNextExpectedState();
    const nextMeta = nextId !== null ? STATES_META.find((m) => m.id === nextId) : null;

    labelEl.textContent = `0${meta.id} · ${meta.name}`;
    descEl.textContent = meta.description;
    nextHintEl.textContent = nextMeta
      ? `Chờ cử chỉ ${nextMeta.id}: ${nextMeta.gesture}`
      : 'Hoàn tất 8/8! Bấm phím 0 hoặc chọn 0 để reset';

    for (const [id, btn] of buttons.entries()) {
      btn.classList.toggle('is-active', id === activeId);
      btn.classList.toggle('is-next', id === nextId);
    }
  });

  stateMachine.subscribeTheme((themeId) => {
    const theme = COLOR_THEMES[themeId];
    themeToggleBtn.textContent = `Màu: ${theme.name}`;
  });

  themeToggleBtn.addEventListener('click', () => {
    stateMachine.cycleTheme();
  });

  return { cameraToggleBtn, musicToggleBtn, themeToggleBtn, liveStatusEl, holdFillEl };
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
  const gestureStabilizer = new GestureStabilizer(500, 140);
  const audioController = new AudioController();

  const { cameraToggleBtn, musicToggleBtn, liveStatusEl, holdFillEl } = createHud(
    hudRoot,
    stateMachine
  );

  let latestStatus: HandTrackerStatus = { state: 'idle', message: 'Đã tắt', handCount: 0 };
  let latestGestureLabel = 'Không thấy tay';
  let latestHoldProgress = 0;
  let handSprinklePointer: Point2D | null = null;
  let mouseSprinklePointer: Point2D | null = null;

  const updateLiveStatusLine = () => {
    if (latestStatus.state === 'running') {
      liveStatusEl.classList.remove('is-error');
      liveStatusEl.textContent = `Camera: Đang chạy | Số tay: ${latestStatus.handCount} | ${latestGestureLabel}`;
      holdFillEl.style.width = `${Math.round(latestHoldProgress * 100)}%`;
    } else if (latestStatus.state === 'loading') {
      liveStatusEl.classList.remove('is-error');
      liveStatusEl.textContent = `Camera: ${latestStatus.message}`;
      holdFillEl.style.width = '0%';
    } else if (latestStatus.state === 'error') {
      liveStatusEl.classList.add('is-error');
      liveStatusEl.textContent = `Camera: ${latestStatus.message} (Phím 0–8)`;
      holdFillEl.style.width = '0%';
    } else {
      liveStatusEl.classList.remove('is-error');
      liveStatusEl.textContent = 'Camera: Đã tắt | Dùng phím 0–8';
      holdFillEl.style.width = '0%';
    }
  };

  // Reset hold progress whenever state changes (e.g. via keyboard 0-9)
  stateMachine.subscribe(() => {
    gestureStabilizer.reset();
    latestHoldProgress = 0;
  });

  const handTracker = new HandTracker({
    videoEl,
    overlayCanvas,
    onLandmarks: (hands) => {
      const expected = stateMachine.getNextExpectedState();
      const raw = gestureRecognizer.recognize(hands);
      const stabilized = gestureStabilizer.update(raw, expected);

      latestGestureLabel = stabilized.label;
      latestHoldProgress = stabilized.holdProgress;
      handSprinklePointer = stabilized.sprinklePointer;

      if (stabilized.confirmedState !== null) {
        stateMachine.tryGestureAdvance(stabilized.confirmedState);
        gestureStabilizer.reset();
        latestHoldProgress = 0;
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
        ? 'Đang mở...'
        : isRunning
          ? 'Tắt Cam'
          : 'Bật Cam';

      if (!isRunning) {
        gestureStabilizer.reset();
        latestGestureLabel = 'Không thấy tay';
        latestHoldProgress = 0;
        handSprinklePointer = null;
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

  musicToggleBtn.addEventListener('click', () => {
    void audioController.toggle().then((isPlaying) => {
      musicToggleBtn.classList.toggle('is-active', isPlaying);
      musicToggleBtn.textContent = isPlaying ? 'Tắt nhạc' : 'Bật nhạc';
    });
  });

  // Optional mouse pointer fallback for testing State 8 when camera is off
  canvas.addEventListener('pointermove', (e) => {
    mouseSprinklePointer = {
      x: e.clientX / Math.max(1, window.innerWidth),
      y: e.clientY / Math.max(1, window.innerHeight),
    };
  });
  canvas.addEventListener('pointerleave', () => {
    mouseSprinklePointer = null;
  });

  // Auto-request webcam on startup (falls back gracefully to keyboard 0-8 on error/denial)
  void handTracker.start();

  let lastTime = performance.now();
  let rafId = 0;

  const tick = (now: number) => {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    stateMachine.update(dt);

    const activePointer =
      latestStatus.state === 'running' ? handSprinklePointer : mouseSprinklePointer;
    const emittingSnow = stateMachine.getState() === 8 && activePointer !== null;

    renderer.render(dt, stateMachine.getProgress(), stateMachine.getTheme(), {
      emitting: emittingSnow,
      pointer: activePointer,
    });

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    audioController.destroy();
    handTracker.destroy();
    keyboard.destroy();
    renderer.destroy();
  });
}

bootstrap();
