import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

export type HandTrackerState = 'idle' | 'loading' | 'running' | 'error';

/** Why the camera could not be used (only with state 'error'). */
export type HandTrackerError = 'insecure' | 'unsupported' | 'denied' | 'no-camera' | 'busy' | 'model' | 'other';

export interface HandTrackerStatus {
  state: HandTrackerState;
  message: string;
  handCount: number;
  error?: HandTrackerError;
}

export interface HandTrackerOptions {
  videoEl: HTMLVideoElement;
  overlayCanvas: HTMLCanvasElement;
  onLandmarks: (hands: NormalizedLandmark[][]) => void;
  onStatusChange: (status: HandTrackerStatus) => void;
}

const BASE = import.meta.env.BASE_URL;
/** The wasm runtime is copied into public/wasm by scripts/copy-wasm.mjs. */
const WASM_PATH = `${BASE}wasm`;
/** The model, if scripts/fetch-model.mjs put it in public/models; otherwise the original URL. */
const LOCAL_MODEL = `${BASE}models/hand_landmarker.task`;
const REMOTE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
/** Detections a second at most: the camera rarely gives more, and each one blocks the main thread. */
const DETECT_PER_SECOND = 30;

/** The local model when it is really there (a dev server answers a missing file with index.html). */
async function modelPath(): Promise<string> {
  try {
    const res = await fetch(LOCAL_MODEL, { method: 'HEAD' });
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && !type.includes('text/html')) return LOCAL_MODEL;
  } catch {
    // No local model: use the remote one.
  }
  return REMOTE_MODEL;
}

class ModelLoadError extends Error {}

// 21 bone connections for 21 MediaPipe hand landmarks
const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

export class HandTracker {
  private readonly videoEl: HTMLVideoElement;
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly onLandmarks: (hands: NormalizedLandmark[][]) => void;
  private readonly onStatusChange: (status: HandTrackerStatus) => void;

  private handLandmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private rafId = 0;
  private running = false;
  private lastVideoTime = -1;
  private lastHandCount = -1;
  private lastDetect = -Infinity;
  private readonly onVisibility = () => {
    if (!this.running) return;
    if (document.hidden) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    } else if (!this.rafId) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  constructor(options: HandTrackerOptions) {
    this.videoEl = options.videoEl;
    this.overlayCanvas = options.overlayCanvas;
    const ctx = this.overlayCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context for HandTracker overlay');
    }
    this.ctx = ctx;
    this.onLandmarks = options.onLandmarks;
    this.onStatusChange = options.onStatusChange;
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public async start(): Promise<void> {
    if (this.running) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      // Browsers hide the camera API on plain http pages (other than localhost).
      if (!window.isSecureContext) this.emitStatus('error', 'The camera needs HTTPS', 0, 'insecure');
      else this.emitStatus('error', 'This browser has no webcam support (getUserMedia).', 0, 'unsupported');
      return;
    }

    this.emitStatus('loading', 'Loading the model and starting the camera...', 0);

    try {
      await this.ensureLandmarker();

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();

      const vw = this.videoEl.videoWidth || 640;
      const vh = this.videoEl.videoHeight || 480;
      this.overlayCanvas.width = vw;
      this.overlayCanvas.height = vh;

      this.running = true;
      this.lastVideoTime = -1;
      this.lastHandCount = 0;
      this.emitStatus('running', 'Running', 0);

      this.loop();
    } catch (err) {
      this.cleanupStream();
      this.running = false;
      const [message, kind] = this.formatError(err);
      this.emitStatus('error', message, 0, kind);
    }
  }

  public stop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.cleanupStream();
    this.running = false;
    this.lastVideoTime = -1;
    this.lastHandCount = -1;
    this.ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    this.onLandmarks([]);
    this.emitStatus('idle', 'Off', 0);
  }

  public destroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.stop();
    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }
  }

  private async ensureLandmarker(): Promise<void> {
    if (this.handLandmarker) return;

    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
      const model = await modelPath();
      try {
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: model, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      } catch {
        // Fallback to CPU delegate if GPU delegate is unavailable
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: model, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      }
    } catch (err) {
      throw new ModelLoadError(err instanceof Error ? err.message : String(err));
    }
  }

  private loop = (): void => {
    if (!this.running || !this.handLandmarker) return;

    const now = performance.now();
    if (
      this.videoEl.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      this.videoEl.currentTime !== this.lastVideoTime &&
      // Small slack so a 30 fps camera is not skipped every other frame by timer jitter.
      now - this.lastDetect >= 1000 / DETECT_PER_SECOND - 4
    ) {
      this.lastVideoTime = this.videoEl.currentTime;
      this.lastDetect = now;
      const result = this.handLandmarker.detectForVideo(this.videoEl, now);
      const hands = result.landmarks ?? [];

      this.drawOverlay(hands);
      this.onLandmarks(hands);

      if (hands.length !== this.lastHandCount) {
        this.lastHandCount = hands.length;
        this.emitStatus('running', 'Running', hands.length);
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private drawOverlay(hands: NormalizedLandmark[][]): void {
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);
    if (hands.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let handIdx = 0; handIdx < hands.length; handIdx++) {
      const lm = hands[handIdx];
      const boneColor = handIdx === 0 ? 'rgba(52, 211, 153, 0.85)' : 'rgba(56, 189, 248, 0.85)';
      const glowColor = handIdx === 0 ? '#10b981' : '#38bdf8';

      // Draw 21 bone connections with subtle neon glow
      ctx.strokeStyle = boneColor;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 8;

      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = lm[a];
        const pb = lm[b];
        if (!pa || !pb) continue;
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
      }
      ctx.stroke();

      // Draw 21 landmark joints
      for (let i = 0; i < lm.length; i++) {
        const pt = lm[i];
        const isTip = FINGERTIP_INDICES.has(i);
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, isTip ? 4.2 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = isTip ? '#fef08a' : '#ecfdf5';
        ctx.shadowBlur = isTip ? 10 : 4;
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private cleanupStream(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.videoEl.srcObject = null;
  }

  private emitStatus(state: HandTrackerState, message: string, handCount: number, error?: HandTrackerError): void {
    this.onStatusChange({ state, message, handCount, error });
  }

  private formatError(err: unknown): [string, HandTrackerError] {
    if (err instanceof ModelLoadError) return ['Could not load the hand model', 'model'];
    if (err instanceof DOMException) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'SecurityError') {
        return ['Camera permission denied', 'denied'];
      }
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError' || err.name === 'OverconstrainedError') {
        return ['No camera found', 'no-camera'];
      }
      if (err.name === 'NotReadableError') {
        return ['The camera is in use by another app', 'busy'];
      }
    }
    if (err instanceof Error) return [`Error: ${err.message}`, 'other'];
    return ['Could not start the camera or the AI model', 'other'];
  }
}
