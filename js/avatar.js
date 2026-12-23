const MEDIAPIPE_BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const MEDIAPIPE_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const PORTRAIT_W = 420;
const PORTRAIT_H = 480;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getBoxFromLandmarks(lm) {
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (let i = 0; i < lm.length; i += 1) {
    const p = lm[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

/**
 * 在前端将图片转换为柔和卡通/动漫插画风：
 * 1. 快速近似双边平滑（保留边缘的同时去掉皮肤噪点形成色块平涂感）
 * 2. 暖色调提亮与饱和度增强
 * 3. 柔和色阶量化（cel-shading 赛璐珞分层）
 * 4. Sobel 梯度提取并叠加漫画暖黑墨线
 */
export function stylizeCanvasToAnime(srcCanvas, style = 'anime') {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });

  // 先用轻微画布滤镜模拟柔和预处理提亮
  outCtx.drawImage(srcCanvas, 0, 0, w, h);
  const srcImg = outCtx.getImageData(0, 0, w, h);
  const src = srcImg.data;
  const smoothed = new Uint8ClampedArray(src.length);

  // 风格参数
  const presets = {
    light: { sigma: 32, levels: 9, sat: 1.15, bright: 1.05, edgeThresh: 68, edgeAlpha: 0.48 },
    anime: { sigma: 42, levels: 6, sat: 1.24, bright: 1.08, edgeThresh: 54, edgeAlpha: 0.72 },
    comic: { sigma: 50, levels: 4, sat: 1.32, bright: 1.06, edgeThresh: 44, edgeAlpha: 0.92 },
  };
  const p = presets[style] || presets.anime;

  // 第一步：2px 步长快速保边平滑（在手机上也秒级流畅出图）
  const step = 2;
  const rangeSq = p.sigma * p.sigma * 3;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const r0 = src[idx];
      const g0 = src[idx + 1];
      const b0 = src[idx + 2];

      let sr = r0 * 1.4;
      let sg = g0 * 1.4;
      let sb = b0 * 1.4;
      let wSum = 1.4;

      for (let dy = -step * 2; dy <= step * 2; dy += step) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -step * 2; dx <= step * 2; dx += step) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const nIdx = (ny * w + nx) * 4;
          const dr = src[nIdx] - r0;
          const dg = src[nIdx + 1] - g0;
          const db = src[nIdx + 2] - b0;
          const distSq = dr * dr + dg * dg + db * db;
          if (distSq < rangeSq * 2.2) {
            const wt = Math.exp(-distSq / (rangeSq * 0.9));
            sr += src[nIdx] * wt;
            sg += src[nIdx + 1] * wt;
            sb += src[nIdx + 2] * wt;
            wSum += wt;
          }
        }
      }
      smoothed[idx] = sr / wSum;
      smoothed[idx + 1] = sg / wSum;
      smoothed[idx + 2] = sb / wSum;
      smoothed[idx + 3] = 255;
    }
  }

  // 计算灰度图用于 Sobel 墨线描边
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const j = i * 4;
    gray[i] = smoothed[j] * 0.299 + smoothed[j + 1] * 0.587 + smoothed[j + 2] * 0.114;
  }

  const outData = srcImg.data;
  const qStep = 255 / p.levels;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const idx = i * 4;
      let r = smoothed[idx];
      let g = smoothed[idx + 1];
      let b = smoothed[idx + 2];

      // 提亮并轻微暖色调（肤色更干净有插画感）
      r = clamp(r * p.bright + 4, 0, 255);
      g = clamp(g * p.bright + 2, 0, 255);
      b = clamp(b * p.bright, 0, 255);

      // 饱和度增强
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      r = clamp(lum + (r - lum) * p.sat, 0, 255);
      g = clamp(lum + (g - lum) * p.sat, 0, 255);
      b = clamp(lum + (b - lum) * p.sat, 0, 255);

      // 柔和赛璐珞色阶量化（混合原值避免断层丑陋）
      const qr = Math.round(r / qStep) * qStep;
      const qg = Math.round(g / qStep) * qStep;
      const qb = Math.round(b / qStep) * qStep;
      const blend = style === 'comic' ? 0.62 : style === 'anime' ? 0.48 : 0.3;
      r = r * (1 - blend) + qr * blend;
      g = g * (1 - blend) + qg * blend;
      b = b * (1 - blend) + qb * blend;

      // Sobel 梯度提取漫画墨线
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const tl = gray[i - w - 1];
        const tc = gray[i - w];
        const tr = gray[i - w + 1];
        const ml = gray[i - 1];
        const mr = gray[i + 1];
        const bl = gray[i + w - 1];
        const bc = gray[i + w];
        const br = gray[i + w + 1];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const mag = Math.hypot(gx, gy);

        if (mag > p.edgeThresh) {
          const edgeStrength = clamp((mag - p.edgeThresh) / 68, 0, 1) * p.edgeAlpha;
          // 暖黑漫画墨色 #1a1614
          r = r * (1 - edgeStrength) + 26 * edgeStrength;
          g = g * (1 - edgeStrength) + 22 * edgeStrength;
          b = b * (1 - edgeStrength) + 20 * edgeStrength;
        }
      }

      outData[idx] = r;
      outData[idx + 1] = g;
      outData[idx + 2] = b;
      outData[idx + 3] = 255;
    }
  }

  outCtx.putImageData(srcImg, 0, 0);

  // 叠加一层极轻的高光动漫泛光（增加插画通透感）
  outCtx.save();
  outCtx.globalCompositeOperation = 'screen';
  outCtx.globalAlpha = style === 'comic' ? 0.08 : 0.14;
  outCtx.filter = 'blur(4px)';
  outCtx.drawImage(outCanvas, 0, 0);
  outCtx.restore();

  return outCanvas;
}

export class AvatarManager {
  constructor() {
    this.faceLandmarker = null;
    this.loading = false;
    this.loadFailed = false;
  }

  async _ensureFaceLandmarker() {
    if (this.faceLandmarker) return this.faceLandmarker;
    if (this.loadFailed) return null;

    this.loading = true;
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('timeout')), 7500);
    });

    try {
      const loadPromise = (async () => {
        const vision = await import(/* @vite-ignore */ MEDIAPIPE_BUNDLE);
        const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
        try {
          return await vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: FACE_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'IMAGE',
            numFaces: 3,
          });
        } catch {
          return await vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: FACE_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'IMAGE',
            numFaces: 3,
          });
        }
      })();
      this.faceLandmarker = await Promise.race([loadPromise, timeoutPromise]);
      return this.faceLandmarker;
    } catch {
      this.loadFailed = true;
      return null;
    } finally {
      this.loading = false;
    }
  }

  /**
   * 加载图片文件并进行“半身大头照”合规校验 + 人脸关键点定位
   */
  async loadAndValidateFile(file) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('图片读取失败，请重新选择'));
      reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('不支持该图片格式，请换一张 JPG/PNG 照片'));
      el.src = dataUrl;
    });

    // 缩放到合理检测尺寸（提速 + 防手机超大图 OOM）
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const workCanvas = document.createElement('canvas');
    workCanvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    workCanvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const wctx = workCanvas.getContext('2d');
    wctx.drawImage(img, 0, 0, workCanvas.width, workCanvas.height);

    const detector = await this._ensureFaceLandmarker();
    if (!detector) {
      // 离线/模型不可用时的友好兜底：提供默认肖像框并提醒手动缩放对齐
      return {
        ok: true,
        warning: '当前网络无法自动校验正脸，请拖动缩放滑块，将头像脸部对准虚线框。',
        verified: false,
        img,
        workCanvas,
        landmarks: null,
        faceBox: { cx: 0.5, cy: 0.39, width: 0.44, height: 0.42 },
      };
    }

    let result;
    try {
      result = detector.detect(workCanvas);
    } catch {
      return {
        ok: true,
        warning: '自动人脸检测未完成，请手动缩放对齐脸部至参考框内。',
        verified: false,
        img,
        workCanvas,
        landmarks: null,
        faceBox: { cx: 0.5, cy: 0.39, width: 0.44, height: 0.42 },
      };
    }

    const faces = (result && result.faceLandmarks) || [];
    if (faces.length === 0) {
      return {
        ok: false,
        error: '未检测到清晰正脸！请上传光线充足、无遮挡的单人半身大头照。',
      };
    }
    if (faces.length > 1) {
      return {
        ok: false,
        error: `检测到 ${faces.length} 张人脸，请上传只有 1 个人的半身大头照。`,
      };
    }

    const lm = faces[0];
    const box = getBoxFromLandmarks(lm);

    // 校验是否为半身大头照比例（不过远全身照、也不过满截掉头肩）
    if (box.height < 0.14) {
      return {
        ok: false,
        error: '人脸占比太小（像远景/全身照），请上传更近的半身大头照或先裁剪一下。',
      };
    }
    if (box.height > 0.84) {
      return {
        ok: false,
        error: '脸部填得太满啦，请留出一点头顶和肩膀空间的半身大头照。',
      };
    }

    // 正脸偏航角度检查（左右脸颊到鼻尖距离差）
    const nose = lm[1] || lm[4];
    const leftEdge = lm[234];
    const rightEdge = lm[454];
    if (nose && leftEdge && rightEdge) {
      const dl = Math.abs(nose.x - leftEdge.x);
      const dr = Math.abs(rightEdge.x - nose.x);
      const total = Math.max(0.01, dl + dr);
      if (Math.abs(dl - dr) / total > 0.36) {
        return {
          ok: false,
          error: '这张照片太侧脸啦！为了左右脸肿胀效果逼真，请上传正面朝前的半身大头照。',
        };
      }
    }

    return {
      ok: true,
      verified: true,
      img,
      workCanvas,
      landmarks: lm,
      faceBox: box,
    };
  }

  /**
   * 按检测到的脸部中心/大小与用户微调参数裁切并执行本地漫改，
   * 同时把五官关键点精确映射到游戏角色坐标系（以 (0,0) 为脸中心，对应 bossRenderer scale）
   */
  buildAnimeAvatar(session, { style = 'anime', zoom = 1.0, offsetY = 0 } = {}) {
    const { workCanvas, landmarks, faceBox } = session;
    const sw = workCanvas.width;
    const sh = workCanvas.height;

    // 期望脸宽占肖像画布约 46%，脸中心位于 Y=42%，下方留出胸肩
    const targetFaceH = PORTRAIT_H * 0.44 * zoom;
    const cropScale = targetFaceH / Math.max(24, faceBox.height * sh);

    const anchorX = faceBox.cx * sw;
    const anchorY = faceBox.cy * sh - offsetY * (faceBox.height * sh * 0.5);

    const destFaceCx = PORTRAIT_W * 0.5;
    const destFaceCy = PORTRAIT_H * 0.42;

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = PORTRAIT_W;
    cropCanvas.height = PORTRAIT_H;
    const cctx = cropCanvas.getContext('2d');
    cctx.fillStyle = '#f2e8d5';
    cctx.fillRect(0, 0, PORTRAIT_W, PORTRAIT_H);

    const drawX = destFaceCx - anchorX * cropScale;
    const drawY = destFaceCy - anchorY * cropScale;
    cctx.drawImage(workCanvas, drawX, drawY, sw * cropScale, sh * cropScale);

    // 运行本地动漫化风格迁移
    const animeCanvas = stylizeCanvasToAnime(cropCanvas, style);

    // 将像素坐标映射到 bossRenderer 肖像局部坐标（以 cx=PORTRAIT_W/2, cy=PORTRAIT_H*0.42 为中心，缩放系数 0.62）
    const toLocal = (normPt) => {
      const px = drawX + normPt.x * sw * cropScale;
      const py = drawY + normPt.y * sh * cropScale;
      return { x: px, y: py };
    };

    let features;
    if (landmarks) {
      const lEye = toLocal(landmarks[33] || { x: faceBox.cx - faceBox.width * 0.2, y: faceBox.cy - faceBox.height * 0.1 });
      const lEyeIn = toLocal(landmarks[133] || lEye);
      const rEye = toLocal(landmarks[263] || { x: faceBox.cx + faceBox.width * 0.2, y: faceBox.cy - faceBox.height * 0.1 });
      const rEyeIn = toLocal(landmarks[362] || rEye);
      const nose = toLocal(landmarks[1] || { x: faceBox.cx, y: faceBox.cy + faceBox.height * 0.05 });
      const lCheek = toLocal(landmarks[50] || landmarks[123] || { x: faceBox.cx - faceBox.width * 0.34, y: faceBox.cy + faceBox.height * 0.1 });
      const rCheek = toLocal(landmarks[280] || landmarks[352] || { x: faceBox.cx + faceBox.width * 0.34, y: faceBox.cy + faceBox.height * 0.1 });
      const upperLip = toLocal(landmarks[13] || { x: faceBox.cx, y: faceBox.cy + faceBox.height * 0.24 });
      const lowerLip = toLocal(landmarks[14] || upperLip);
      const forehead = toLocal(landmarks[10] || { x: faceBox.cx, y: faceBox.minY });
      const chin = toLocal(landmarks[152] || { x: faceBox.cx, y: faceBox.maxY });
      const lJaw = toLocal(landmarks[234] || { x: faceBox.minX, y: faceBox.cy });
      const rJaw = toLocal(landmarks[454] || { x: faceBox.maxX, y: faceBox.cy });

      features = {
        leftEye: { x: (lEye.x + lEyeIn.x) / 2, y: (lEye.y + lEyeIn.y) / 2 },
        rightEye: { x: (rEye.x + rEyeIn.x) / 2, y: (rEye.y + rEyeIn.y) / 2 },
        nose,
        leftCheek: lCheek,
        rightCheek: rCheek,
        mouth: { x: (upperLip.x + lowerLip.x) / 2, y: (upperLip.y + lowerLip.y) / 2 },
        forehead,
        chin,
        faceW: Math.max(120, rJaw.x - lJaw.x),
        faceH: Math.max(140, chin.y - forehead.y),
      };
    } else {
      // 未检出关键点时的标准半身照默认对齐位置
      features = {
        leftEye: { x: PORTRAIT_W * 0.39, y: PORTRAIT_H * 0.37 },
        rightEye: { x: PORTRAIT_W * 0.61, y: PORTRAIT_H * 0.37 },
        nose: { x: PORTRAIT_W * 0.5, y: PORTRAIT_H * 0.45 },
        leftCheek: { x: PORTRAIT_W * 0.34, y: PORTRAIT_H * 0.47 },
        rightCheek: { x: PORTRAIT_W * 0.66, y: PORTRAIT_H * 0.47 },
        mouth: { x: PORTRAIT_W * 0.5, y: PORTRAIT_H * 0.53 },
        forehead: { x: PORTRAIT_W * 0.5, y: PORTRAIT_H * 0.2 },
        chin: { x: PORTRAIT_W * 0.5, y: PORTRAIT_H * 0.64 },
        faceW: PORTRAIT_W * 0.46,
        faceH: PORTRAIT_H * 0.44,
      };
    }

    return {
      canvas: animeCanvas,
      dataUrl: animeCanvas.toDataURL('image/jpeg', 0.9),
      width: PORTRAIT_W,
      height: PORTRAIT_H,
      features,
      style,
    };
  }
}
