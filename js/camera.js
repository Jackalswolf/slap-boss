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
  constructor({ videoEl, overlayCanvas, onSlap, onHandMove, onEngineChange, onSpeedSample, onError }) {
    this.videoEl = videoEl;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d');
    this.onSlap = onSlap || (() => {});
    this.onHandMove = onHandMove || (() => {});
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
    this.syncedAspectW = 0;
    this.syncedAspectH = 0;

    // 挥动追踪历史与冷却（防蓄力/回手误触）
    this.palmHistory = [];
    this.trail = [];
    this.lastTriggerAt = 0;
    this.lastTriggerSide = null;

    // 帧差重心光流缓存
    this.motionW = 48;
    this.motionH = 36;
    this.motionCanvas = document.createElement('canvas');
    this.motionCanvas.width = this.motionW;
    this.motionCanvas.height = this.motionH;
    this.motionCtx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
    this.prevGray = null;
    this.centroidHistory = [];
  }

  async start(preferredEngine = 'mediapipe') {
    this.stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = window.isSecureContext
        ? '当前浏览器不支持摄像头接口，已可一键切换触屏模式畅玩。'
        : '手机浏览器要求 HTTPS 安全连接才能开启摄像头。当前请使用触屏模式。';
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
    this.syncedAspectW = 0;
    this.syncedAspectH = 0;
    this._syncNativeAspect();

    if (preferredEngine === 'motion') {
      this.engine = 'motion';
      this.onEngineChange('motion', '帧差极速');
    } else {
      this.engine = 'motion';
      this.onEngineChange('loading', '加载手势…');
      this._loadMediaPipeWithTimeout();
    }

    this._loop();
    return true;
  }

  /**
   * 同步手机前置摄像头真实宽高比（如竖屏 3:4 或横屏 4:3），防止 PiP 画面拉长或压扁变形
   */
  _syncNativeAspect() {
    const vw = this.videoEl.videoWidth;
    const vh = this.videoEl.videoHeight;
    if (!vw || !vh) return;
    if (vw === this.syncedAspectW && vh === this.syncedAspectH) return;
    this.syncedAspectW = vw;
    this.syncedAspectH = vh;

    const parent = this.videoEl.parentElement;
    if (parent) {
      parent.style.aspectRatio = `${vw} / ${vh}`;
    }
    const baseW = 240;
    this.overlayCanvas.width = baseW;
    this.overlayCanvas.height = Math.max(120, Math.round(baseW * (vh / vw)));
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
    this.onHandMove({ active: false });
  }

  _loop() {
    if (!this.running) return;
    const now = performance.now();

    if (this.videoEl.readyState >= 2) {
      this._syncNativeAspect();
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
      this.onHandMove({ active: false });
      this._drawTrail(ctx, w, h);
      return;
    }

    const lm = result.landmarks[0];
    const wrist = lm[0];
    const indexMcp = lm[5];
    const midMcp = lm[9];
    const pinkyMcp = lm[17];

    // 镜像坐标，与 PiP 自拍镜面 1:1 对齐（右手在右侧 palmX > 0.5）
    const palmX = 1 - (wrist.x + indexMcp.x + pinkyMcp.x) / 3;
    const palmY = (wrist.y + indexMcp.y + pinkyMcp.y) / 3;

    const scale = Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y) || 0.08;
    const tips = [8, 12, 16, 20];
    const avgTipDist =
      tips.reduce((acc, idx) => acc + Math.hypot(lm[idx].x - wrist.x, lm[idx].y - wrist.y), 0) /
      tips.length;
    const isOpenPalm = avgTipDist / scale > 1.48;

    this.palmHistory.push({ x: palmX, y: palmY, t: now, isOpenPalm });
    if (this.palmHistory.length > 7) this.palmHistory.shift();

    this.trail.push({ x: palmX, y: palmY, life: 1.0, color: isOpenPalm ? '#f5b700' : '#ff758f' });
    if (this.trail.length > 14) this.trail.shift();

    this._drawTrail(ctx, w, h);

    // 绘制极简手部骨骼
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

    let vx = 0;
    let vy = 0;
    let speedNorm = 0;
    if (this.palmHistory.length >= 2) {
      const oldest = this.palmHistory[0];
      const dt = Math.max(16, now - oldest.t) / 1000;
      vx = (palmX - oldest.x) / dt;
      vy = (palmY - oldest.y) / dt;
      speedNorm = Math.min(1, Math.abs(vx) / 3.0);
    }

    this.onSpeedSample(speedNorm);
    // 实时把镜像掌心坐标同步到主画面显示虚拟手掌！
    this.onHandMove({
      active: true,
      x: palmX,
      y: palmY,
      vx,
      isOpenPalm,
      engine: 'mediapipe',
    });

    if (this.palmHistory.length >= 3) {
      const oldest = this.palmHistory[0];
      if (Math.abs(vx) > 1.28 && Math.abs(vx) > Math.abs(vy) * 1.1) {
        this._tryEmitSyncedSlap({
          startX: oldest.x,
          currX: palmX,
          speedNorm,
          isOpenPalm,
          engine: 'mediapipe',
          now,
        });
      }
    }
  }

  _processMotion(now) {
    const mw = this.motionW;
    const mh = this.motionH;
    const mctx = this.motionCtx;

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
      this.onHandMove({ active: false });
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

    this.onHandMove({
      active: true,
      x: cx,
      y: cy,
      vx: 0,
      isOpenPalm: energy > 0.15,
      engine: 'motion',
    });

    if (this.centroidHistory.length >= 2) {
      const prev = this.centroidHistory[Math.max(0, this.centroidHistory.length - 3)];
      const dt = Math.max(16, now - prev.t) / 1000;
      const vx = (cx - prev.x) / dt;
      const speedNorm = Math.min(1, Math.max(energy * 3.8, Math.abs(vx) / 2.6));
      this.onSpeedSample(speedNorm);

      if (energy > 0.048 && Math.abs(cx - prev.x) > 0.095 && Math.abs(vx) > 0.9) {
        this._tryEmitSyncedSlap({
          startX: prev.x,
          currX: cx,
          speedNorm,
          isOpenPalm: energy > 0.15,
          engine: 'motion',
          now,
        });
      }
    }
  }

  /**
   * 实时同步判定：
   * 1. 抬手蓄力（从中心向外甩出）不误触发反侧耳光；
   * 2. 右手在画面右侧往中间扇 -> 击中右侧脸颊('right')；左手在左侧往中间扇 -> 击中左侧脸颊('left')；
   * 3. 单手挥过中线打到对侧极深处时（currX < 0.36 或 > 0.64 且反向穿过中线）也同步跟随击中对应脸颊。
   */
  _tryEmitSyncedSlap({ startX, currX, speedNorm, isOpenPalm, engine, now }) {
    const elapsed = now - this.lastTriggerAt;
    const minCooldown = engine === 'mediapipe' ? 190 : 220;
    if (elapsed < minCooldown) return;

    const startDist = Math.abs(startX - 0.5);
    const currDist = Math.abs(currX - 0.5);
    const isMovingInward = currDist < startDist + 0.03;
    const isStrongCrossCenter = currDist < 0.32 && speedNorm >= 0.55;

    // 过滤纯粹往画面边缘收手/抬手蓄力的动作（避免“右手抬手蓄力却误抽左脸”）
    if (!isMovingInward && !isStrongCrossCenter && speedNorm < 0.85) {
      return;
    }

    // 决定击打侧：完全与手所在镜像半区同步
    let side;
    if (currX >= 0.5 && startX >= 0.44) {
      side = 'right';
    } else if (currX < 0.5 && startX <= 0.56) {
      side = 'left';
    } else {
      side = currX >= 0.5 ? 'right' : 'left';
    }

    // 回手短冷却抑制
    if (side !== this.lastTriggerSide && elapsed < 340 && speedNorm < 0.62) {
      return;
    }

    this.lastTriggerAt = now;
    this.lastTriggerSide = side;
    this.palmHistory = [];
    this.centroidHistory = [];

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
