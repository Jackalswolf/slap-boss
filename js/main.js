import { AudioEngine } from './audio.js';
import { AvatarManager } from './avatar.js';
import { BossRenderer } from './bossRenderer.js';
import { CameraSlapTracker } from './camera.js';
import { CONFIG, clamp } from './constants.js';
import { SlapBossGame } from './game.js';
import { generateBattlePoster } from './poster.js';

const $ = (id) => document.getElementById(id);

// 根据 URL 参数切换桌面宽屏展示风格（手机默认全屏原汁原味）
if (new URLSearchParams(window.location.search).get('view') === 'desktop') {
  document.body.classList.add('desktop-view');
}

const els = {
  gameCanvas: $('game-canvas'),
  hud: $('hud'),
  bottomHud: $('bottom-hud'),
  moodValue: $('mood-value'),
  moodBar: $('mood-bar'),
  timerDisplay: $('timer-display'),
  comboBadge: $('combo-badge'),
  comboNum: $('combo-num'),
  leftSwellVal: $('left-swell-val'),
  leftSwellBar: $('left-swell-bar'),
  rightSwellVal: $('right-swell-val'),
  rightSwellBar: $('right-swell-bar'),
  totalSwellVal: $('total-swell-val'),
  totalSwellStamp: $('total-swell-stamp'),
  leftSwellBox: document.querySelector('.swell-side.left'),
  rightSwellBox: document.querySelector('.swell-side.right'),

  feverBox: $('fever-box'),
  feverLabel: $('fever-label'),
  feverValue: $('fever-value'),
  feverBar: $('fever-bar'),
  controlHint: $('control-hint'),

  btnModeToggle: $('btn-mode-toggle'),
  btnMute: $('btn-mute'),
  iconSoundOn: $('icon-sound-on'),
  iconSoundOff: $('icon-sound-off'),

  pipPanel: $('pip-panel'),
  pipEngineLabel: $('pip-engine-label'),
  pipVideo: $('camera-video'),
  pipCanvas: $('pip-canvas'),
  pipSpeedBar: $('pip-speed-bar'),
  btnEngineSwitch: $('btn-engine-switch'),
  btnPipCollapse: $('btn-pip-collapse'),

  toastBanner: $('toast-banner'),

  startScreen: $('start-screen'),
  btnStartCamera: $('btn-start-camera'),
  btnStartTouch: $('btn-start-touch'),
  btnOpenAvatar: $('btn-open-avatar'),
  avatarActiveTip: $('avatar-active-tip'),
  btnResetAvatarInline: $('btn-reset-avatar-inline'),

  avatarModal: $('avatar-modal'),
  avatarFileInput: $('avatar-file-input'),
  btnPickPhoto: $('btn-pick-photo'),
  btnRestoreDefaultBoss: $('btn-restore-default-boss'),
  avatarStatus: $('avatar-status'),
  avatarPreviewCanvas: $('avatar-preview-canvas'),
  avatarEmptyHint: $('avatar-empty-hint'),
  avatarControls: $('avatar-controls'),
  avatarZoom: $('avatar-zoom'),
  avatarOffsetY: $('avatar-offset-y'),
  btnAvatarCancel: $('btn-avatar-cancel'),
  btnAvatarApply: $('btn-avatar-apply'),

  calOverlay: $('calibration-overlay'),
  calStepTag: $('cal-step-tag'),
  calTitle: $('cal-title'),
  calDesc: $('cal-desc'),
  calCountdown: $('cal-countdown'),
  calError: $('cal-camera-error'),
  btnCalSkip: $('btn-cal-skip'),
  btnCalTouch: $('btn-cal-touch'),

  resultModal: $('result-modal'),
  resultStamp: $('result-stamp'),
  resultStars: $('result-stars'),
  resultTitle: $('result-title'),
  posterImg: $('poster-img'),
  resultStatsMini: $('result-stats-mini'),
  btnDownloadPoster: $('btn-download-poster'),
  btnSharePoster: $('btn-share-poster'),
  btnReplay: $('btn-replay'),
};

const audio = new AudioEngine();
const avatarMgr = new AvatarManager();
const renderer = new BossRenderer(els.gameCanvas);

let inputMode = 'touch'; // 'touch' | 'camera'
let calibratedOnce = false;
let countdownTimerId = 0;
let toastTimerId = 0;
let lastPosterDataUrl = '';
let lastPosterCanvas = null;

// 自定义漫改头像编辑状态
let pendingSession = null;
let pendingAvatar = null;
let selectedStyle = 'anime';
let previewDebounceId = 0;

function syncMuteIcon() {
  const muted = audio.isMuted();
  els.iconSoundOn.classList.toggle('hidden', muted);
  els.iconSoundOff.classList.toggle('hidden', !muted);
}

function showToast(msg, duration = 2800) {
  clearTimeout(toastTimerId);
  els.toastBanner.textContent = msg;
  els.toastBanner.classList.toggle('full-width', inputMode !== 'camera');
  els.toastBanner.classList.remove('hidden');
  toastTimerId = setTimeout(() => {
    els.toastBanner.classList.add('hidden');
  }, duration);
}

function updateInputModeUI() {
  const isCam = inputMode === 'camera';
  const isDesktop = document.body.classList.contains('desktop-view');
  els.btnModeToggle.textContent = isCam ? '体感中' : '触屏';
  els.btnModeToggle.classList.toggle('camera-active', isCam);
  els.pipPanel.classList.toggle('hidden', !isCam);
  const baseHint = isCam
    ? '主画面虚拟手掌实时同步，右手打右脸 / 左手打左脸'
    : '点击或滑动左/右脸颊开抽';
  els.controlHint.textContent = isDesktop
    ? `${baseHint} · 键盘 A/← 左脸，D/→ 右脸`
    : baseHint;
}

function setAvatarStatus(kind, text) {
  if (!text) {
    els.avatarStatus.classList.add('hidden');
    return;
  }
  els.avatarStatus.className = `avatar-status ${kind}`;
  els.avatarStatus.textContent = text;
}

function clearAvatarPreview() {
  const ctx = els.avatarPreviewCanvas.getContext('2d');
  ctx.clearRect(0, 0, els.avatarPreviewCanvas.width, els.avatarPreviewCanvas.height);
  els.avatarEmptyHint.classList.remove('hidden');
  els.avatarControls.classList.add('hidden');
  els.btnAvatarApply.disabled = true;
  pendingSession = null;
  pendingAvatar = null;
}

function renderPendingAvatarPreview() {
  if (!pendingSession) return;
  const zoom = Number(els.avatarZoom.value) || 1;
  const offsetY = Number(els.avatarOffsetY.value) || 0;
  pendingAvatar = avatarMgr.buildAnimeAvatar(pendingSession, {
    style: selectedStyle,
    zoom,
    offsetY,
  });

  const pctx = els.avatarPreviewCanvas.getContext('2d');
  pctx.clearRect(0, 0, els.avatarPreviewCanvas.width, els.avatarPreviewCanvas.height);
  pctx.drawImage(
    pendingAvatar.canvas,
    0,
    0,
    els.avatarPreviewCanvas.width,
    els.avatarPreviewCanvas.height
  );

  els.avatarEmptyHint.classList.add('hidden');
  els.avatarControls.classList.remove('hidden');
  els.btnAvatarApply.disabled = false;
}

function schedulePreviewRender() {
  clearTimeout(previewDebounceId);
  previewDebounceId = setTimeout(renderPendingAvatarPreview, 60);
}

function syncAvatarActiveUI() {
  const active = Boolean(game.customAvatar);
  els.avatarActiveTip.classList.toggle('hidden', !active);
  els.btnOpenAvatar.textContent = active
    ? '更换自定义漫改老板照片'
    : '上传老板半身大头照（自动漫改）';
}

const game = new SlapBossGame({
  renderer,
  audio,
  onHudUpdate: updateHud,
  onGameEnd: handleGameEnd,
  onCalibrationSlap: () => {
    if (countdownTimerId) return;
    startCalibrationCountdown();
  },
});

const cameraTracker = new CameraSlapTracker({
  videoEl: els.pipVideo,
  overlayCanvas: els.pipCanvas,
  onSlap: (evt) => {
    game.triggerSlap({
      side: evt.side,
      speed: evt.speed,
      isOpenPalm: evt.isOpenPalm,
      source: evt.engine,
    });
  },
  onHandMove: (hand) => {
    game.setLiveHand(hand);
  },
  onEngineChange: (_engine, label, notice) => {
    els.pipEngineLabel.textContent = label;
    if (notice) showToast(notice, 3200);
  },
  onSpeedSample: (speedNorm) => {
    els.pipSpeedBar.style.width = `${Math.round(speedNorm * 100)}%`;
  },
  onError: (msg) => {
    els.calError.textContent = msg;
    els.calError.classList.remove('hidden');
    els.calTitle.textContent = '摄像头暂时不可用';
    els.calDesc.innerHTML = '不用担心！直接切换触屏模式，<br/>照样把老板抽成标准猪头。';
    showToast('未开启摄像头，可切触屏游玩', 3000);
  },
});

function updateHud(h) {
  els.moodValue.textContent = Math.round(h.mood);
  els.moodBar.style.width = `${clamp(h.mood, 0, 100)}%`;
  els.moodBar.classList.toggle('low', h.mood <= 25);
  els.moodBar.classList.toggle('mid', h.mood > 25 && h.mood <= 55);

  els.timerDisplay.textContent = `${h.elapsedSec.toFixed(1)}s`;

  if (h.combo >= 2) {
    els.comboBadge.classList.remove('hidden');
    if (els.comboNum.textContent !== String(h.combo)) {
      els.comboNum.textContent = String(h.combo);
      els.comboBadge.style.animation = 'none';
      void els.comboBadge.offsetWidth;
      els.comboBadge.style.animation = '';
    }
  } else {
    els.comboBadge.classList.add('hidden');
  }

  const lPct = Math.round(h.leftSwell);
  const rPct = Math.round(h.rightSwell);
  const tPct = Math.round(h.totalSwell);
  els.leftSwellVal.textContent = `${lPct}%`;
  els.rightSwellVal.textContent = `${rPct}%`;
  els.leftSwellBar.style.width = `${lPct}%`;
  els.rightSwellBar.style.width = `${rPct}%`;
  els.totalSwellVal.textContent = `${tPct}%`;
  els.totalSwellStamp.classList.toggle('pig-mode', tPct >= CONFIG.pigThreshold);

  const diff = h.leftSwell - h.rightSwell;
  els.leftSwellBox.classList.toggle('warn-glow', diff <= -CONFIG.symmetryWarnDiff);
  els.rightSwellBox.classList.toggle('warn-glow', diff >= CONFIG.symmetryWarnDiff);

  els.feverBar.style.width = `${Math.round(h.fever)}%`;
  els.feverValue.textContent = `${Math.round(h.fever)}%`;
  els.feverBox.classList.toggle('active', h.feverActive);
  els.feverLabel.textContent = h.feverActive ? '狂暴 FEVER 无限暴击!' : '怒气值';
}

function showBattleHud() {
  els.startScreen.classList.add('hidden');
  els.calOverlay.classList.add('hidden');
  els.avatarModal.classList.add('hidden');
  els.resultModal.classList.add('hidden');
  els.hud.classList.remove('hidden');
  els.bottomHud.classList.remove('hidden');
  updateInputModeUI();
}

function startCalibrationCountdown() {
  els.calStepTag.textContent = '校准成功';
  els.calTitle.textContent = '手感爆棚，准备开抽!';
  els.calDesc.textContent = '手掌在右侧打右脸、在左侧打左脸，挡住一边就换另一边！';
  els.calCountdown.classList.remove('hidden');

  let count = 3;
  els.calCountdown.textContent = String(count);
  countdownTimerId = setInterval(() => {
    count -= 1;
    if (count <= 0) {
      clearInterval(countdownTimerId);
      countdownTimerId = 0;
      calibratedOnce = true;
      showBattleHud();
      game.startGame();
    } else {
      els.calCountdown.textContent = String(count);
    }
  }, 650);
}

async function beginWithCamera() {
  audio.unlock();
  const isActiveBattle = game.state.mode === 'playing' || game.state.mode === 'fever';
  inputMode = 'camera';
  els.startScreen.classList.add('hidden');
  els.resultModal.classList.add('hidden');
  els.calError.classList.add('hidden');
  els.calCountdown.classList.add('hidden');
  els.calStepTag.textContent = '体感校准';
  els.calTitle.textContent = '摆好手机，试挥一巴掌';
  els.calDesc.innerHTML =
    '伸出<strong>右手</strong>进右上小窗，主画面手掌会同步跟随，往中间扇一下<strong>右侧脸颊</strong>！';

  els.hud.classList.remove('hidden');
  els.bottomHud.classList.add('hidden');
  updateInputModeUI();
  els.calOverlay.classList.remove('hidden');
  if (isActiveBattle) {
    game.setPaused(true);
  } else {
    game.startCalibration();
  }

  const ok = await cameraTracker.start('mediapipe');
  if (!ok) {
    els.pipPanel.classList.add('hidden');
    return;
  }

  if (calibratedOnce) {
    game.setPaused(false);
    showBattleHud();
    if (!isActiveBattle) game.startGame();
  }
}

function beginWithTouch() {
  audio.unlock();
  clearInterval(countdownTimerId);
  countdownTimerId = 0;
  cameraTracker.stop();
  game.setLiveHand({ active: false });
  const wasActiveBattle =
    (game.state.mode === 'playing' || game.state.mode === 'fever') && game.state.elapsedSec > 0;
  inputMode = 'touch';
  game.setPaused(false);
  showBattleHud();
  if (!wasActiveBattle) game.startGame();
}

function handleGameEnd(summary, bossSnapshot) {
  const { dataUrl, canvas } = generateBattlePoster(summary, bossSnapshot);
  lastPosterDataUrl = dataUrl;
  lastPosterCanvas = canvas;

  els.posterImg.src = dataUrl;
  els.resultStamp.textContent = summary.won ? '猪头达成!' : 'PUA破防';
  els.resultStamp.classList.toggle('defeat', !summary.won);
  els.resultStars.textContent = summary.won
    ? '★'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars)
    : '情绪耗尽';
  els.resultTitle.textContent = summary.won
    ? '已肿成标准猪头求饶!'
    : '今天先忍一手，明天再抽他';

  const symmetry = Math.max(0, Math.round(100 - Math.abs(summary.leftSwell - summary.rightSwell)));
  const items = [
    ['总巴掌', `${summary.totalSlaps}下`],
    ['最高连击', `${summary.maxCombo}`],
    ['用时', `${summary.elapsedSec.toFixed(1)}s`],
    ['打断PUA', `${summary.puaInterrupted}次`],
    ['剩余情绪', `${Math.round(summary.mood)}`],
    ['对称度', `${symmetry}%`],
  ];
  els.resultStatsMini.innerHTML = items
    .map(
      ([label, val]) =>
        `<div class="mini-stat"><span class="mini-stat-label">${label}</span><span class="mini-stat-val">${val}</span></div>`
    )
    .join('');

  const canShareFiles = Boolean(navigator.canShare && navigator.share);
  els.btnSharePoster.classList.toggle('hidden', !canShareFiles);
  els.resultModal.classList.remove('hidden');
}

// ===== 上传照片与漫改弹窗事件 =====
els.btnOpenAvatar.addEventListener('click', () => {
  setAvatarStatus('', '');
  els.avatarModal.classList.remove('hidden');
});

els.btnPickPhoto.addEventListener('click', () => {
  els.avatarFileInput.value = '';
  els.avatarFileInput.click();
});

els.avatarFileInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  setAvatarStatus('warn', '正在校验半身大头照并生成动漫形象…');
  els.btnAvatarApply.disabled = true;

  try {
    const res = await avatarMgr.loadAndValidateFile(file);
    if (!res.ok) {
      clearAvatarPreview();
      setAvatarStatus('error', res.error);
      return;
    }

    pendingSession = res;
    els.avatarZoom.value = '1';
    els.avatarOffsetY.value = '0';
    renderPendingAvatarPreview();

    if (res.verified) {
      setAvatarStatus('ok', '校验通过！已自动识别正脸并转化为动漫形象（特征已保留）。可切换风格或微调缩放。');
    } else {
      setAvatarStatus('warn', res.warning || '已生成本地漫改预览，请确认照片为正面半身大头照并对齐。');
    }
  } catch (err) {
    clearAvatarPreview();
    setAvatarStatus('error', (err && err.message) || '照片处理失败，请换一张清晰正面照重试。');
  }
});

document.querySelectorAll('.style-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.style-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedStyle = btn.dataset.style || 'anime';
    renderPendingAvatarPreview();
  });
});

els.avatarZoom.addEventListener('input', schedulePreviewRender);
els.avatarOffsetY.addEventListener('input', schedulePreviewRender);

els.btnAvatarApply.addEventListener('click', () => {
  if (!pendingAvatar) return;
  game.setCustomAvatar(pendingAvatar);
  syncAvatarActiveUI();
  els.avatarModal.classList.add('hidden');
  showToast('已换上你的自定义漫改老板！', 2200);
});

els.btnRestoreDefaultBoss.addEventListener('click', () => {
  game.setCustomAvatar(null);
  clearAvatarPreview();
  syncAvatarActiveUI();
  setAvatarStatus('ok', '已恢复为默认“画饼总监”');
});

els.btnResetAvatarInline.addEventListener('click', () => {
  game.setCustomAvatar(null);
  clearAvatarPreview();
  syncAvatarActiveUI();
  showToast('已恢复默认“画饼总监”', 1600);
});

els.btnAvatarCancel.addEventListener('click', () => {
  els.avatarModal.classList.add('hidden');
});

// ===== 游戏流程按钮 =====
els.btnStartCamera.addEventListener('click', beginWithCamera);
els.btnStartTouch.addEventListener('click', beginWithTouch);

els.btnCalSkip.addEventListener('click', () => {
  clearInterval(countdownTimerId);
  countdownTimerId = 0;
  calibratedOnce = true;
  const wasActiveBattle =
    (game.state.mode === 'playing' || game.state.mode === 'fever') && game.state.elapsedSec > 0;
  game.setPaused(false);
  showBattleHud();
  if (!wasActiveBattle) game.startGame();
});

els.btnCalTouch.addEventListener('click', beginWithTouch);

els.btnMute.addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggleMute();
  syncMuteIcon();
  showToast(muted ? '已静音' : '音效已开启', 1200);
});

els.btnModeToggle.addEventListener('click', () => {
  audio.unlock();
  if (inputMode === 'camera') {
    cameraTracker.stop();
    game.setLiveHand({ active: false });
    inputMode = 'touch';
    updateInputModeUI();
    showToast('已切换为触屏模式', 1600);
  } else {
    beginWithCamera();
  }
});

els.btnEngineSwitch.addEventListener('click', () => {
  cameraTracker.switchEngine();
});

els.btnPipCollapse.addEventListener('click', () => {
  const collapsed = els.pipPanel.classList.toggle('collapsed');
  els.btnPipCollapse.textContent = collapsed ? '展开' : '收起';
});

els.btnReplay.addEventListener('click', () => {
  audio.unlock();
  els.resultModal.classList.add('hidden');
  showBattleHud();
  game.startGame();
});

els.btnDownloadPoster.addEventListener('click', () => {
  if (!lastPosterDataUrl) return;
  const a = document.createElement('a');
  a.href = lastPosterDataUrl;
  a.download = `抽老板耳光战绩-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
});

els.btnSharePoster.addEventListener('click', async () => {
  if (!lastPosterCanvas || !navigator.share) return;
  lastPosterCanvas.toBlob(async (blob) => {
    if (!blob) return;
    const file = new File([blob], 'slap-boss-poster.png', { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: '我把画饼总监抽成了猪头！',
          text: '超解压体感小游戏，快来试试你的巴掌手速！',
          files: [file],
        });
      }
    } catch {
      // 用户取消分享静默忽略
    }
  }, 'image/png');
});

// 触屏滑屏 & 点击左右脸颊（与右手在右/左手在左完全同步）
let pointerStart = null;
els.gameCanvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (game.state.mode !== 'playing' && game.state.mode !== 'fever' && game.state.mode !== 'calibrating') {
    return;
  }
  pointerStart = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    t: performance.now(),
    swiped: false,
  };
  els.gameCanvas.setPointerCapture?.(e.pointerId);
});

els.gameCanvas.addEventListener('pointermove', (e) => {
  if (!pointerStart || e.pointerId !== pointerStart.id || pointerStart.swiped) return;
  const dx = e.clientX - pointerStart.x;
  const dy = e.clientY - pointerStart.y;
  if (Math.hypot(dx, dy) >= 38 && Math.abs(dx) > Math.abs(dy) * 0.8) {
    const dt = Math.max(16, performance.now() - pointerStart.t);
    const speed = clamp((Math.abs(dx) / dt) / 1.45, 0.38, 1);
    const rect = els.gameCanvas.getBoundingClientRect();
    const startRelX = (pointerStart.x - rect.left) / Math.max(1, rect.width);
    // 手从右侧起滑打右脸，从左侧起滑打左脸，完全所见即所得
    const side = startRelX >= 0.5 ? 'right' : 'left';
    pointerStart.swiped = true;
    game.triggerSlap({ side, speed, isOpenPalm: speed > 0.72, source: 'swipe' });
  }
});

els.gameCanvas.addEventListener('pointerup', (e) => {
  if (!pointerStart || e.pointerId !== pointerStart.id) return;
  if (!pointerStart.swiped) {
    const rect = els.gameCanvas.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const side = relX < 0.5 ? 'left' : 'right';
    game.triggerSlap({ side, speed: 0.56 + Math.random() * 0.24, isOpenPalm: false, source: 'tap' });
  }
  pointerStart = null;
});

els.gameCanvas.addEventListener('pointercancel', () => {
  pointerStart = null;
});

// 桌面端键盘辅助（A/← 左脸，D/→ 右脸）
window.addEventListener('keydown', (e) => {
  if (game.state.mode !== 'playing' && game.state.mode !== 'fever') return;
  if (e.repeat) return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    audio.unlock();
    game.triggerSlap({ side: 'left', speed: 0.78, isOpenPalm: true, source: 'key' });
  } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    audio.unlock();
    game.triggerSlap({ side: 'right', speed: 0.78, isOpenPalm: true, source: 'key' });
  }
});

window.addEventListener('resize', () => {
  renderer.resize();
});

document.addEventListener('visibilitychange', () => {
  game.setPaused(document.hidden);
});

syncMuteIcon();
syncAvatarActiveUI();
game.startLoop();
