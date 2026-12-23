import {
  CONFIG,
  PALETTE,
  QUOTES,
  SFX_WORDS,
  clamp,
  computeStars,
  pickRandom,
} from './constants.js';

export class SlapBossGame {
  constructor({ renderer, audio, onHudUpdate, onGameEnd, onCalibrationSlap }) {
    this.renderer = renderer;
    this.audio = audio;
    this.onHudUpdate = onHudUpdate || (() => {});
    this.onGameEnd = onGameEnd || (() => {});
    this.onCalibrationSlap = onCalibrationSlap || (() => {});

    this.rafId = 0;
    this.lastFrameTime = 0;
    this.running = false;
    this.paused = false;

    this.customAvatar = null;
    this.liveHand = { active: false, x: 0.5, y: 0.5, vx: 0, isOpenPalm: false };

    this.state = this._createInitialState('idle');
  }

  setCustomAvatar(avatar) {
    this.customAvatar = avatar || null;
    this.state.customAvatar = this.customAvatar;
  }

  setLiveHand(hand) {
    this.liveHand = hand && hand.active ? { ...hand } : { active: false, x: 0.5, y: 0.5, vx: 0, isOpenPalm: false };
    this.state.liveHand = this.liveHand;
  }

  _createInitialState(mode = 'idle') {
    return {
      mode, // 'idle' | 'calibrating' | 'playing' | 'fever' | 'victory' | 'defeat'
      time: 0,
      elapsedSec: 0,
      customAvatar: this.customAvatar,
      liveHand: this.liveHand,

      leftSwell: 0,
      rightSwell: 0,
      mood: CONFIG.maxMood,
      fever: 0,
      feverTimer: 0,

      combo: 0,
      maxCombo: 0,
      comboTimer: 0,
      totalSlaps: 0,
      puaInterrupted: 0,
      lastHitSide: 'left',

      // 弹簧物理参数
      headAngle: 0,
      headAngleVel: 0,
      headX: 0,
      headXVel: 0,
      headY: 0,
      headYVel: 0,
      leftBounce: 0,
      leftBounceVel: 0,
      rightBounce: 0,
      rightBounceVel: 0,
      tieSwing: 0,
      tieSwingVel: 0,
      squashX: 0,
      shakeMag: 0,
      flashAlpha: 0,
      hitstopTimer: 0,

      // 表情与阶段破坏
      hurtTimer: 0,
      stunTimer: 0,
      glassesGone: false,
      wigGone: false,
      glassesCrackedPlayed: false,
      pigBegPlayed: false,
      lostTeeth: 0,
      handprints: [],
      slapHands: [],
      props: [],
      particles: [],
      popTexts: [],

      // 气泡与台词
      bubbleText: mode === 'playing' ? pickRandom(QUOTES.intro) : '',
      bubbleTimer: mode === 'playing' ? 2.4 : 0,

      // 格挡护盾与 PUA 读条（高频动态对抗）
      shieldActive: false,
      shieldSide: 'left',
      shieldType: 'pot',
      shieldTimer: 0,
      shieldTelegraph: 0,
      shieldBounce: 0,
      nextShieldCooldown: CONFIG.shieldFirstCooldown,

      puaActive: false,
      puaDuration: 3.8,
      puaRemaining: 0,
      nextPuaCooldown: CONFIG.puaFirstCooldown,

      symmetryTauntCooldown: 0,
      victory: false,
    };
  }

  startLoop() {
    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (!this.paused) {
        this._update(dt);
      }
      this.state.customAvatar = this.customAvatar;
      this.state.liveHand = this.liveHand;
      this.renderer.render(this.state);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  setPaused(flag) {
    this.paused = Boolean(flag);
  }

  resetToIdle() {
    this.state = this._createInitialState('idle');
    this._emitHud();
  }

  startCalibration() {
    this.state = this._createInitialState('calibrating');
    this.state.bubbleText = '来啊，有本事对着镜头挥一巴掌！';
    this.state.bubbleTimer = 10;
    this._emitHud();
  }

  startGame() {
    this.state = this._createInitialState('playing');
    this._emitHud();
  }

  getTotalSwell() {
    return (this.state.leftSwell + this.state.rightSwell) / 2;
  }

  getSnapshotForPoster() {
    return {
      customAvatar: this.customAvatar,
      leftSwell: this.state.leftSwell,
      rightSwell: this.state.rightSwell,
      glassesGone: this.state.glassesGone,
      wigGone: this.state.wigGone,
      lostTeeth: this.state.lostTeeth,
      handprints: this.state.handprints.map((hp) => ({ ...hp })),
      tieSwing: this.state.tieSwing,
      stunTimer: 0,
    };
  }

  triggerSlap({ side = 'left', speed = 0.6, isOpenPalm = false, source = 'touch' }) {
    const s = this.state;
    const clampedSpeed = clamp(speed, 0.25, 1);
    const w = this.renderer.width;
    const h = this.renderer.height;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const scale = Math.min(w / 370, h / 700) * 1.04;
    const impactX = cx + (side === 'left' ? -58 : 58) * scale;
    const impactY = cy + 28 * scale;

    if (s.mode === 'calibrating') {
      // 校准试抽：给满视觉和声音反馈但不改正式数据
      this.audio.playSlap(0.75, true, isOpenPalm);
      this._applyImpactPhysics(side, 0.85, true);
      s.hurtTimer = 0.26;
      s.slapHands.push({ side, progress: 0, isCrit: true });
      this._spawnParticles(impactX, impactY, 10, PALETTE.feverGold);
      this._spawnPopText(impactX, impactY - 40, '识别成功!', PALETTE.moodGreen, 34);
      this.onCalibrationSlap(side, source);
      return;
    }

    if (s.mode !== 'playing' && s.mode !== 'fever') return;

    s.totalSlaps += 1;
    s.lastHitSide = side;
    const dir = side === 'left' ? 1 : -1;

    // 1. 若老板正在 PUA 念经读条 -> 任意狠抽直接打断施法！
    if (s.puaActive) {
      s.puaActive = false;
      s.puaRemaining = 0;
      s.puaInterrupted += 1;
      s.stunTimer = CONFIG.stunAfterInterrupt;
      s.mood = Math.min(CONFIG.maxMood, s.mood + CONFIG.interruptHeal);
      s.nextPuaCooldown =
        CONFIG.puaCooldownMin + Math.random() * (CONFIG.puaCooldownMax - CONFIG.puaCooldownMin);

      const dmg = (CONFIG.baseDamageMax * CONFIG.interruptDamageMult) * (isOpenPalm ? CONFIG.openPalmBonus : 1);
      this._addSwell(side, dmg);
      this._incrementCombo();
      this._addFever(CONFIG.feverChargeInterrupt);
      this._addHandprint(side, true);
      this._applyImpactPhysics(side, 1.0, true);
      s.hitstopTimer = 0.085;
      s.flashAlpha = 0.42;
      s.hurtTimer = 0.34;
      s.slapHands.push({ side, progress: 0, isCrit: true });

      this.audio.playInterrupt();
      this.audio.playSlap(1, true, isOpenPalm);
      this._spawnParticles(impactX, impactY, 18, PALETTE.feverGold, true);
      this._spawnPopText(cx, cy - 110 * scale, pickRandom(SFX_WORDS.interrupt), PALETTE.feverGold, 44);
      this._spawnPopText(impactX, impactY - 35, `情绪 +${CONFIG.interruptHeal}`, PALETTE.moodGreen, 26);
      this._setBubble(pickRandom(QUOTES.puaInterrupted), 1.9);
      this._tryFlyTooth(impactX, impactY, dir, true);
      this._checkMilestonesAndVictory();
      this._emitHud();
      return;
    }

    // 2. 格挡护盾判定（仅非 Fever 期间，且短暂起手预警结束后才生效）
    if (s.mode === 'playing' && s.shieldActive && s.shieldTelegraph <= 0) {
      if (side === s.shieldSide) {
        s.mood = Math.max(0, s.mood - CONFIG.blockPenalty);
        s.combo = 0;
        s.comboTimer = 0;
        s.shieldBounce = 1.0;
        s.shakeMag = Math.max(s.shakeMag, 8);
        s.slapHands.push({ side, progress: 0, isCrit: false });
        this.audio.playBlocked(s.shieldType);
        this._spawnParticles(impactX, impactY, 8, '#cccccc');
        this._spawnPopText(impactX, impactY - 40, pickRandom(SFX_WORDS.blocked), PALETTE.feverOrange, 34);
        this._spawnPopText(impactX, impactY + 4, `情绪 -${CONFIG.blockPenalty}`, PALETTE.slapRed, 24);
        this._setBubble(pickRandom(QUOTES.blockSuccess), 1.6);

        if (s.mood <= 0) {
          this._finishGame(false);
        }
        this._emitHud();
        return;
      }

      // 打中未防御侧：破防并震飞护盾（老板很快会再次举盾）
      s.shieldActive = false;
      s.nextShieldCooldown =
        CONFIG.shieldCooldownMin + Math.random() * (CONFIG.shieldCooldownMax - CONFIG.shieldCooldownMin);
      this._addSwell(side, CONFIG.shieldBreakBonus);
      this._spawnPopText(cx, cy - 90 * scale, '破防!', PALETTE.moodGreen, 38);
      this._setBubble(pickRandom(QUOTES.blockBroken), 1.6);
    }

    // 3. 常规 / 狂暴 Fever 抽击
    const isFever = s.mode === 'fever';
    const isCrit = isFever || clampedSpeed >= CONFIG.critSpeedThreshold;
    const baseDmg =
      CONFIG.baseDamageMin + (CONFIG.baseDamageMax - CONFIG.baseDamageMin) * clampedSpeed;
    const dmg =
      baseDmg *
      (isOpenPalm ? CONFIG.openPalmBonus : 1) *
      (isCrit ? CONFIG.critMultiplier : 1) *
      (isFever ? CONFIG.feverDamageMult : 1);

    const sideWasFull = side === 'left' ? s.leftSwell >= 100 : s.rightSwell >= 100;
    this._addSwell(side, dmg);
    this._incrementCombo();
    if (!isFever) {
      this._addFever(isCrit ? CONFIG.feverChargeCrit : CONFIG.feverChargeNormal);
    }

    this._addHandprint(side, isCrit);
    this._applyImpactPhysics(side, clampedSpeed, isCrit);
    s.hitstopTimer = isCrit ? 0.045 : 0;
    s.flashAlpha = isCrit ? 0.24 : 0.08;
    s.hurtTimer = isCrit ? 0.24 : 0.16;
    s.slapHands.push({ side, progress: 0, isCrit });

    this.audio.playSlap(clampedSpeed, isCrit, isOpenPalm);
    if (Math.random() < (isCrit ? 0.72 : 0.35)) {
      this.audio.playBossGroan(this.getTotalSwell() / 100);
    }

    this._spawnParticles(
      impactX,
      impactY,
      isCrit ? 14 : 7,
      isFever ? PALETTE.feverGold : isCrit ? PALETTE.slapRed : '#90e0ef',
      isCrit
    );

    const sfxList = isFever ? SFX_WORDS.fever : isCrit ? SFX_WORDS.heavy : SFX_WORDS.light;
    this._spawnPopText(
      impactX + (Math.random() * 26 - 13),
      impactY - 42,
      pickRandom(sfxList),
      isFever || isCrit ? PALETTE.feverGold : PALETTE.cream,
      isCrit ? 40 : 30
    );

    if (isOpenPalm && !isFever) {
      this._spawnPopText(impactX, impactY + 12, '张掌加成!', PALETTE.moodGreen, 20);
    }

    // 如果只盯着已满100%的一侧抽，强提醒抽另一侧
    if (sideWasFull && this.getTotalSwell() < 100) {
      const otherText = side === 'left' ? '左脸满啦! 快抽右脸!' : '右脸满啦! 快抽左脸!';
      this._spawnPopText(cx, cy - 82 * scale, otherText, PALETTE.feverGold, 26);
      this._setBubble(
        side === 'left' ? pickRandom(QUOTES.symmetryRightLow) : pickRandom(QUOTES.symmetryLeftLow),
        1.8
      );
    } else if (s.bubbleTimer <= 0.15) {
      const diff = s.leftSwell - s.rightSwell;
      if (Math.abs(diff) >= CONFIG.symmetryWarnDiff && s.symmetryTauntCooldown <= 0) {
        this._setBubble(
          diff > 0 ? pickRandom(QUOTES.symmetryRightLow) : pickRandom(QUOTES.symmetryLeftLow),
          2.0
        );
        s.symmetryTauntCooldown = 4.2;
      } else if (isFever) {
        this._setBubble(pickRandom(QUOTES.feverPanic), 1.4);
      } else if (this.getTotalSwell() >= CONFIG.pigThreshold) {
        this._setBubble(pickRandom(QUOTES.pigBeg), 1.8);
      } else if (isCrit) {
        this._setBubble(pickRandom(QUOTES.hurtHeavy), 1.4);
      } else if (Math.random() < 0.35) {
        this._setBubble(pickRandom(QUOTES.hurtLight), 1.3);
      }
    }

    if (isCrit && Math.random() < 0.32) {
      this._tryFlyTooth(impactX, impactY, dir, false);
    }

    this._checkMilestonesAndVictory();
    this._emitHud();
  }

  _addSwell(side, amount) {
    if (side === 'left') {
      this.state.leftSwell = clamp(this.state.leftSwell + amount, 0, 100);
    } else {
      this.state.rightSwell = clamp(this.state.rightSwell + amount, 0, 100);
    }
  }

  _incrementCombo() {
    const s = this.state;
    s.combo += 1;
    s.comboTimer = CONFIG.comboTimeout;
    if (s.combo > s.maxCombo) s.maxCombo = s.combo;

    if (s.combo % CONFIG.comboHealStep === 0 && s.mood < CONFIG.maxMood) {
      s.mood = Math.min(CONFIG.maxMood, s.mood + CONFIG.comboHealAmount);
      this._spawnPopText(
        this.renderer.width * 0.5,
        this.renderer.height * 0.36,
        `${s.combo}连击! 情绪+${CONFIG.comboHealAmount}`,
        PALETTE.moodGreen,
        24
      );
    }
  }

  _addFever(amount) {
    const s = this.state;
    s.fever = clamp(s.fever + amount, 0, 100);
    if (s.fever >= 100 && s.mode === 'playing') {
      s.mode = 'fever';
      s.feverTimer = CONFIG.feverDuration;
      s.shieldActive = false;
      s.puaActive = false;
      s.stunTimer = 0.6;
      s.flashAlpha = 0.5;
      s.shakeMag = 14;
      this.audio.playFeverStart();
      this._setBubble(pickRandom(QUOTES.feverPanic), 2.5);
      this._spawnPopText(
        this.renderer.width * 0.5,
        this.renderer.height * 0.34,
        '狂暴时刻! 无限暴击!',
        PALETTE.feverGold,
        38
      );
    }
  }

  _addHandprint(side, isCrit) {
    const s = this.state;
    const baseSide = side === 'left' ? -1 : 1;
    s.handprints.push({
      side,
      ox: baseSide * (46 + Math.random() * 24),
      oy: 22 + Math.random() * 32,
      scale: (isCrit ? 1.15 : 0.92) + Math.random() * 0.16,
      rot: baseSide * (0.28 + Math.random() * 0.36) - 0.1,
      alpha: isCrit ? 0.58 : 0.44,
    });
    if (s.handprints.length > CONFIG.maxHandprints) {
      s.handprints.shift();
    }
  }

  _applyImpactPhysics(side, speed, isCrit) {
    const s = this.state;
    const dir = side === 'left' ? 1 : -1;
    const power = 0.7 + speed * 0.65 + (isCrit ? 0.45 : 0);

    s.headAngleVel += dir * 6.8 * power;
    s.headXVel += dir * 560 * power;
    s.headYVel -= 140 * power;
    s.tieSwingVel += dir * 8.2 * power;
    s.squashX = Math.min(0.18, s.squashX + 0.085 * power);
    s.shakeMag = Math.max(s.shakeMag, isCrit ? 13 : 6 + speed * 4);

    if (side === 'left') {
      s.leftBounceVel += 11.5 * power;
    } else {
      s.rightBounceVel += 11.5 * power;
    }
  }

  _tryFlyTooth(x, y, dir, force) {
    const s = this.state;
    if (s.lostTeeth >= CONFIG.maxLostTeeth) return;
    if (!force && this.getTotalSwell() < 30) return;

    s.lostTeeth += 1;
    this.audio.playToothFly();
    s.props.push({
      kind: 'tooth',
      x,
      y: y + 20,
      vx: dir * (220 + Math.random() * 140),
      vy: -280 - Math.random() * 120,
      rot: 0,
      vrot: dir * 13,
      scale: 0.9,
      alpha: 1,
    });
  }

  _checkMilestonesAndVictory() {
    const s = this.state;
    const total = this.getTotalSwell();
    const w = this.renderer.width;
    const h = this.renderer.height;
    const cx = w * 0.5;
    const cy = h * 0.52;

    if (total >= CONFIG.glassesCrackThreshold && !s.glassesCrackedPlayed) {
      s.glassesCrackedPlayed = true;
      if (!s.customAvatar) {
        this.audio.playGlassBreak();
        this._spawnPopText(cx, cy - 86, '镜片裂了!', PALETTE.cream, 30);
      } else {
        this.audio.playSwellPop();
        this._spawnPopText(cx, cy - 86, '开始肿啦!', PALETTE.feverGold, 30);
      }
    }

    if (total >= CONFIG.glassesFlyThreshold && !s.glassesGone) {
      s.glassesGone = true;
      if (!s.customAvatar) {
        this.audio.playGlassBreak();
        s.props.push({
          kind: 'glasses',
          x: cx,
          y: cy - 18,
          vx: 260,
          vy: -320,
          rot: 0,
          vrot: 10,
          scale: 1,
          alpha: 1,
        });
      }
    }

    if (total >= CONFIG.wigFlyThreshold && !s.wigGone) {
      s.wigGone = true;
      this.audio.playSwellPop();
      if (!s.customAvatar) {
        s.props.push({
          kind: 'wig',
          x: cx,
          y: cy - 75,
          vx: -170,
          vy: -420,
          rot: 0,
          vrot: -8.5,
          scale: 1,
          alpha: 1,
        });
        this._spawnPopText(cx, cy - 120, '假发掀飞!!', PALETTE.feverGold, 38);
      } else {
        this._spawnPopText(cx, cy - 120, '鼻青脸肿!!', PALETTE.feverGold, 38);
      }
      this._tryFlyTooth(cx, cy + 28, 1, true);
    }

    if (total >= CONFIG.pigThreshold && !s.pigBegPlayed) {
      s.pigBegPlayed = true;
      this.audio.playSwellPop();
      this._setBubble(pickRandom(QUOTES.pigBeg), 2.8);
      this._spawnPopText(cx, cy - 108, '快变猪头啦!', PALETTE.slapRed, 36);
    }

    if (total >= 100) {
      this._finishGame(true);
    }
  }

  _finishGame(won) {
    const s = this.state;
    s.mode = won ? 'victory' : 'defeat';
    s.victory = won;
    s.shieldActive = false;
    s.puaActive = false;
    s.feverTimer = 0;

    if (won) {
      s.bubbleText = '别打了！年终奖三倍，明天全员放假！';
      s.bubbleTimer = 99;
      this.audio.playVictory();
    } else {
      s.bubbleText = '哈哈！回去改方案吧！';
      s.bubbleTimer = 99;
      this.audio.playDefeat();
    }

    const stars = computeStars({
      won,
      elapsedSec: s.elapsedSec,
      mood: s.mood,
      leftSwell: s.leftSwell,
      rightSwell: s.rightSwell,
    });

    const summary = {
      won,
      stars,
      elapsedSec: s.elapsedSec,
      mood: s.mood,
      totalSlaps: s.totalSlaps,
      maxCombo: s.maxCombo,
      puaInterrupted: s.puaInterrupted,
      leftSwell: Math.round(s.leftSwell),
      rightSwell: Math.round(s.rightSwell),
    };

    this._emitHud();
    this.onGameEnd(summary, this.getSnapshotForPoster());
  }

  _setBubble(text, duration) {
    this.state.bubbleText = text;
    this.state.bubbleTimer = duration;
  }

  _spawnParticles(x, y, count, color, includeRing = false) {
    const s = this.state;
    if (includeRing) {
      s.particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, size: 12, color, life: 0.28, maxLife: 0.28 });
    }
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 240;
      s.particles.push({
        kind: i % 3 === 0 ? 'star' : 'drop',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        size: i % 3 === 0 ? 11 : 4.5 + Math.random() * 4.5,
        color,
        life: 0.34 + Math.random() * 0.22,
        maxLife: 0.52,
      });
    }
  }

  _spawnPopText(x, y, text, color, size = 32) {
    this.state.popTexts.push({
      x,
      y,
      vy: -72 - Math.random() * 30,
      rot: (Math.random() - 0.5) * 0.28,
      text,
      color,
      size,
      life: 0.65,
      maxLife: 0.65,
    });
  }

  _update(dt) {
    const s = this.state;
    s.time += dt;

    // 顿帧期间仅微减计时器
    if (s.hitstopTimer > 0) {
      s.hitstopTimer -= dt;
      return;
    }

    // 1. 弹簧阻尼物理更新
    const k = 155;
    const damp = 12;
    s.headAngleVel += (-k * s.headAngle - damp * s.headAngleVel) * dt;
    s.headAngle += s.headAngleVel * dt;

    s.headXVel += (-180 * s.headX - 15 * s.headXVel) * dt;
    s.headX += s.headXVel * dt;

    s.headYVel += (-160 * s.headY - 14 * s.headYVel) * dt;
    s.headY += s.headYVel * dt;

    s.leftBounceVel += (-260 * s.leftBounce - 14 * s.leftBounceVel) * dt;
    s.leftBounce += s.leftBounceVel * dt;

    s.rightBounceVel += (-260 * s.rightBounce - 14 * s.rightBounceVel) * dt;
    s.rightBounce += s.rightBounceVel * dt;

    s.tieSwingVel += (-95 * s.tieSwing - 5.5 * s.tieSwingVel) * dt;
    s.tieSwing += s.tieSwingVel * dt;

    s.squashX *= Math.pow(0.001, dt);
    s.shakeMag *= Math.pow(0.0005, dt);
    s.flashAlpha = Math.max(0, s.flashAlpha - dt * 2.4);
    s.shieldBounce = Math.max(0, s.shieldBounce - dt * 5.2);

    if (s.hurtTimer > 0) s.hurtTimer -= dt;
    if (s.stunTimer > 0) s.stunTimer -= dt;
    if (s.symmetryTauntCooldown > 0) s.symmetryTauntCooldown -= dt;

    if (s.bubbleTimer > 0 && (s.mode === 'playing' || s.mode === 'fever')) {
      s.bubbleTimer -= dt;
      if (s.bubbleTimer <= 0) s.bubbleText = '';
    }

    // 2. 飞手、道具、粒子与拟声字更新
    for (let i = s.slapHands.length - 1; i >= 0; i -= 1) {
      s.slapHands[i].progress += dt * 4.4;
      if (s.slapHands[i].progress >= 1) s.slapHands.splice(i, 1);
    }

    const h = this.renderer.height;
    for (let i = s.props.length - 1; i >= 0; i -= 1) {
      const p = s.props[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 880 * dt;
      p.rot += p.vrot * dt;
      if (p.y > h + 140) {
        p.alpha -= dt * 2;
        if (p.alpha <= 0) s.props.splice(i, 1);
      }
    }

    for (let i = s.particles.length - 1; i >= 0; i -= 1) {
      const pt = s.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'drop') pt.vy += 520 * dt;
      pt.life -= dt;
      if (pt.life <= 0) s.particles.splice(i, 1);
    }

    for (let i = s.popTexts.length - 1; i >= 0; i -= 1) {
      const t = s.popTexts[i];
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.15, dt);
      t.life -= dt;
      if (t.life <= 0) s.popTexts.splice(i, 1);
    }

    // 3. 游戏计时与状态机
    if (s.mode === 'playing' || s.mode === 'fever') {
      s.elapsedSec += dt;
      if (s.combo > 0) {
        s.comboTimer -= dt;
        if (s.comboTimer <= 0) s.combo = 0;
      }

      if (s.mode === 'fever') {
        s.feverTimer -= dt;
        s.fever = clamp((s.feverTimer / CONFIG.feverDuration) * 100, 0, 100);
        if (s.feverTimer <= 0) {
          s.mode = 'playing';
          s.fever = 0;
          s.nextShieldCooldown = 1.6;
          s.nextPuaCooldown = 3.8;
        }
      } else {
        this._updateBossAI(dt);
      }
      this._emitHud();
    }
  }

  _updateBossAI(dt) {
    const s = this.state;
    if (s.stunTimer > 0) return;

    // 护盾状态倒计时
    if (s.shieldActive) {
      if (s.shieldTelegraph > 0) {
        s.shieldTelegraph = Math.max(0, s.shieldTelegraph - dt);
      }
      s.shieldTimer -= dt;
      if (s.shieldTimer <= 0) {
        s.shieldActive = false;
        s.nextShieldCooldown =
          CONFIG.shieldCooldownMin + Math.random() * (CONFIG.shieldCooldownMax - CONFIG.shieldCooldownMin);
      }
      return;
    }

    // PUA 施法读条倒计时
    if (s.puaActive) {
      s.puaRemaining -= dt;
      if (s.puaRemaining <= 0) {
        s.puaActive = false;
        s.mood = Math.max(0, s.mood - CONFIG.puaPenalty);
        s.combo = 0;
        s.shakeMag = 11;
        s.nextPuaCooldown =
          CONFIG.puaCooldownMin + Math.random() * (CONFIG.puaCooldownMax - CONFIG.puaCooldownMin);
        this.audio.playPuaWarning();
        this._setBubble(pickRandom(QUOTES.puaLanded), 1.8);
        this._spawnPopText(
          this.renderer.width * 0.5,
          this.renderer.height * 0.42,
          `被PUA! 情绪-${CONFIG.puaPenalty}`,
          PALETTE.slapRed,
          30
        );
        if (s.mood <= 0) {
          this._finishGame(false);
        }
      }
      return;
    }

    // 触发下一次护盾或 PUA
    s.nextShieldCooldown -= dt;
    s.nextPuaCooldown -= dt;

    if (s.nextPuaCooldown <= 0) {
      s.puaActive = true;
      s.puaDuration =
        CONFIG.puaDurationMin + Math.random() * (CONFIG.puaDurationMax - CONFIG.puaDurationMin);
      s.puaRemaining = s.puaDuration;
      s.bubbleText = pickRandom(QUOTES.puaCast);
      s.bubbleTimer = s.puaDuration + 0.5;
      this.audio.playPuaWarning();
      return;
    }

    if (s.nextShieldCooldown <= 0) {
      s.shieldActive = true;
      s.shieldTelegraph = CONFIG.shieldTelegraphSec;
      // 优先格挡玩家刚才一直猛抽那一侧或更肿那一侧，迫使玩家灵活换边
      if (Math.random() < 0.65 && s.lastHitSide) {
        s.shieldSide = s.lastHitSide;
      } else if (s.leftSwell - s.rightSwell >= 10) {
        s.shieldSide = 'left';
      } else if (s.rightSwell - s.leftSwell >= 10) {
        s.shieldSide = 'right';
      } else {
        s.shieldSide = Math.random() < 0.5 ? 'left' : 'right';
      }

      s.shieldType = Math.random() < 0.5 ? 'pot' : 'ppt';
      s.shieldTimer =
        CONFIG.shieldDurationMin + Math.random() * (CONFIG.shieldDurationMax - CONFIG.shieldDurationMin);
      this._setBubble(pickRandom(QUOTES.blockTaunt), 1.6);
    }
  }

  _emitHud() {
    const s = this.state;
    this.onHudUpdate({
      mode: s.mode,
      elapsedSec: s.elapsedSec,
      leftSwell: s.leftSwell,
      rightSwell: s.rightSwell,
      totalSwell: this.getTotalSwell(),
      mood: s.mood,
      fever: s.fever,
      feverActive: s.mode === 'fever',
      combo: s.combo,
    });
  }
}
