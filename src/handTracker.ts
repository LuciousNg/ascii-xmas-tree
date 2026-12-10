import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

export type HandTrackerState = 'idle' | 'loading' | 'running' | 'error';

export interface HandTrackerStatus {
  state: HandTrackerState;
  message: string;
  handCount: number;
}

export interface HandTrackerOptions {
  videoEl: HTMLVideoElement;
  overlayCanvas: HTMLCanvasElement;
  onLandmarks: (hands: NormalizedLandmark[][]) => void;
  onStatusChange: (status: HandTrackerStatus) => void;
}

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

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
  }

  public isRunning(): boolean {
    return this.running;
  }

  public async start(): Promise<void> {
    if (this.running) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.emitStatus('error', 'Trình duyệt không hỗ trợ Webcam (getUserMedia).', 0);
      return;
    }

    this.emitStatus('loading', 'Đang tải model & mở camera...', 0);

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
      this.emitStatus('running', 'Đang chạy', 0);

      this.loop();
    } catch (err) {
      this.cleanupStream();
      this.running = false;
      this.emitStatus('error', this.formatError(err), 0);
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
    this.emitStatus('idle', 'Đã tắt', 0);
  }

  public destroy(): void {
    this.stop();
    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }
  }

  private async ensureLandmarker(): Promise<void> {
    if (this.handLandmarker) return;

    const vision = await FilesetResolver.forVisionTasks('/wasm');
    try {
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
      });
    } catch {
      // Fallback to CPU delegate if GPU delegate is unavailable
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
      });
    }
  }

  private loop = (): void => {
    if (!this.running || !this.handLandmarker) return;

    if (
      this.videoEl.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      this.videoEl.currentTime !== this.lastVideoTime
    ) {
      this.lastVideoTime = this.videoEl.currentTime;
      const result = this.handLandmarker.detectForVideo(this.videoEl, performance.now());
      const hands = result.landmarks ?? [];

      this.drawOverlay(hands);
      this.onLandmarks(hands);

      if (hands.length !== this.lastHandCount) {
        this.lastHandCount = hands.length;
        this.emitStatus('running', 'Đang chạy', hands.length);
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

  private emitStatus(state: HandTrackerState, message: string, handCount: number): void {
    this.onStatusChange({ state, message, handCount });
  }

  private formatError(err: unknown): string {
    if (err instanceof DOMException) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        return 'Bị từ chối quyền Camera';
      }
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        return 'Không tìm thấy thiết bị Camera';
      }
      if (err.name === 'NotReadableError') {
        return 'Camera đang được ứng dụng khác sử dụng';
      }
    }
    if (err instanceof Error) {
      return `Lỗi: ${err.message}`;
    }
    return 'Không thể khởi động Camera hoặc model AI';
  }
}
