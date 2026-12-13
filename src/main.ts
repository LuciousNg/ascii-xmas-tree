import './style.css';
import { AsciiRenderer } from './asciiRenderer';
import { AudioController } from './audio/audioController';
import { DebugPanel } from './debugPanel';
import { ControllerOutput, GestureController } from './gestureController';
import { GestureRecorder, Recording } from './gestureRecorder';
import { HandTracker, HandTrackerStatus } from './handTracker';
import { KeyboardController } from './inputKeyboard';
import { StateMachine } from './stateMachine';
import { COLOR_THEMES, EXTRA_GESTURES_HINT, LAST_SEQUENTIAL_STATE, STATES_META } from './types';

interface HudRefs {
  cameraToggleBtn: HTMLButtonElement;
  musicToggleBtn: HTMLButtonElement;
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
      <div class="hud-camera-section">
        <div class="hud-action-row">
          <button type="button" class="hud-cam-btn" id="camera-toggle-btn">Bật Cam</button>
          <button type="button" class="hud-music-btn" id="music-toggle-btn">Bật nhạc</button>
          <button type="button" class="hud-theme-btn" id="theme-toggle-btn" title="Đổi màu cây">Màu</button>
        </div>
        <div class="hud-live-status" id="hud-live-status">Camera: Đang khởi tạo...</div>
        <div class="hud-hold-track" aria-hidden="true">
          <div class="hud-hold-fill" id="hud-hold-fill"></div>
        </div>
      </div>
    </div>
  `;

  const labelEl = root.querySelector<HTMLElement>('#hud-state-label')!;
  const descEl = root.querySelector<HTMLElement>('#hud-state-desc')!;
  const nextHintEl = root.querySelector<HTMLElement>('#hud-next-hint')!;
  const cameraToggleBtn = root.querySelector<HTMLButtonElement>('#camera-toggle-btn')!;
  const musicToggleBtn = root.querySelector<HTMLButtonElement>('#music-toggle-btn')!;
  const themeToggleBtn = root.querySelector<HTMLButtonElement>('#theme-toggle-btn')!;
  const liveStatusEl = root.querySelector<HTMLElement>('#hud-live-status')!;
  const holdFillEl = root.querySelector<HTMLElement>('#hud-hold-fill')!;

  stateMachine.subscribe((activeId) => {
    const meta = STATES_META[activeId];
    const nextId = stateMachine.getNextStep();

    labelEl.textContent = `Bước ${meta.id}: ${meta.name}`;
    descEl.textContent = meta.description;
    if (activeId < LAST_SEQUENTIAL_STATE && nextId !== null) {
      nextHintEl.textContent = `Tiếp theo: ${STATES_META[nextId].gesture}`;
    } else if (activeId === LAST_SEQUENTIAL_STATE) {
      nextHintEl.textContent = `Tiếp theo: ${STATES_META[LAST_SEQUENTIAL_STATE + 1].gesture}. ${EXTRA_GESTURES_HINT}`;
    } else {
      nextHintEl.textContent = EXTRA_GESTURES_HINT;
    }
    themeToggleBtn.disabled = !stateMachine.canChangeThemeManually();
  });

  stateMachine.subscribeTheme((themeId) => {
    themeToggleBtn.textContent = `Màu: ${COLOR_THEMES[themeId].name}`;
  });

  themeToggleBtn.addEventListener('click', () => {
    stateMachine.changeThemeManually();
  });

  return { cameraToggleBtn, musicToggleBtn, liveStatusEl, holdFillEl };
}

function downloadRecording(rec: Recording): void {
  const stamp = rec.createdAt.replace(/[:.]/g, '-');
  const blob = new Blob([JSON.stringify(rec, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cu-chi-buoc${rec.state}-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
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
  const gestureController = new GestureController();
  const audioController = new AudioController();
  const debugPanel = new DebugPanel(document.body);
  const recorder = new GestureRecorder();
  let recordNote = '';

  const { cameraToggleBtn, musicToggleBtn, liveStatusEl, holdFillEl } = createHud(hudRoot, stateMachine);

  const keyboard = new KeyboardController({
    onReset: () => stateMachine.reset(),
    onToggleDebug: () => debugPanel.toggle(),
    isDebugOn: () => debugPanel.isVisible(),
    onDebugState: (id) => stateMachine.debugSetState(id),
    onRecord: () => {
      if (recorder.isRecording()) return;
      if (!handTracker.isRunning()) {
        recordNote = 'Ghi: camera chưa chạy';
        updateLiveStatusLine();
        return;
      }
      recorder.start(performance.now(), stateMachine.getState(), {
        width: videoEl.videoWidth,
        height: videoEl.videoHeight,
      });
      recordNote = 'Đang ghi 3 giây...';
      updateLiveStatusLine();
    },
  });

  let latestStatus: HandTrackerStatus = { state: 'idle', message: 'Đã tắt', handCount: 0 };
  let latestOutput: ControllerOutput | null = null;

  const updateLiveStatusLine = () => {
    if (latestStatus.state === 'running') {
      liveStatusEl.classList.remove('is-error');
      liveStatusEl.textContent = `Camera: Đang chạy | Số tay: ${latestStatus.handCount} | ${latestOutput?.raw ?? 'Không thấy tay'}${recordNote ? ` | ${recordNote}` : ''}`;
      holdFillEl.style.width = `${Math.round((latestOutput?.progress ?? 0) * 100)}%`;
      return;
    }
    liveStatusEl.classList.toggle('is-error', latestStatus.state === 'error');
    liveStatusEl.textContent =
      (latestStatus.state === 'idle' ? 'Camera: Đã tắt' : `Camera: ${latestStatus.message}`) +
      (recordNote ? ` | ${recordNote}` : '');
    holdFillEl.style.width = '0%';
  };

  // Any state change (gesture, reset, debug key) restarts gesture tracking.
  stateMachine.subscribe(() => {
    gestureController.reset();
  });

  const applyOutput = (out: ControllerOutput, now: number) => {
    for (const e of out.events) {
      if (e.kind === 'step') stateMachine.tryAdvance(e.to, now);
      else stateMachine.tryGestureTheme(now);
    }
    stateMachine.setSprinkle(out.sprinkleX);
    stateMachine.setSpinning(out.spinning);
  };

  const handTracker = new HandTracker({
    videoEl,
    overlayCanvas,
    onLandmarks: (hands) => {
      const now = performance.now();
      const rec = recorder.push(hands, now);
      if (rec) {
        downloadRecording(rec);
        recordNote = `Đã ghi ${rec.frames.length} khung`;
      }
      const out = gestureController.update(hands, now, {
        state: stateMachine.getState(),
        locked: stateMachine.isLocked(now),
      });
      applyOutput(out, now);
      latestOutput = out;
      updateLiveStatusLine();
    },
    onStatusChange: (status) => {
      latestStatus = status;
      const isRunning = status.state === 'running';
      const isLoading = status.state === 'loading';

      cameraWidget.classList.toggle('is-hidden', !isRunning);
      cameraToggleBtn.disabled = isLoading;
      cameraToggleBtn.classList.toggle('is-active', isRunning);
      cameraToggleBtn.textContent = isLoading ? 'Đang mở...' : isRunning ? 'Tắt Cam' : 'Bật Cam';

      if (!isRunning) {
        gestureController.reset();
        latestOutput = null;
        stateMachine.setSprinkle(null);
        stateMachine.setSpinning(false);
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

  void handTracker.start();

  let lastTime = performance.now();
  let fps = 60;
  let rafId = 0;

  const tick = (now: number) => {
    const dtMs = Math.max(0.001, now - lastTime);
    const dt = Math.min(dtMs / 1000, 0.1);
    lastTime = now;
    fps = fps * 0.92 + (1000 / dtMs) * 0.08;

    stateMachine.update(dt);
    renderer.render(dt, stateMachine.getProgress(), stateMachine.getTheme(), stateMachine.getSprinkleX());

    debugPanel.update(
      {
        raw: latestOutput?.raw ?? 'Không thấy tay',
        handCount: latestStatus.handCount,
        state: stateMachine.getState(),
        lockMs: stateMachine.lockRemainingMs(performance.now()),
        pending: latestOutput?.pending ?? '',
        progress: latestOutput?.progress ?? 0,
        metrics: latestOutput?.metrics ?? {},
        fps,
      },
      now
    );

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
