import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/jetbrains-mono/400.css';
import { AsciiRenderer } from './asciiRenderer';
import { AudioController } from './audio/audioController';
import { DebugPanel } from './debugPanel';
import { ControllerOutput, GestureController } from './gestureController';
import { GestureRecorder, Recording } from './gestureRecorder';
import { HandTracker, HandTrackerError, HandTrackerStatus } from './handTracker';
import { KeyboardController } from './inputKeyboard';
import { StateMachine } from './stateMachine';
import { FINAL_STATE, LAST_SEQUENTIAL_STATE, StateId } from './types';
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
import { buildPanelView, easeHold, guideCardState } from './ui/panelModel';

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

/** One card of the gesture list: a number badge, the name with what it does, how to make it. */
function guideItem(entry: GuideEntry, num: string): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'guide-card';
  const span = (cls: string, text: string, wrap = false) => {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = text;
    if (wrap) el.dataset.wrap = '';
    return el;
  };
  li.appendChild(span('guide-num num', num));
  const body = document.createElement('div');
  body.className = 'guide-body';
  const head = document.createElement('div');
  head.className = 'guide-head';
  head.append(span('guide-name', entry.name), span('guide-purpose', entry.purpose));
  body.append(head, span('guide-how', entry.how, true));
  li.appendChild(body);
  return li;
}

interface GestureListRefs {
  open(state: StateId): void;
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
  const extraItems = EXTRA_GUIDE.map((entry) => {
    const li = guideItem(entry, '+');
    extras.appendChild(li);
    return li;
  });
  const sub = byId('gesture-list-sub');
  const mark = (li: HTMLElement, st: 'done' | 'current' | 'todo' | 'locked' | 'open') => {
    li.dataset.state = st;
    if (st === 'current') li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  };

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
    open(state) {
      for (const { id, li } of stepItems) mark(li, guideCardState(id, state));
      for (const li of extraItems) mark(li, state >= LAST_SEQUENTIAL_STATE ? 'open' : 'locked');
      sub.textContent = state >= FINAL_STATE ? `All ${FINAL_STATE} steps done` : `${state}/${FINAL_STATE} steps done`;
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
    toggle.title = open ? 'Collapse panel' : 'Open panel';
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
    // The track lights one heat band per step (style.css); the fill reveals them from the left.
    stepFillEl.style.setProperty('--reached', String(state / FINAL_STATE));
    stepSlotEl.setAttribute('aria-valuenow', String(state));
    nextNameEl.textContent = view.next ? view.next.name : 'All steps done';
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
    gestureList.open(stateMachine.getState());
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
      soundBtn.title = on ? 'Sound off' : 'Sound on';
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

/** What the intro says when the camera cannot be used, by reason. */
const CAMERA_ERROR_TEXT: Record<HandTrackerError, string> = {
  insecure: 'The camera only works on a secure page. Open this site over HTTPS (or on localhost).',
  unsupported: 'This browser cannot use a camera. Try a recent Chrome, Edge, Firefox or Safari.',
  denied: 'Camera access was blocked. Allow the camera for this site (the camera icon in the address bar), then try again.',
  'no-camera': 'No camera was found. Connect one, then try again.',
  busy: 'The camera is in use by another app. Close that app, then try again.',
  model: 'The hand model could not be loaded. Check the connection, then try again.',
  other: 'The camera could not start.',
};

/** Shows a message on the intro in place of the Start button (and, if given, the actions). */
function showIntroMessage(text: string, actions: boolean): void {
  const intro = byId('intro');
  byId('btn-start').hidden = true;
  byId('intro-error-text').textContent = text;
  byId('intro-error').hidden = false;
  for (const el of document.querySelectorAll<HTMLElement>('.intro-error-keys, .intro-error-actions')) el.hidden = !actions;
  intro.hidden = false;
  intro.classList.remove('is-leaving');
  document.body.classList.add('is-intro');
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
  const audioController = new AudioController({
    ...renderer.getSoundMarks(),
    lineCounts: () => renderer.getSkyLineCounts(),
  });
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
    stepKeysOn: () => debugPanel.isVisible() || cameraUnusable,
    onDebugState: (id) => stateMachine.debugSetState(id),
    onRecord: () => {
      if (recorder.isRecording()) return;
      if (!handTracker.isRunning()) {
        recordNote = 'Record: camera is off';
        updateLiveStatusLine();
        return;
      }
      recorder.start(performance.now(), stateMachine.getState(), {
        width: videoEl.videoWidth,
        height: videoEl.videoHeight,
      });
      recordNote = 'Recording 3 seconds';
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
    /** Step 7 figures in the sky now (names, star positions in CSS px), and a way to pick them. */
    sky: () => renderer.getConstellations(),
    setConstellations: (ids: number[]) => renderer.setConstellations(Array.isArray(ids) ? ids : []),
  };
  const hookWindow = window as unknown as { __xmasTest?: typeof testHook };
  function syncTestHook(): void {
    if (debugPanel.isVisible()) hookWindow.__xmasTest = testHook;
    else delete hookWindow.__xmasTest;
  }

  let latestStatus: HandTrackerStatus = { state: 'idle', message: 'Off', handCount: 0 };
  // Set by the last camera error, cleared once it runs: then keys 0-7 stand in for the gestures.
  let cameraUnusable = false;
  // True from Start (or Try again) until the camera runs or fails: a failure then goes back to
  // the intro with the reason, instead of leaving an empty scene.
  let introWaiting = false;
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
    statusCamera.textContent = running ? 'Running' : latestStatus.state === 'idle' ? 'Off' : latestStatus.message;
    statusHands.textContent = String(hands);
    statusGesture.textContent = running ? (latestOutput?.raw ?? 'No hands seen') : 'Nothing yet';
    statusCamera.title = statusCamera.textContent;
    statusGesture.title = statusGesture.textContent;
    statusRecordRow.hidden = !recordNote;
    statusRecord.textContent = recordNote;
    holdTarget = running ? (latestOutput?.progress ?? 0) : 0;
  };

  // The hold meter follows the recognizer smoothly (eased every frame, not stepped at the
  // camera's rate), and flashes full for a moment when a step is confirmed.
  let holdTarget = 0;
  let holdShown = 0;
  let holdFlashUntil = 0;
  let lastStepState = stateMachine.getState();
  const updateHoldMeter = (dt: number, now: number) => {
    const flashing = now < holdFlashUntil;
    holdShown = flashing ? 1 : easeHold(holdShown, holdTarget, dt);
    holdFillEl.style.transform = `scaleX(${holdShown})`;
  };
  stateMachine.subscribe(() => {
    const state = stateMachine.getState();
    if (state > lastStepState) holdFlashUntil = performance.now() + 450;
    else holdFlashUntil = 0;
    lastStepState = state;
  });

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
        recordNote = `Recorded ${rec.frames.length} frames`;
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
      if (status.state === 'error') cameraUnusable = true;
      if (status.state === 'running') cameraUnusable = false;
      if (status.state === 'running' || status.state === 'error') {
        if (introWaiting && status.state === 'error') showCameraError(status.error ?? 'other');
        introWaiting = false;
      }
      const isRunning = status.state === 'running';
      const isLoading = status.state === 'loading';

      cameraWidget.classList.toggle('is-hidden', !isRunning);
      cameraBtn.disabled = isLoading;
      cameraBtn.classList.toggle('is-on', isRunning);
      cameraBtnText.textContent = isLoading ? 'Starting' : 'Camera';
      cameraBtn.title = isRunning ? 'Stop camera' : 'Start camera';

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
  const retryBtn = byId<HTMLButtonElement>('btn-retry');
  // Hidden only once the fade has finished; a camera error before then brings it back.
  intro.addEventListener('transitionend', (e) => {
    if (e.target === intro && e.propertyName === 'opacity' && intro.classList.contains('is-leaving')) intro.hidden = true;
  });
  const hideIntro = () => {
    intro.classList.add('is-leaving');
    document.body.classList.remove('is-intro');
  };
  const startCamera = () => {
    introWaiting = true;
    hideIntro();
    void handTracker.start();
  };
  function showCameraError(kind: HandTrackerError): void {
    showIntroMessage(CAMERA_ERROR_TEXT[kind], true);
    // Trying again cannot help when the page or the browser itself rules the camera out.
    retryBtn.hidden = kind === 'insecure' || kind === 'unsupported';
    (retryBtn.hidden ? byId('btn-keyboard') : retryBtn).focus();
  }
  startBtn.addEventListener(
    'click',
    () => {
      void audioController.start().then(() => panel.setSound(audioController.isPlaying()));
      startCamera();
    },
    { once: true }
  );
  retryBtn.addEventListener('click', startCamera);
  byId('btn-keyboard').addEventListener('click', hideIntro);

  let lastTime = performance.now();
  let fps = 60;
  let rafId = 0;
  // The hand is read about 30 times a second: the sprinkle follows it eased (40 ms time
  // constant), so the stream moves smoothly between readings instead of in steps.
  let sprinkleShown: number | null = null;
  const SPRINKLE_EASE_S = 0.04;

  const tick = (now: number) => {
    const dtMs = Math.max(0.001, now - lastTime);
    const dt = Math.min(dtMs / 1000, 0.1);
    lastTime = now;
    fps = fps * 0.92 + (1000 / dtMs) * 0.08;

    stateMachine.update(dt);
    updateHoldMeter(dt, now);
    const sprinkleTarget = stateMachine.getSprinkleX();
    if (sprinkleTarget === null || sprinkleShown === null) sprinkleShown = sprinkleTarget;
    else sprinkleShown += (sprinkleTarget - sprinkleShown) * (1 - Math.exp(-dt / SPRINKLE_EASE_S));
    renderer.render(dt, stateMachine.getProgress(), stateMachine.getTheme(), sprinkleShown);

    const sceneStats = renderer.getStats();
    audioController.update(stateMachine.getState(), stateMachine.getProgress(), dt, sceneStats.sprinkleCount, sceneStats.sparkCount);
    debugPanel.update(
      {
        raw: latestOutput?.raw ?? 'No hands seen',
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
        audio: audioController.debugLine(),
      },
      now
    );

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  // A hidden tab draws nothing (the hand tracker and the sound pause themselves too); on return
  // the clock restarts, so the scene does not jump by the time spent away.
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(rafId);
    if (document.hidden) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  });

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    audioController.destroy();
    handTracker.destroy();
    keyboard.destroy();
    renderer.destroy();
  });
}

try {
  bootstrap();
} catch (err) {
  // Never a blank page: say what failed on the intro.
  console.error(err);
  showIntroMessage(`This page could not start: ${err instanceof Error ? err.message : String(err)}`, false);
}
