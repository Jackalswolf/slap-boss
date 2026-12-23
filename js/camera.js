const MEDIAPIPE_BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const MEDIAPIPE_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export class CameraSlapTracker {
  constructor({ videoEl, overlayCanvas, onSlap, onEngineChange, onSpeedSample, onError }) {
    this.videoEl = videoEl;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d');
    this.onSlap = onSlap || (() => {});
    this.onEngineChange = onEngineChange || (() => {});
    this.onSpeedSample = onSpeedSample || (() => {});
    this.onError = onError || (() => {});

    this.stream = null;
    this.running = false;
    this.rafId = 0;
    this.engine = 'mediapipe'; // 'mediapipe' | 'motion'
    this.handLandmarker = null;
    this.mediapipeLoading = false;
    this.mediapipeFailed = false;
    this.lastVideoTime = -1;

    // 挥动追踪历史与冷却（防回手误触）
    this.palmHistory = [];
    this.trail = [];
    this.lastTriggerAt = 0;
    this.lastTriggerDir = 0; // 1 = 向右挥(打左脸), -1 = 向左挥(打右脸)

    // 帧差重心光流缓存
    this.motionW = 48;
    this.motionH = 36;
    this.motionCanvas = document.createElement('canvas');
    this.motionCanvas.width = this.motionW;
    this.motionCanvas.height = this.motionH;
    this.motionCtx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
    this.prevGray = null;
    this.centroidHistory = [];
    this.motionPoints = [];
  }

  async start(preferredEngine = 'mediapipe') {
    this.stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = window.isSecureContext
        ? '当前浏览器不支持摄像头接口，已可一键切换触屏模式畅玩。'
        : '手机浏览器要求 HTTPS 安全连接才能开启摄像头（部署到 GitHub Pages 后即可体验体感）。当前请使用触屏模式。';
      this.onError(msg);
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      });
    } catch (err) {
      let msg = '无法打开摄像头，请检查系统权限或切换触屏模式。';
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        msg = '摄像头权限被拒绝，请在浏览器地址栏允许访问，或直接切换触屏模式。';
      } else if (err && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')) {
        msg = '未检测到可用摄像头，请直接切换触屏模式畅玩。';
      } else if (err && err.name === 'NotReadableError') {
        msg = '摄像头正被其他应用占用，关闭后重试或切换触屏模式。';
      }
      this.onError(msg);
      return false;
    }

    this.videoEl.srcObject = this.stream;
    this.videoEl.setAttribute('playsinline', 'true');
    this.videoEl.muted = true;
    await this.videoEl.play().catch(() => {});

    this.running = true;
    this.prevGray = null;
    this.palmHistory = [];
    this.centroidHistory = [];
    this.trail = [];

    if (preferredEngine === 'motion') {
      this.engine = 'motion';
      this.onEngineChange('motion', '帧差极速');
    } else {
      // 先启动本地帧差确保画面秒开，同时异步加载 MediaPipe Hands
      this.engine = 'motion';
      this.onEngineChange('loading', '加载手势…');
      this._loadMediaPipeWithTimeout();
    }

    this._loop();
    return true;
  }

  async _loadMediaPipeWithTimeout() {
    if (this.handLandmarker) {
      if (this.running) {
        this.engine = 'mediapipe';
        this.onEngineChange('mediapipe', '手掌追踪');
      }
      return;
    }
    if (this.mediapipeLoading || this.mediapipeFailed) {
      if (this.running) {
        this.engine = 'motion';
        this.onEngineChange('motion', '帧差兜底');
      }
      return;
    }

    this.mediapipeLoading = true;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      if (this.running && this.engine !== 'mediapipe') {
        this.engine = 'motion';
        this.onEngineChange('motion', '帧差兜底', '手势模型加载较慢，已自动启用极速帧差引擎');
      }
    }, 6500);

    try {
      const vision = await import(/* @vite-ignore */ MEDIAPIPE_BUNDLE);
      const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
      let landmarker;
      try {
        landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      } catch {
        landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      }
      clearTimeout(timeoutId);
      this.handLandmarker = landmarker;
      if (this.running && !timedOut) {
        this.engine = 'mediapipe';
        this.onEngineChange('mediapipe', '手掌追踪');
      } else if (this.running && timedOut) {
        // 如果超时后加载完成了，也悄悄升级为精准手掌追踪
        this.engine = 'mediapipe';
        this.onEngineChange('mediapipe', '手掌追踪', '已升级为精准手掌追踪');
      }
    } catch {
      clearTimeout(timeoutId);
      this.mediapipeFailed = true;
      if (this.running) {
        this.engine = 'motion';
        this.onEngineChange('motion', '帧差兜底', '当前网络无法加载手势模型，已切换为离线帧差引擎');
      }
    } finally {
      this.mediapipeLoading = false;
    }
  }

  switchEngine() {
    if (!this.running) return;
    if (this.engine === 'mediapipe') {
      this.engine = 'motion';
      this.prevGray = null;
      this.centroidHistory = [];
      this.onEngineChange('motion', '帧差极速', '已切换为本地帧差极速引擎');
    } else if (this.handLandmarker) {
      this.engine = 'mediapipe';
      this.palmHistory = [];
      this.onEngineChange('mediapipe', '手掌追踪', '已切换回精准手掌追踪');
    } else {
      this.mediapipeFailed = false;
      this.onEngineChange('loading', '加载手势…');
      this._loadMediaPipeWithTimeout();
    }
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.overlayCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    this.onSpeedSample(0);
  }

  _loop() {
    if (!this.running) return;
    const now = performance.now();

    if (this.videoEl.readyState >= 2) {
      if (this.videoEl.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.videoEl.currentTime;
        if (this.engine === 'mediapipe' && this.handLandmarker) {
          this._processMediaPipe(now);
        } else {
          this._processMotion(now);
        }
      }
    }

    this._fadeTrail();
    this.rafId = requestAnimationFrame(() => this._loop());
  }

  _processMediaPipe(now) {
    let result;
    try {
      result = this.handLandmarker.detectForVideo(this.videoEl, now);
    } catch {
      this.engine = 'motion';
      this.onEngineChange('motion', '帧差兜底');
      return;
    }

    const ctx = this.overlayCtx;
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!result || !result.landmarks || result.landmarks.length === 0) {
      this.onSpeedSample(0);
      this._drawTrail(ctx, w, h);
      return;
    }

    // 选运动最快或第一只检测到的手
    const lm = result.landmarks[0];
    const wrist = lm[0];
    const indexMcp = lm[5];
    const midMcp = lm[9];
    const pinkyMcp = lm[17];

    // 镜像坐标，与 PiP 画面所见即所得一致
    const palmX = 1 - (wrist.x + indexMcp.x + pinkyMcp.x) / 3;
    const palmY = (wrist.y + indexMcp.y + pinkyMcp.y) / 3;

    // 张掌判定
    const scale = Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y) || 0.08;
    const tips = [8, 12, 16, 20];
    const avgTipDist = tips.reduce((acc, idx) => {
      return acc + Math.hypot(lm[idx].x - wrist.x, lm[idx].y - wrist.y);
    }, 0) / tips.length;
    const isOpenPalm = avgTipDist / scale > 1.48;

    this.palmHistory.push({ x: palmX, y: palmY, t: now, isOpenPalm });
    if (this.palmHistory.length > 7) this.palmHistory.shift();

    this.trail.push({ x: palmX, y: palmY, life: 1.0, color: isOpenPalm ? '#f5b700' : '#ff758f' });
    if (this.trail.length > 14) this.trail.shift();

    this._drawTrail(ctx, w, h);

    // 绘制极简漫画手部骨架
    ctx.strokeStyle = isOpenPalm ? '#f5b700' : '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    HAND_CONNECTIONS.forEach(([a, b]) => {
      ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
      ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
    });
    ctx.stroke();

    ctx.fillStyle = isOpenPalm ? '#e63946' : '#2a9d8f';
    [0, 4, 8, 12, 16, 20].forEach((idx) => {
      ctx.beginPath();
      ctx.arc((1 - lm[idx].x) * w, lm[idx].y * h, idx === 0 ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    });

    if (isOpenPalm) {
      ctx.fillStyle = '#f5b700';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('张掌加成!', 8, 16);
    }

    if (this.palmHistory.length >= 3) {
      const oldest = this.palmHistory[0];
      const dt = Math.max(16, now - oldest.t) / 1000;
      const vx = (palmX - oldest.x) / dt; // 每秒屏幕宽度比例
      const vy = (palmY - oldest.y) / dt;
      const speedNorm = Math.min(1, Math.abs(vx) / 3.2);
      this.onSpeedSample(speedNorm);

      // 当横向挥速明显大于纵向挥速时判定扇耳光
      if (Math.abs(vx) > 1.38 && Math.abs(vx) > Math.abs(vy) * 1.15) {
        const dir = vx > 0 ? 1 : -1;
        this._tryEmitSlap(dir, speedNorm, isOpenPalm, 'mediapipe', now);
      }
    }
  }

  _processMotion(now) {
    const mw = this.motionW;
    const mh = this.motionH;
    const mctx = this.motionCtx;

    // 镜像绘制到低分辨率画布
    mctx.save();
    mctx.translate(mw, 0);
    mctx.scale(-1, 1);
    mctx.drawImage(this.videoEl, 0, 0, mw, mh);
    mctx.restore();

    const data = mctx.getImageData(0, 0, mw, mh).data;
    const total = mw * mh;
    const gray = new Uint8Array(total);
    for (let i = 0; i < total; i += 1) {
      const j = i * 4;
      gray[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
    }

    const ctx = this.overlayCtx;
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!this.prevGray) {
      this.prevGray = gray;
      return;
    }

    let sumX = 0;
    let sumY = 0;
    let activeCount = 0;
    const diffThreshold = 24;

    ctx.fillStyle = 'rgba(245, 183, 0, 0.55)';
    for (let y = 0; y < mh; y += 1) {
      for (let x = 0; x < mw; x += 1) {
        const idx = y * mw + x;
        const diff = Math.abs(gray[idx] - this.prevGray[idx]);
        if (diff > diffThreshold) {
          sumX += x;
          sumY += y;
          activeCount += 1;
          if ((x + y) % 2 === 0) {
            ctx.fillRect((x / mw) * w, (y / mh) * h, w / mw + 1, h / mh + 1);
          }
        }
      }
    }
    this.prevGray = gray;

    const energy = activeCount / total;
    if (energy < 0.025) {
      this.onSpeedSample(0);
      this._drawTrail(ctx, w, h);
      return;
    }

    const cx = sumX / activeCount / mw;
    const cy = sumY / activeCount / mh;
    this.centroidHistory.push({ x: cx, y: cy, energy, t: now });
    if (this.centroidHistory.length > 6) this.centroidHistory.shift();

    this.trail.push({ x: cx, y: cy, life: 1.0, color: '#e63946' });
    if (this.trail.length > 12) this.trail.shift();
    this._drawTrail(ctx, w, h);

    if (this.centroidHistory.length >= 2) {
      const prev = this.centroidHistory[Math.max(0, this.centroidHistory.length - 3)];
      const dt = Math.max(16, now - prev.t) / 1000;
      const vx = (cx - prev.x) / dt;
      const speedNorm = Math.min(1, Math.max(energy * 3.8, Math.abs(vx) / 2.8));
      this.onSpeedSample(speedNorm);

      if (energy > 0.048 && Math.abs(cx - prev.x) > 0.1 && Math.abs(vx) > 0.95) {
        const dir = vx > 0 ? 1 : -1;
        this._tryEmitSlap(dir, speedNorm, energy > 0.15, 'motion', now);
      }
    }
  }

  _tryEmitSlap(dir, speedNorm, isOpenPalm, engine, now) {
    const elapsed = now - this.lastTriggerAt;
    const minCooldown = engine === 'mediapipe' ? 200 : 230;
    if (elapsed < minCooldown) return;

    // 反向回手抑制：190ms~380ms 内若是反向收手，需要更猛的速度才算第二次抽击
    if (dir !== this.lastTriggerDir && elapsed < 390 && speedNorm < 0.68) {
      return;
    }

    this.lastTriggerAt = now;
    this.lastTriggerDir = dir;
    this.palmHistory = [];
    this.centroidHistory = [];

    // 镜像直觉映射：向右挥(dir=+1) 打屏幕左侧脸颊('left')；向左挥(dir=-1) 打右侧脸颊('right')
    const side = dir > 0 ? 'left' : 'right';
    this.onSlap({
      side,
      speed: Math.max(0.28, Math.min(1, speedNorm)),
      isOpenPalm,
      engine,
      timestamp: now,
    });
  }

  _fadeTrail() {
    for (let i = this.trail.length - 1; i >= 0; i -= 1) {
      this.trail[i].life -= 0.1;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
  }

  _drawTrail(ctx, w, h) {
    if (this.trail.length < 2) return;
    for (let i = 1; i < this.trail.length; i += 1) {
      const p0 = this.trail[i - 1];
      const p1 = this.trail[i];
      ctx.strokeStyle = p1.color;
      ctx.globalAlpha = Math.max(0, p1.life * 0.85);
      ctx.lineWidth = 3 + p1.life * 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x * w, p0.y * h);
      ctx.lineTo(p1.x * w, p1.y * h);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
