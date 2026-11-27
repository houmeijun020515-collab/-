import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { GestureType, HandTrackingUpdate } from '../types/christmas';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [0, 13], [13, 14], [14, 15], [15, 16],// Ring
  [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [5, 9], [9, 13], [13, 17],            // Palm arch
];

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class HandGestureController {
  private handLandmarker: HandLandmarker | null = null;
  private video: HTMLVideoElement;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private stream: MediaStream | null = null;
  private rafId = 0;
  private running = false;
  private lastVideoTime = -1;

  // Temporal smoothing & hysteresis
  private smoothedX = 0.5;
  private smoothedY = 0.5;
  private prevSmoothedX = 0.5;
  private prevSmoothedY = 0.5;
  private hasPreviousPalm = false;

  private candidateGesture: GestureType = 'NONE';
  private candidateStreak = 0;
  private confirmedGesture: GestureType = 'NONE';

  private onUpdate: (update: HandTrackingUpdate) => void;
  private onError: (message: string) => void;

  constructor(
    video: HTMLVideoElement,
    onUpdate: (update: HandTrackingUpdate) => void,
    onError: (message: string) => void,
  ) {
    this.video = video;
    this.onUpdate = onUpdate;
    this.onError = onError;
  }

  public setOverlayCanvas(canvas: HTMLCanvasElement | null): void {
    this.overlayCanvas = canvas;
  }

  private async createLandmarkerWithDelegate(
    vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    delegate: 'GPU' | 'CPU',
  ): Promise<HandLandmarker> {
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
  }

  private formatStartError(err: unknown): string {
    if (err instanceof DOMException) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        return '摄像头权限被拒绝：请点击浏览器地址栏左侧的摄像头/权限图标允许访问摄像头后重试。';
      }
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        return '未检测到可用摄像头设备，请确认摄像头已连接。';
      }
      if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        return '摄像头正被其他程序占用，请关闭占用摄像头的软件后重试。';
      }
      if (err.name === 'SecurityError') {
        return '当前环境受浏览器安全策略限制，请在 HTTPS 页面或允许摄像头的标签页中打开后重试。';
      }
    }
    if (err instanceof Error && err.message) {
      if (/fetch|network|failed to load|model|wasm/i.test(err.message)) {
        return '手势模型加载失败，请检查网络连接（需可访问 MediaPipe 模型资源）后重试。';
      }
      return err.message;
    }
    return '无法初始化摄像头或 MediaPipe 手势模型，请检查权限或网络连接。';
  }

  public async start(): Promise<void> {
    if (this.running) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          window.location.protocol === 'file:'
            ? '本地直接双击打开 (file://) 时浏览器会限制摄像头权限；部署为 HTTPS 网站即可使用手势识别，其余 3D 交互、许愿与上传照片均可直接使用。'
            : '当前浏览器不支持摄像头访问。',
        );
      }

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.video.srcObject = this.stream;
      await this.video.play();

      if (!this.handLandmarker) {
        const wasmCandidates: string[] = [];
        if (window.location.protocol !== 'file:') {
          try {
            const probe = await fetch('./mediapipe-wasm/vision_wasm_internal.js', { method: 'HEAD' });
            const ctype = probe.headers.get('content-type') || '';
            if (probe.ok && !ctype.includes('text/html')) {
              wasmCandidates.push('./mediapipe-wasm');
            }
          } catch {
            // Standalone single-file hosting without local ./mediapipe-wasm uses CDN fallback
          }
        }
        wasmCandidates.push(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm',
          'https://unpkg.com/@mediapipe/tasks-vision@1.2.3/wasm',
        );

        let vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null;
        let lastErr: unknown = null;
        for (const base of wasmCandidates) {
          try {
            vision = await FilesetResolver.forVisionTasks(base);
            break;
          } catch (e) {
            lastErr = e;
          }
        }
        if (!vision) {
          throw lastErr ?? new Error('MediaPipe WASM 加载失败');
        }

        try {
          this.handLandmarker = await this.createLandmarkerWithDelegate(vision, 'GPU');
        } catch {
          this.handLandmarker = await this.createLandmarkerWithDelegate(vision, 'CPU');
        }
      }

      this.running = true;
      this.hasPreviousPalm = false;
      this.loop();
    } catch (err) {
      this.onError(this.formatStartError(err));
      this.stop();
    }
  }

  private loop = (): void => {
    if (!this.running) return;

    if (
      this.handLandmarker &&
      this.video.readyState >= 2 &&
      this.video.videoWidth > 0 &&
      this.video.videoHeight > 0 &&
      this.video.currentTime !== this.lastVideoTime
    ) {
      this.lastVideoTime = this.video.currentTime;
      const nowMs = performance.now();
      try {
        const result = this.handLandmarker.detectForVideo(this.video, nowMs);

        if (result.landmarks && result.landmarks.length > 0) {
          const landmarks = result.landmarks[0];
          this.processLandmarks(landmarks);
        } else {
          this.hasPreviousPalm = false;
          this.candidateGesture = 'NONE';
          this.candidateStreak = 0;
          this.confirmedGesture = 'NONE';
          this.clearOverlay();
          this.onUpdate({
            detected: false,
            gesture: 'NONE',
            pointerX: this.smoothedX,
            pointerY: this.smoothedY,
            deltaX: 0,
            deltaY: 0,
            pinchStrength: 0,
          });
        }
      } catch {
        // Ignore transient video frame decode errors
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private processLandmarks(lm: NormalizedLandmark[]): void {
    const wrist = lm[0];
    const middleMcp = lm[9];
    const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));

    // Mirrored X for natural selfie interaction
    const rawPalmX = 1 - (wrist.x + middleMcp.x) * 0.5;
    const rawPalmY = (wrist.y + middleMcp.y) * 0.5;

    if (!this.hasPreviousPalm) {
      this.smoothedX = rawPalmX;
      this.smoothedY = rawPalmY;
      this.prevSmoothedX = rawPalmX;
      this.prevSmoothedY = rawPalmY;
      this.hasPreviousPalm = true;
    } else {
      this.prevSmoothedX = this.smoothedX;
      this.prevSmoothedY = this.smoothedY;
      this.smoothedX += (rawPalmX - this.smoothedX) * 0.32;
      this.smoothedY += (rawPalmY - this.smoothedY) * 0.32;
    }

    const deltaX = this.smoothedX - this.prevSmoothedX;
    const deltaY = this.smoothedY - this.prevSmoothedY;

    // Finger extension ratios relative to wrist
    const isExtended = (tipIdx: number, pipIdx: number) =>
      dist2D(lm[tipIdx], wrist) > dist2D(lm[pipIdx], wrist) * 1.15;

    const indexExtended = isExtended(8, 6);
    const middleExtended = isExtended(12, 10);
    const ringExtended = isExtended(16, 14);
    const pinkyExtended = isExtended(20, 18);
    const thumbExtended = dist2D(lm[4], lm[17]) > palmSize * 1.05;

    const extendedCount =
      (indexExtended ? 1 : 0) +
      (middleExtended ? 1 : 0) +
      (ringExtended ? 1 : 0) +
      (pinkyExtended ? 1 : 0) +
      (thumbExtended ? 1 : 0);

    // Pinch / Grab metric: thumb tip (4) to index tip (8) normalized by palmSize
    const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
    const pinchStrength = Math.max(0, Math.min(1, 1 - (pinchDist - 0.22) / 0.45));

    // Gesture classification
    let rawGesture: GestureType = 'NONE';
    if (pinchDist < 0.36 && (middleExtended || ringExtended || !pinkyExtended)) {
      // Thumb + index pinched together (grabbing a photo)
      rawGesture = 'PINCH';
    } else if (
      !indexExtended &&
      !middleExtended &&
      !ringExtended &&
      !pinkyExtended
    ) {
      // Closed fist -> Converge tree
      rawGesture = 'FIST';
    } else if (extendedCount >= 4) {
      // Open five fingers -> Scatter & rotate
      rawGesture = 'OPEN_PALM';
    }

    // 4-frame hysteresis debounce
    if (rawGesture === this.candidateGesture) {
      this.candidateStreak += 1;
    } else {
      this.candidateGesture = rawGesture;
      this.candidateStreak = 1;
    }

    if (this.candidateStreak >= 4 && rawGesture !== 'NONE') {
      this.confirmedGesture = rawGesture;
    } else if (this.candidateStreak >= 6 && rawGesture === 'NONE') {
      this.confirmedGesture = 'NONE';
    }

    // Use index tip / midpoint for pointer cursor during pinch
    const pointerX = 1 - (lm[4].x + lm[8].x) * 0.5;
    const pointerY = (lm[4].y + lm[8].y) * 0.5;

    this.drawOverlay(lm, this.confirmedGesture);

    this.onUpdate({
      detected: true,
      gesture: this.confirmedGesture,
      pointerX,
      pointerY,
      deltaX,
      deltaY,
      pinchStrength,
    });
  }

  private clearOverlay(): void {
    if (!this.overlayCanvas) return;
    const ctx = this.overlayCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
  }

  private drawOverlay(lm: NormalizedLandmark[], gesture: GestureType): void {
    if (!this.overlayCanvas) return;
    const ctx = this.overlayCanvas.getContext('2d');
    if (!ctx) return;

    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Draw mirrored skeleton lines
    const strokeColor =
      gesture === 'PINCH'
        ? '#F6D365'
        : gesture === 'FIST'
          ? '#E63956'
          : gesture === 'OPEN_PALM'
            ? '#4CD495'
            : '#D4AF37';

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = lm[a];
      const pb = lm[b];
      ctx.beginPath();
      ctx.moveTo((1 - pa.x) * w, pa.y * h);
      ctx.lineTo((1 - pb.x) * w, pb.y * h);
      ctx.stroke();
    }

    // Landmarks
    for (let i = 0; i < lm.length; i++) {
      const p = lm[i];
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? '#FFF6DF' : strokeColor;
      ctx.beginPath();
      ctx.arc((1 - p.x) * w, p.y * h, isTip ? 3.5 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.clearOverlay();
  }

  public dispose(): void {
    this.stop();
    this.handLandmarker?.close();
    this.handLandmarker = null;
  }
}
