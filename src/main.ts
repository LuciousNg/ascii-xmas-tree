import '@fontsource/space-grotesk/500.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import { AsciiRenderer } from './asciiRenderer';
import { AudioController } from './audio/audioController';
import { DebugPanel } from './debugPanel';
import { ControllerOutput, GestureController } from './gestureController';
import { GestureRecorder, Recording } from './gestureRecorder';
import { HandTracker, HandTrackerStatus } from './handTracker';
import { KeyboardController } from './inputKeyboard';
import { StateMachine } from './stateMachine';
import { FINAL_STATE, StateId } from './types';
import { EXTRA_GUIDE, EXTRAS_UNLOCK_NOTE, GuideEntry, STEP_GUIDE, StepWithGesture } from './gestureGuide';
import {
  ICON_CAMERA,
  ICON_CHEVRON_LEFT,
  ICON_CLOSE,
  ICON_LIST,
  ICON_REPLAY,
  ICON_SOUND_OFF,
  ICON_SOUND_ON,
  ICON_THEME,
} from './ui/icons';
import { buildPanelView } from './ui/panelModel';

type IconName = 'sound-on' | 'sound-off' | 'list' | 'theme' | 'camera' | 'chevron' | 'replay' | 'close';

const ICONS: Record<IconName, string> = {
  'sound-on': ICON_SOUND_ON,
  'sound-off': ICON_SOUND_OFF,
  list: ICON_LIST,
  theme: ICON_THEME,
  camera: ICON_CAMERA,
  chevron: ICON_CHEVRON_LEFT,
  replay: ICON_REPLAY,
  close: ICON_CLOSE,
};

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} in index.html`);
  return el as T;
}

/** Icons are static SVG strings from icons.ts, never user data. */
function setIcon(slot: Element, name: IconName): void {
  slot.innerHTML = ICONS[name];
}

function fillIcons(): void {
  document.querySelectorAll<HTMLElement>('.icon-slot[data-icon]').forEach((slot) => {
    setIcon(slot, slot.dataset.icon as IconName);
  });
}

function guideItem(entry: GuideEntry, num: string): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'guide-row';
  const parts: Array<[string, string]> = [
    ['guide-num', num],
    ['guide-name', entry.name],
    ['guide-how', entry.how],
    ['guide-purpose', entry.purpose],
  ];
  for (const [cls, text] of parts) {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = text;
    // On a phone the row stacks and these may take two lines; on wider windows they stay on one.
    if (cls === 'guide-how' || cls === 'guide-purpose') el.dataset.wrap = '';
    li.appendChild(el);
  }
  return li;
}

interface GestureListRefs {
  open(currentNext: number | null): void;
}

function createGestureList(): GestureListRefs {
  const modal = byId('gesture-list');
  const steps = byId('guide-steps');
  const extras = byId('guide-extras');
  byId('guide-extras-note').textContent = EXTRAS_UNLOCK_NOTE;

  const stepItems = (Object.keys(STEP_GUIDE) as unknown as StepWithGesture[]).map((id) => {
    const li = guideItem(STEP_GUIDE[id], String(id));
    steps.appendChild(li);
    return { id: Number(id), li };
  });
  EXTRA_GUIDE.forEach((entry) => extras.appendChild(guideItem(entry, '+')));

  let opener: HTMLElement | null = null;
  const close = () => {
    modal.hidden = true;
    opener?.focus();
  };
  byId('gesture-list-close').addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  window.addEventListener('keydown', (e) => {
    if (modal.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    // Keep keyboard focus inside the open list.
    const focusables = [...modal.querySelectorAll<HTMLElement>('button, a[href]')];
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  return {
    open(currentNext) {
      for (const { id, li } of stepItems) {
        li.classList.toggle('is-current', id === currentNext);
        if (id === currentNext) li.setAttribute('aria-current', 'step');
        else li.removeAttribute('aria-current');
      }
      opener = document.activeElement as HTMLElement | null;
      modal.hidden = false;
      byId('gesture-list-close').focus();
    },
  };
}

interface SidePanelRefs {
  soundBtn: HTMLButtonElement;
  cameraBtn: HTMLButtonElement;
  cameraBtnText: HTMLElement;
  statusEl: HTMLElement;
  holdFillEl: HTMLElement;
  setSound(on: boolean): void;
}

function createSidePanel(stateMachine: StateMachine, gestureList: GestureListRefs): SidePanelRefs {
  const tab = byId('side-tab');
  const toggle = byId<HTMLButtonElement>('tab-toggle');
  const doneEl = byId('tab-done');
  const nextNameEl = byId('tab-next-name');
  const nextHowEl = byId('tab-next-how');
  const noteEl = byId('tab-note');
  const soundBtn = byId<HTMLButtonElement>('btn-sound');
  const themeBtn = byId<HTMLButtonElement>('btn-theme');

  const setOpen = (open: boolean) => {
    tab.classList.toggle('is-open', open);
    // A folded tab is off screen: keep its buttons out of the keyboard order.
    tab.querySelector<HTMLElement>('.side-tab-panel')!.inert = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? 'Thu gọn bảng' : 'Mở bảng';
    toggle.setAttribute('aria-label', toggle.title);
  };
  toggle.addEventListener('click', () => setOpen(!tab.classList.contains('is-open')));
  // On a phone the open tab would cover the tree: start folded there.
  if (window.matchMedia('(max-width: 40rem), (max-height: 30rem)').matches) setOpen(false);

  const stepCountEl = byId('tab-step-count');
  const stepFillEl = byId('step-fill');
  const stepSlotEl = byId('step-slot');

  const render = () => {
    const state = stateMachine.getState();
    const view = buildPanelView(state, stateMachine.getTheme());
    doneEl.textContent = view.done;
    stepCountEl.textContent = `${state}/${FINAL_STATE}`;
    stepFillEl.style.transform = `scaleX(${state / FINAL_STATE})`;
    stepSlotEl.setAttribute('aria-valuenow', String(state));
    nextNameEl.textContent = view.next ? view.next.name : 'Đã xong tất cả các bước';
    nextHowEl.textContent = view.next?.how ?? '';
    noteEl.textContent = view.note;
    byId('hold-slot').hidden = !view.next;
    themeBtn.disabled = !view.themeEnabled;
    themeBtn.title = view.themeTitle;
  };
  stateMachine.subscribe(render);
  stateMachine.subscribeTheme(render);

  themeBtn.addEventListener('click', () => {
    stateMachine.changeThemeManually();
  });
  byId('btn-list').addEventListener('click', () => {
    gestureList.open(stateMachine.getNextStep());
  });

  const soundIcon = soundBtn.querySelector('.icon-slot')!;
  return {
    soundBtn,
    cameraBtn: byId<HTMLButtonElement>('btn-camera'),
    cameraBtnText: byId('btn-camera-text'),
    statusEl: byId('tab-status'),
    holdFillEl: byId('hold-fill'),
    setSound(on) {
      soundBtn.classList.toggle('is-on', on);
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.title = on ? 'Tắt âm thanh' : 'Bật âm thanh';
      setIcon(soundIcon, on ? 'sound-on' : 'sound-off');
    },
  };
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
  const canvas = byId<HTMLCanvasElement>('scene');
  const cameraWidget = byId('camera-widget');
  const videoEl = byId<HTMLVideoElement>('webcam');
  const overlayCanvas = byId<HTMLCanvasElement>('hand-overlay');
  fillIcons();

  const stateMachine = new StateMachine();
  const renderer = new AsciiRenderer(canvas);
  const gestureController = new GestureController();
  const audioController = new AudioController();
  const debugPanel = new DebugPanel(document.body);
  const recorder = new GestureRecorder();
  let recordNote = '';

  const panel = createSidePanel(stateMachine, createGestureList());
  const { cameraBtn, cameraBtnText, statusEl: liveStatusEl, holdFillEl } = panel;

  const keyboard = new KeyboardController({
    onReset: () => stateMachine.reset(),
    onToggleDebug: () => {
      debugPanel.toggle();
      syncTestHook();
    },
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
      recordNote = 'Đang ghi 3 giây';
      updateLiveStatusLine();
    },
  });

  // Test hook for scripts (scripts/check-scenes.mjs): present only while the debug panel is on.
  // It stands in for the hands: steps, the sprinkle position (0..1, mirrored), the spin shake.
  const testHook = {
    setState: (id: StateId) => stateMachine.debugSetState(id),
    setSprinkle: (x: number | null) => stateMachine.setSprinkle(typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : null),
    setSpinning: (on: boolean) => stateMachine.setSpinning(on),
    changeTheme: () => stateMachine.changeThemeManually(),
    reset: () => stateMachine.reset(),
    progress: () => ({ ...stateMachine.getProgress() }),
    stats: () => renderer.getStats(),
  };
  const hookWindow = window as unknown as { __xmasTest?: typeof testHook };
  function syncTestHook(): void {
    if (debugPanel.isVisible()) hookWindow.__xmasTest = testHook;
    else delete hookWindow.__xmasTest;
  }

  let latestStatus: HandTrackerStatus = { state: 'idle', message: 'Chưa bật', handCount: 0 };
  let latestOutput: ControllerOutput | null = null;

  const statusCamera = byId('status-camera');
  const statusHands = byId('status-hands');
  const statusGesture = byId('status-gesture');
  const statusRecordRow = byId('status-record-row');
  const statusRecord = byId('status-record');

  const updateLiveStatusLine = () => {
    const running = latestStatus.state === 'running';
    const hands = running ? latestStatus.handCount : 0;
    liveStatusEl.dataset.state = latestStatus.state;
    liveStatusEl.classList.toggle('is-error', latestStatus.state === 'error');
    liveStatusEl.classList.toggle('has-hands', hands > 0);
    statusCamera.textContent = running ? 'Đang chạy' : latestStatus.state === 'idle' ? 'Đã tắt' : latestStatus.message;
    statusHands.textContent = String(hands);
    statusGesture.textContent = running ? (latestOutput?.raw ?? 'Không thấy tay') : 'Chưa có';
    statusCamera.title = statusCamera.textContent;
    statusGesture.title = statusGesture.textContent;
    statusRecordRow.hidden = !recordNote;
    statusRecord.textContent = recordNote;
    holdFillEl.style.transform = `scaleX(${running ? (latestOutput?.progress ?? 0) : 0})`;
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
      cameraBtn.disabled = isLoading;
      cameraBtn.classList.toggle('is-on', isRunning);
      cameraBtnText.textContent = isLoading ? 'Đang mở' : isRunning ? 'Tắt camera' : 'Bật camera';

      if (!isRunning) {
        gestureController.reset();
        latestOutput = null;
        stateMachine.setSprinkle(null);
        stateMachine.setSpinning(false);
      }
      updateLiveStatusLine();
    },
  });

  cameraBtn.addEventListener('click', () => {
    if (handTracker.isRunning()) {
      handTracker.stop();
    } else {
      void handTracker.start();
    }
  });

  panel.setSound(false);
  panel.soundBtn.addEventListener('click', () => {
    void audioController.toggle().then((on) => panel.setSound(on));
  });

  byId('btn-replay').addEventListener('click', () => stateMachine.reset());

  // Camera and AudioContext start only from this click (browser autoplay policy).
  const intro = byId('intro');
  const startBtn = byId<HTMLButtonElement>('btn-start');
  startBtn.addEventListener(
    'click',
    () => {
      void audioController.start().then(() => panel.setSound(audioController.isPlaying()));
      void handTracker.start();
      intro.classList.add('is-leaving');
      document.body.classList.remove('is-intro');
      window.setTimeout(() => {
        intro.hidden = true;
      }, 200);
    },
    { once: true }
  );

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

    const sceneStats = renderer.getStats();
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
        treeParticles: sceneStats.treeParticles,
        treeParticlesMax: sceneStats.treeParticlesMax,
        treeParticlesFloor: sceneStats.treeParticlesFloor,
        frameMs: sceneStats.frameMs,
        renderMs: sceneStats.renderMs,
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
