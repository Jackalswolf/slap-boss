import { CONFIG, PALETTE } from './constants.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawHandprintShape(ctx, x, y, scale, rot, alpha, flip = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale * flip, scale);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = PALETTE.slapRed;

  // 掌心
  ctx.beginPath();
  ctx.ellipse(0, 4, 15, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // 五指
  const fingers = [
    [-16, -2, 4.5, 9, -0.75],
    [-9, -15, 3.8, 12, -0.25],
    [-1, -19, 3.9, 13.5, -0.02],
    [7, -16, 3.7, 12.2, 0.2],
    [14, -10, 3.4, 9.6, 0.45],
  ];
  fingers.forEach(([fx, fy, rx, ry, ang]) => {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  ctx.restore();
}

function drawStar(ctx, cx, cy, outerR, innerR, points = 5, fill = PALETTE.feverGold) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawGlasses(ctx, cracked) {
  ctx.save();
  // 金丝镜框
  ctx.strokeStyle = '#c99700';
  ctx.lineWidth = 4.2;
  ctx.fillStyle = 'rgba(215, 240, 255, 0.32)';

  // 左镜片
  drawRoundedRect(ctx, -64, -36, 52, 34, 9);
  ctx.fill();
  ctx.stroke();
  // 右镜片
  drawRoundedRect(ctx, 12, -36, 52, 34, 9);
  ctx.fill();
  ctx.stroke();

  // 中梁与镜腿
  ctx.beginPath();
  ctx.moveTo(-12, -21);
  ctx.quadraticCurveTo(0, -27, 12, -21);
  ctx.moveTo(-64, -22);
  ctx.lineTo(-82, -17);
  ctx.moveTo(64, -22);
  ctx.lineTo(82, -17);
  ctx.stroke();

  // 墨线外边增强漫画感
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, -64, -36, 52, 34, 9);
  ctx.stroke();
  drawRoundedRect(ctx, 12, -36, 52, 34, 9);
  ctx.stroke();

  // 反光条
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-54, -10);
  ctx.lineTo(-42, -30);
  ctx.moveTo(22, -10);
  ctx.lineTo(34, -30);
  ctx.stroke();

  // 镜片裂纹
  if (cracked) {
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-40, -20);
    ctx.lineTo(-55, -34);
    ctx.moveTo(-40, -20);
    ctx.lineTo(-22, -32);
    ctx.moveTo(-40, -20);
    ctx.lineTo(-50, -5);
    ctx.moveTo(-40, -20);
    ctx.lineTo(-18, -8);

    ctx.moveTo(40, -18);
    ctx.lineTo(26, -34);
    ctx.moveTo(40, -18);
    ctx.lineTo(58, -26);
    ctx.moveTo(40, -18);
    ctx.lineTo(30, -4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWigShape(ctx) {
  ctx.save();
  ctx.fillStyle = '#231f20';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-88, -32);
  ctx.bezierCurveTo(-102, -96, -54, -138, 12, -132);
  ctx.bezierCurveTo(68, -126, 98, -94, 90, -34);
  ctx.bezierCurveTo(78, -68, 46, -80, 14, -74);
  ctx.bezierCurveTo(-22, -68, -48, -92, -68, -56);
  ctx.quadraticCurveTo(-78, -40, -88, -32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 油腻分头线条与高光
  ctx.strokeStyle = '#5a534c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-40, -112);
  ctx.quadraticCurveTo(8, -126, 52, -96);
  ctx.moveTo(-54, -92);
  ctx.quadraticCurveTo(-4, -108, 44, -84);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-10, -88, 32, Math.PI * 1.15, Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();
}

/**
 * 自定义本地漫改半身大头照绘制：
 * 1. 保持原始 420:480 宽高比绝不拉伸压扁
 * 2. 通过水平分条膨胀（以鼻中线 splitX 为界）让左右脸颊各自独立鼓包肿胀
 * 3. 在 MediaPipe 检测到的五官关键点上叠加红肿、巴掌印、淤青、创可贴、X眼、瀑布泪、猪鼻、香肠嘴与投降白旗
 */
function drawCustomAnimeBoss(ctx, cx, cy, scale, s) {
  const av = s.customAvatar;
  const f = av.features;
  const leftRatio = Math.min(1, s.leftSwell / 100);
  const rightRatio = Math.min(1, s.rightSwell / 100);
  const totalRatio = (leftRatio + rightRatio) / 2;
  const isPig = totalRatio >= CONFIG.pigThreshold / 100;
  const isHurt = s.hurtTimer > 0;
  const isStunned = s.stunTimer > 0;

  const boxW = 308;
  const boxH = Math.round(boxW * (av.height / av.width)); // 严格保持 420:480 等比防变形
  const mapX = (px) => (px / av.width - 0.5) * boxW;
  const mapY = (py) => (py / av.height - 0.45) * boxH;

  ctx.save();
  ctx.translate(cx + (s.headX || 0) * scale * 0.42, cy + (s.headY || 0) * scale * 0.24);
  ctx.scale(scale, scale);

  // 投降小白旗
  if (s.victory || totalRatio >= 0.92) {
    ctx.save();
    ctx.translate(126, 86);
    ctx.rotate(Math.sin((s.time || 0) * 7) * 0.18 + 0.18);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 74);
    ctx.lineTo(0, -104);
    ctx.stroke();

    ctx.fillStyle = PALETTE.cream;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -102);
    ctx.quadraticCurveTo(32, -114, 66, -96);
    ctx.lineTo(62, -48);
    ctx.quadraticCurveTo(28, -60, 0, -48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.slapRedDark;
    ctx.font = 'bold 20px "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('我错', 32, -76);
    ctx.fillText('了!', 32, -55);
    ctx.restore();
  }

  ctx.save();
  const angle = s.headAngle || 0;
  const breath = Math.sin((s.time || 0) * 2.4) * 2.2;
  ctx.translate(0, breath);
  ctx.rotate(angle);
  const squeezeX = 1 + (s.squashX || 0);
  const squeezeY = 1 - (s.squashX || 0) * 0.6;
  ctx.scale(squeezeX, squeezeY);

  // 漫画肖像圆角硬阴影底框
  const frameX = -boxW / 2;
  const frameY = -boxH * 0.45;
  ctx.fillStyle = PALETTE.ink;
  drawRoundedRect(ctx, frameX + 7, frameY + 7, boxW, boxH, 30);
  ctx.fill();

  ctx.save();
  drawRoundedRect(ctx, frameX, frameY, boxW, boxH, 30);
  ctx.fillStyle = '#efe4cc';
  ctx.fill();
  ctx.clip();

  // 分条水平肿胀变形（保留脸型五官相似度，仅让左右脸颊各自鼓胀）
  const strips = 30;
  const srcStripH = av.height / strips;
  const dstStripH = boxH / strips;
  const splitSrcX = Math.max(av.width * 0.28, Math.min(av.width * 0.72, f.nose.x));
  const splitDstX = mapX(splitSrcX);
  const leftDstW = splitDstX - frameX;
  const rightDstW = (frameX + boxW) - splitDstX;
  const lCheekSrcY = f.leftCheek.y;
  const rCheekSrcY = f.rightCheek.y;
  const sigma = Math.max(55, f.faceH * 0.38);
  const lAmt = leftRatio * 34 + (s.leftBounce || 0) * 14;
  const rAmt = rightRatio * 34 + (s.rightBounce || 0) * 14;

  for (let i = 0; i < strips; i += 1) {
    const sy = i * srcStripH;
    const dy = frameY + i * dstStripH;
    const midY = sy + srcStripH * 0.5;
    const wl = Math.exp(-Math.pow(midY - lCheekSrcY, 2) / (2 * sigma * sigma));
    const wr = Math.exp(-Math.pow(midY - rCheekSrcY, 2) / (2 * sigma * sigma));
    const bulgeL = lAmt * wl;
    const bulgeR = rAmt * wr;

    // 左半条向外膨胀
    ctx.drawImage(
      av.canvas,
      0, sy, splitSrcX, srcStripH + 0.6,
      frameX - bulgeL, dy, leftDstW + bulgeL + 0.8, dstStripH + 0.9
    );
    // 右半条向外膨胀
    ctx.drawImage(
      av.canvas,
      splitSrcX, sy, av.width - splitSrcX, srcStripH + 0.6,
      splitDstX - 0.5, dy, rightDstW + bulgeR + 0.8, dstStripH + 0.9
    );
  }

  // 对齐五官位置坐标
  const lcx = mapX(f.leftCheek.x) - lAmt * 0.28;
  const lcy = mapY(f.leftCheek.y);
  const rcx = mapX(f.rightCheek.x) + rAmt * 0.28;
  const rcy = mapY(f.rightCheek.y);
  const lex = mapX(f.leftEye.x);
  const ley = mapY(f.leftEye.y);
  const rex = mapX(f.rightEye.x);
  const rey = mapY(f.rightEye.y);
  const nx = mapX(f.nose.x);
  const ny = mapY(f.nose.y);
  const mx = mapX(f.mouth.x);
  const my = mapY(f.mouth.y);

  // 左右脸颊红肿光泽
  if (leftRatio > 0.04) {
    const lg = ctx.createRadialGradient(lcx, lcy, 6, lcx, lcy, 58 + leftRatio * 28);
    lg.addColorStop(0, `rgba(230, 57, 70, ${0.22 + leftRatio * 0.52})`);
    lg.addColorStop(0.65, `rgba(255, 111, 125, ${0.1 + leftRatio * 0.3})`);
    lg.addColorStop(1, 'rgba(255, 111, 125, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lcx, lcy, 62 + leftRatio * 28, 0, Math.PI * 2);
    ctx.fill();
  }
  if (rightRatio > 0.04) {
    const rg = ctx.createRadialGradient(rcx, rcy, 6, rcx, rcy, 58 + rightRatio * 28);
    rg.addColorStop(0, `rgba(230, 57, 70, ${0.22 + rightRatio * 0.52})`);
    rg.addColorStop(0.65, `rgba(255, 111, 125, ${0.1 + rightRatio * 0.3})`);
    rg.addColorStop(1, 'rgba(255, 111, 125, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(rcx, rcy, 62 + rightRatio * 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // 持久红巴掌印跟随脸颊膨胀
  if (s.handprints && s.handprints.length > 0) {
    s.handprints.forEach((hp) => {
      const baseX = hp.side === 'left' ? lcx : rcx;
      const baseY = hp.side === 'left' ? lcy : rcy;
      const jitterX = hp.ox * 0.22;
      const jitterY = (hp.oy - 32) * 0.48;
      drawHandprintShape(ctx, baseX + jitterX, baseY + jitterY, hp.scale * 0.86, hp.rot, hp.alpha, hp.side === 'left' ? 1 : -1);
    });
  }

  // 淤青眼眶
  if (leftRatio >= CONFIG.bruiseThreshold / 100) {
    ctx.fillStyle = `rgba(108, 92, 231, ${Math.min(0.45, (leftRatio - 0.4) * 0.72)})`;
    ctx.beginPath();
    ctx.ellipse(lex, ley + 4, 24, 15, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (rightRatio >= CONFIG.bruiseThreshold / 100) {
    ctx.fillStyle = `rgba(108, 92, 231, ${Math.min(0.45, (rightRatio - 0.4) * 0.72)})`;
    ctx.beginPath();
    ctx.ellipse(rex, rey + 4, 24, 15, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 受击瞬间 X 眼
  if (isHurt) {
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    [[lex, ley], [rex, rey]].forEach(([ex, ey]) => {
      ctx.beginPath();
      ctx.moveTo(ex - 11, ey - 9);
      ctx.lineTo(ex + 11, ey + 9);
      ctx.moveTo(ex + 11, ey - 9);
      ctx.lineTo(ex - 11, ey + 9);
      ctx.stroke();
    });
  } else if (isPig) {
    // 猪头瀑布眼泪
    ctx.fillStyle = '#56ccf2';
    ctx.strokeStyle = '#2f80ed';
    ctx.lineWidth = 2;
    const tearWave = Math.sin((s.time || 0) * 14) * 3;
    ctx.beginPath();
    ctx.moveTo(lex - 8, ley + 6);
    ctx.quadraticCurveTo(lex - 34, ley + 26 + tearWave, lex - 26, ley + 74);
    ctx.lineTo(lex - 10, ley + 70);
    ctx.quadraticCurveTo(lex - 14, ley + 34, lex + 2, ley + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rex + 8, rey + 6);
    ctx.quadraticCurveTo(rex + 34, rey + 26 - tearWave, rex + 26, rey + 74);
    ctx.lineTo(rex + 10, rey + 70);
    ctx.quadraticCurveTo(rex + 14, rey + 34, rex - 2, rey + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 猪鼻子 + 鼻涕泡
    ctx.fillStyle = '#ff99a8';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(nx, ny, 20, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.ellipse(nx - 7, ny + 1, 3, 4.2, -0.2, 0, Math.PI * 2);
    ctx.ellipse(nx + 7, ny + 1, 3, 4.2, 0.2, 0, Math.PI * 2);
    ctx.fill();

    const bubbleR = 11 + Math.sin((s.time || 0) * 5) * 3.5;
    ctx.fillStyle = 'rgba(202, 240, 248, 0.85)';
    ctx.strokeStyle = '#0077b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(nx + 18, ny + 12, bubbleR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 香肠肿唇
    ctx.fillStyle = '#e85d75';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(mx, my - 4, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(mx, my + 10, 26, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 创可贴
  if (Math.max(leftRatio, rightRatio) >= CONFIG.bandaidThreshold / 100) {
    const bandLeft = leftRatio >= rightRatio;
    ctx.save();
    ctx.translate(bandLeft ? lcx : rcx, (bandLeft ? lcy : rcy) + 16);
    ctx.rotate(bandLeft ? -0.45 : 0.45);
    ctx.fillStyle = '#f3d5b5';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    drawRoundedRect(ctx, -18, -7, 36, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e7bc91';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
  }

  ctx.restore(); // end portrait clip

  // 外层粗黑漫画墨框
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 5.5;
  drawRoundedRect(ctx, frameX, frameY, boxW, boxH, 30);
  ctx.stroke();

  // 晕眩/猪头旋转小星星
  if (isStunned || isPig) {
    const topY = Math.min(frameY - 12, mapY(f.forehead.y) - 24);
    for (let i = 0; i < 3; i += 1) {
      const a = (s.time || 0) * 4.5 + (i * Math.PI * 2) / 3;
      drawStar(ctx, Math.cos(a) * 86, topY + Math.sin(a) * 16, 12, 5.5, 5, i % 2 === 0 ? PALETTE.feverGold : '#ff758f');
    }
  }

  ctx.restore();
  ctx.restore();
}

/**
 * 纯函数绘制老板大头与西装（同时供主舞台与战绩海报复用）
 */
export function drawBossPortrait(ctx, cx, cy, scale, s) {
  if (s.customAvatar && s.customAvatar.canvas) {
    drawCustomAnimeBoss(ctx, cx, cy, scale, s);
    return;
  }

  const leftRatio = Math.min(1, s.leftSwell / 100);
  const rightRatio = Math.min(1, s.rightSwell / 100);
  const totalRatio = (leftRatio + rightRatio) / 2;
  const isPig = totalRatio >= CONFIG.pigThreshold / 100;
  const isHurt = s.hurtTimer > 0;
  const isStunned = s.stunTimer > 0;
  const isPua = Boolean(s.puaActive);
  const glassesGone = s.glassesGone || totalRatio >= CONFIG.glassesFlyThreshold / 100;
  const wigGone = s.wigGone || totalRatio >= CONFIG.wigFlyThreshold / 100;
  const glassesCracked = totalRatio >= CONFIG.glassesCrackThreshold / 100;

  ctx.save();
  ctx.translate(cx + (s.headX || 0) * scale * 0.45, cy + (s.headY || 0) * scale * 0.25);
  ctx.scale(scale, scale);

  // 1. 西装肩膀与身体（轻微反向稳住显得头被甩飞）
  ctx.save();
  ctx.translate(-(s.headX || 0) * 0.14, 154);

  // 投降小白旗（胜利或快抽肿时挥舞）
  if (s.victory || totalRatio >= 0.92) {
    ctx.save();
    ctx.translate(106, -8);
    ctx.rotate(Math.sin((s.time || 0) * 7) * 0.18 + 0.18);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.lineTo(0, -108);
    ctx.stroke();

    ctx.fillStyle = PALETTE.cream;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -106);
    ctx.quadraticCurveTo(32, -118, 66, -100);
    ctx.lineTo(62, -52);
    ctx.quadraticCurveTo(28, -64, 0, -52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.slapRedDark;
    ctx.font = 'bold 20px "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('我错', 32, -80);
    ctx.fillText('了!', 32, -59);
    ctx.restore();
  }

  // 西装外套
  ctx.fillStyle = PALETTE.suitTeal;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-148, 120);
  ctx.quadraticCurveTo(-152, -2, -98, -28);
  ctx.lineTo(98, -28);
  ctx.quadraticCurveTo(152, -2, 148, 120);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 白衬衫 V 领
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(-46, -28);
  ctx.lineTo(46, -28);
  ctx.lineTo(0, 88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 翻领
  ctx.fillStyle = PALETTE.suitDark;
  ctx.beginPath();
  ctx.moveTo(-46, -28);
  ctx.lineTo(-78, 18);
  ctx.lineTo(-34, 34);
  ctx.lineTo(-56, 70);
  ctx.lineTo(0, 88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(46, -28);
  ctx.lineTo(78, 18);
  ctx.lineTo(34, 34);
  ctx.lineTo(56, 70);
  ctx.lineTo(0, 88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 领带（受击歪斜摆动）
  ctx.save();
  ctx.translate(0, -14);
  const tieSkew = (s.tieSwing || 0) + (totalRatio > 0.35 ? 0.16 : 0);
  ctx.rotate(tieSkew);
  ctx.fillStyle = PALETTE.slapRed;
  ctx.beginPath();
  ctx.moveTo(-11, -10);
  ctx.lineTo(11, -10);
  ctx.lineTo(15, 10);
  ctx.lineTo(-15, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-10, 10);
  ctx.lineTo(10, 10);
  ctx.lineTo(22, 86);
  ctx.lineTo(0, 112);
  ctx.lineTo(-22, 86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 工牌
  ctx.save();
  ctx.translate(64, 36);
  ctx.rotate(0.08 + totalRatio * 0.25);
  ctx.fillStyle = PALETTE.cream;
  ctx.lineWidth = 2.8;
  drawRoundedRect(ctx, -31, -15, 62, 34, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.slapRed;
  ctx.fillRect(-25, -9, 50, 7);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 11.5px "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('画饼总监', 0, 12);
  ctx.restore();

  // 脖子
  ctx.fillStyle = PALETTE.skinShadow;
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, -32, -62, 64, 48, 12);
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // 2. 头部整体旋转与挤压弹性
  ctx.save();
  const angle = s.headAngle || 0;
  const breath = Math.sin((s.time || 0) * 2.6) * 2.5;
  ctx.translate(0, breath);
  ctx.rotate(angle);
  const squeezeX = 1 + Math.sin((s.time || 0) * 14) * 0.01 * totalRatio + (s.squashX || 0);
  const squeezeY = 1 - (s.squashX || 0) * 0.65;
  ctx.scale(squeezeX, squeezeY);

  // 左右耳（随对应脸颊泛红变肿）
  const leftEarBulge = leftRatio * 10;
  const rightEarBulge = rightRatio * 10;

  ctx.fillStyle = leftRatio > 0.3 ? '#f39ca0' : PALETTE.skinBase;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(-92 - leftRatio * 24, -10, 18 + leftEarBulge * 0.45, 28 + leftEarBulge * 0.3, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = rightRatio > 0.3 ? '#f39ca0' : PALETTE.skinBase;
  ctx.beginPath();
  ctx.ellipse(92 + rightRatio * 24, -10, 18 + rightEarBulge * 0.45, 28 + rightEarBulge * 0.3, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 独立左右脸颊动态膨胀轮廓
  const lB = leftRatio * 56 + (s.leftBounce || 0) * 18;
  const rB = rightRatio * 56 + (s.rightBounce || 0) * 18;
  const lDrop = leftRatio * 22;
  const rDrop = rightRatio * 22;

  const headGrad = ctx.createRadialGradient(-10, -28, 12, 0, 8, 138 + Math.max(lB, rB) * 0.5);
  headGrad.addColorStop(0, totalRatio > 0.72 ? '#ffb3b3' : '#fde0c4');
  headGrad.addColorStop(0.68, totalRatio > 0.72 ? '#f79595' : PALETTE.skinBase);
  headGrad.addColorStop(1, totalRatio > 0.72 ? '#e06c75' : PALETTE.skinShadow);

  ctx.fillStyle = headGrad;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  // 从头顶顺时针
  ctx.moveTo(0, -112);
  // 右额头 -> 右脸颊鼓包
  ctx.bezierCurveTo(64, -112, 92 + rB * 0.15, -72, 92 + rB * 0.32, -22);
  ctx.bezierCurveTo(96 + rB * 1.12, 22 + rDrop * 0.35, 92 + rB * 0.96, 86 + rDrop, 32 + rB * 0.22, 102 + rDrop * 0.35);
  // 双下巴底部
  ctx.quadraticCurveTo(0, 114 + Math.max(lDrop, rDrop) * 0.45, -32 - lB * 0.22, 102 + lDrop * 0.35);
  // 左脸颊鼓包 -> 左额头
  ctx.bezierCurveTo(-92 - lB * 0.96, 86 + lDrop, -96 - lB * 1.12, 22 + lDrop * 0.35, -92 - lB * 0.32, -22);
  ctx.bezierCurveTo(-92 - lB * 0.15, -72, -64, -112, 0, -112);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 左右脸颊红肿与淤青光泽层（裁切到脸内）
  ctx.save();
  ctx.clip();

  if (leftRatio > 0.04) {
    const lg = ctx.createRadialGradient(-56 - lB * 0.24, 34 + lDrop * 0.35, 8, -52 - lB * 0.2, 34 + lDrop * 0.35, 62 + lB * 0.55);
    lg.addColorStop(0, `rgba(230, 57, 70, ${0.18 + leftRatio * 0.56})`);
    lg.addColorStop(0.65, `rgba(255, 111, 125, ${0.1 + leftRatio * 0.35})`);
    lg.addColorStop(1, 'rgba(255, 111, 125, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(-56 - lB * 0.24, 34 + lDrop * 0.35, 68 + lB * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  if (rightRatio > 0.04) {
    const rg = ctx.createRadialGradient(56 + rB * 0.24, 34 + rDrop * 0.35, 8, 52 + rB * 0.2, 34 + rDrop * 0.35, 62 + rB * 0.55);
    rg.addColorStop(0, `rgba(230, 57, 70, ${0.18 + rightRatio * 0.56})`);
    rg.addColorStop(0.65, `rgba(255, 111, 125, ${0.1 + rightRatio * 0.35})`);
    rg.addColorStop(1, 'rgba(255, 111, 125, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(56 + rB * 0.24, 34 + rDrop * 0.35, 68 + rB * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // 持久红巴掌印（跟随对应脸颊实时膨胀位移！）
  if (s.handprints && s.handprints.length > 0) {
    s.handprints.forEach((hp) => {
      const sideFactor = hp.side === 'left' ? -1 : 1;
      const swellShift = (hp.side === 'left' ? lB : rB) * 0.42;
      const dropShift = (hp.side === 'left' ? lDrop : rDrop) * 0.35;
      drawHandprintShape(
        ctx,
        hp.ox + sideFactor * swellShift,
        hp.oy + dropShift,
        hp.scale,
        hp.rot,
        hp.alpha,
        hp.side === 'left' ? 1 : -1
      );
    });
  }

  // 淤青眼眶
  if (leftRatio >= CONFIG.bruiseThreshold / 100) {
    ctx.fillStyle = `rgba(108, 92, 231, ${Math.min(0.45, (leftRatio - 0.4) * 0.72)})`;
    ctx.beginPath();
    ctx.ellipse(-38, -16, 26, 17, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (rightRatio >= CONFIG.bruiseThreshold / 100) {
    ctx.fillStyle = `rgba(108, 92, 231, ${Math.min(0.45, (rightRatio - 0.4) * 0.72)})`;
    ctx.beginPath();
    ctx.ellipse(38, -16, 26, 17, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 肿胀高光鼓包反光
  if (leftRatio > 0.35) {
    ctx.fillStyle = `rgba(255,255,255,${leftRatio * 0.36})`;
    ctx.beginPath();
    ctx.ellipse(-68 - lB * 0.36, 16, 12, 24, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  if (rightRatio > 0.35) {
    ctx.fillStyle = `rgba(255,255,255,${rightRatio * 0.36})`;
    ctx.beginPath();
    ctx.ellipse(68 + rB * 0.36, 16, 12, 24, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore(); // end head clip

  // 3. 假发 or 地中海反光秃顶
  if (!wigGone) {
    drawWigShape(ctx);
  } else {
    // 闪亮秃顶高光
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.ellipse(-24, -84, 24, 10, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // 两侧残余头发
    ctx.fillStyle = '#2d2825';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-84, -44, 16, Math.PI * 0.7, Math.PI * 1.9);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(84, -44, 16, Math.PI * 1.1, Math.PI * 2.3);
    ctx.fill();
    ctx.stroke();

    // 头顶三根倔强毛发
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    const flap = Math.sin((s.time || 0) * 12) * 5;
    ctx.beginPath();
    ctx.moveTo(-6, -110);
    ctx.quadraticCurveTo(-18 + flap, -138, -2, -144);
    ctx.moveTo(2, -111);
    ctx.quadraticCurveTo(16 + flap, -136, 26, -130);
    ctx.moveTo(10, -109);
    ctx.quadraticCurveTo(32 + flap, -124, 42, -114);
    ctx.stroke();
  }

  // 4. 眉毛
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (isPig || isHurt) {
    // 委屈八字眉
    ctx.moveTo(-58, -42);
    ctx.lineTo(-22, -54);
    ctx.moveTo(58, -42);
    ctx.lineTo(22, -54);
  } else if (isPua) {
    // 暴躁倒八字眉
    ctx.moveTo(-58, -56);
    ctx.lineTo(-20, -42);
    ctx.moveTo(58, -56);
    ctx.lineTo(20, -42);
  } else {
    // 嚣张一高一低挑眉
    ctx.moveTo(-58, -46);
    ctx.quadraticCurveTo(-40, -56, -20, -45);
    ctx.moveTo(20, -48);
    ctx.quadraticCurveTo(40, -64, 58, -46);
  }
  ctx.stroke();

  // 5. 眼睛
  const eyeY = -19;
  if (isHurt) {
    // X 眼
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    [-38, 38].forEach((ex) => {
      ctx.beginPath();
      ctx.moveTo(ex - 13, eyeY - 10);
      ctx.lineTo(ex + 13, eyeY + 10);
      ctx.moveTo(ex + 13, eyeY - 10);
      ctx.lineTo(ex - 13, eyeY + 10);
      ctx.stroke();
    });
  } else if (isPig) {
    // 挤成缝的眼 + 喷泪
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-54, eyeY + 4);
    ctx.lineTo(-22, eyeY - 3);
    ctx.moveTo(22, eyeY - 3);
    ctx.lineTo(54, eyeY + 4);
    ctx.stroke();

    // 瀑布眼泪
    ctx.fillStyle = '#56ccf2';
    ctx.strokeStyle = '#2f80ed';
    ctx.lineWidth = 2;
    const tearWave = Math.sin((s.time || 0) * 14) * 3;
    ctx.beginPath();
    ctx.moveTo(-48, eyeY + 6);
    ctx.quadraticCurveTo(-78, eyeY + 26 + tearWave, -68, eyeY + 74);
    ctx.lineTo(-50, eyeY + 70);
    ctx.quadraticCurveTo(-54, eyeY + 34, -36, eyeY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(48, eyeY + 6);
    ctx.quadraticCurveTo(78, eyeY + 26 - tearWave, 68, eyeY + 74);
    ctx.lineTo(50, eyeY + 70);
    ctx.quadraticCurveTo(54, eyeY + 34, 36, eyeY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isStunned) {
    // 蚊香晕眩眼
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.8;
    [-38, 38].forEach((ex) => {
      ctx.beginPath();
      for (let t = 0; t < 18; t += 1) {
        const a = t * 0.65 + (s.time || 0) * 8;
        const rr = t * 0.72;
        const px = ex + Math.cos(a) * rr;
        const py = eyeY + Math.sin(a) * rr;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });
  } else {
    // 正常 / 惊慌 / PUA 眼
    const eyeH = totalRatio > 0.35 || isPua ? 13 : 9.5;
    [-38, 38].forEach((ex) => {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 17, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.ink;
      const pupilOffsetX = isPua ? 0 : (ex < 0 ? 3 : -3);
      ctx.beginPath();
      ctx.arc(ex + pupilOffsetX, eyeY + 1, isPua ? 4 : 5.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // 6. 金丝眼镜（未被打飞时）
  if (!glassesGone) {
    drawGlasses(ctx, glassesCracked);
  }

  // 7. 鼻子（常态为精明鹰钩/圆鼻，肿胀>35%后逐渐红肿猪鼻化）
  const pigFactor = Math.max(0, Math.min(1, (totalRatio - 0.35) / 0.55));
  ctx.save();
  ctx.translate(0, 14);
  if (pigFactor <= 0.05) {
    // 常态：斯文但油腻的卡通鼻梁阴影
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.beginPath();
    ctx.moveTo(-2, -11);
    ctx.quadraticCurveTo(10, 4, 2, 10);
    ctx.quadraticCurveTo(-8, 12, -10, 5);
    ctx.stroke();
    // 微弱红尖
    if (totalRatio > 0.14) {
      ctx.fillStyle = `rgba(230, 57, 70, ${(totalRatio - 0.14) * 1.4})`;
      ctx.beginPath();
      ctx.arc(-1, 6, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 肿胀猪鼻化过渡
    const snoutScale = 0.82 + pigFactor * 0.62;
    ctx.scale(snoutScale, snoutScale);
    ctx.fillStyle = pigFactor > 0.5 ? '#ff99a8' : '#f4b0a8';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13 + pigFactor * 9, 9.5 + pigFactor * 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 鼻孔随猪鼻化显现张大
    ctx.fillStyle = PALETTE.ink;
    ctx.globalAlpha = Math.min(1, pigFactor * 1.4);
    ctx.beginPath();
    ctx.ellipse(-5.5 - pigFactor * 3, 1, 2.2 + pigFactor * 1.2, 3 + pigFactor * 1.4, -0.2, 0, Math.PI * 2);
    ctx.ellipse(5.5 + pigFactor * 3, 1, 2.2 + pigFactor * 1.2, 3 + pigFactor * 1.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 猪头鼻涕泡
  if (isPig) {
    const bubbleR = 12 + Math.sin((s.time || 0) * 5) * 4;
    ctx.fillStyle = 'rgba(202, 240, 248, 0.85)';
    ctx.strokeStyle = '#0077b6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(20, 24, bubbleR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(16, 20, bubbleR * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // 8. 嘴巴与缺牙 + 香肠肿唇
  const mouthY = 54 + Math.max(lDrop, rDrop) * 0.28;
  ctx.save();
  ctx.translate(0, mouthY);

  if (isPig) {
    // 夸张香肠肿唇
    ctx.fillStyle = '#e85d75';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(0, -4, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 12, 32, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a101d';
    ctx.beginPath();
    ctx.ellipse(0, 4, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (isHurt || isPua || isStunned) {
    // 大张嚎叫 / PUA 嘶吼嘴
    ctx.fillStyle = '#5d1421';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(0, 2, 28, isPua ? 22 : 18, 0.08 * (leftRatio - rightRatio), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 舌头
    ctx.fillStyle = '#f28482';
    ctx.beginPath();
    ctx.ellipse(0, 13, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 牙齿（按已打飞颗数显示缺口）
    const toothCount = 5;
    const lost = s.lostTeeth || 0;
    for (let i = 0; i < toothCount; i += 1) {
      if (i < lost && i % 2 === 0) continue;
      if (lost >= 3 && i === 1) continue;
      if (lost >= 4 && i === 3) continue;
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      const tx = -20 + i * 8;
      ctx.fillRect(tx, -15, 8, 9);
      ctx.strokeRect(tx, -15, 8, 9);
    }
  } else if (totalRatio < 0.25) {
    // 嚣张坏笑 + 嘴角闪光
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, 2);
    ctx.quadraticCurveTo(6, 15, 31, -8);
    ctx.stroke();

    // 嘴角得意星芒
    ctx.save();
    ctx.translate(31, -9);
    ctx.fillStyle = PALETTE.feverGold;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? 7.5 : 2.6;
      const a = (i * Math.PI) / 4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    // 歪嘴委屈
    ctx.fillStyle = '#6c1f2b';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 2, 24, 12, (leftRatio - rightRatio) * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 上排牙齿带缺口
    const lost = s.lostTeeth || 0;
    for (let i = 0; i < 4; i += 1) {
      if (i === 1 && lost >= 1) continue;
      if (i === 2 && lost >= 2) continue;
      if (i === 0 && lost >= 3) continue;
      if (i === 3 && lost >= 4) continue;
      ctx.fillStyle = PALETTE.cream;
      ctx.fillRect(-16 + i * 8.5, -8, 7.5, 7);
    }
  }
  ctx.restore();

  // 9. 创可贴
  if (Math.max(leftRatio, rightRatio) >= CONFIG.bandaidThreshold / 100) {
    const bandSide = leftRatio >= rightRatio ? -1 : 1;
    const bandBulge = bandSide < 0 ? lB : rB;
    ctx.save();
    ctx.translate(bandSide * (56 + bandBulge * 0.36), 44);
    ctx.rotate(bandSide * 0.48);
    ctx.fillStyle = '#f3d5b5';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, -20, -8, 40, 16, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e7bc91';
    ctx.fillRect(-7, -7, 14, 14);
    ctx.fillStyle = '#9c6644';
    [-3, 3].forEach((dx) => {
      [-3, 3].forEach((dy) => {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.3, 0, Math.PI * 2);
        ctx.fill();
      });
    });
    ctx.restore();
  }

  // 10. 紧张汗珠（>22%）
  if (totalRatio >= 0.22 && !isPig) {
    const sweatY = -72 + ((s.time || 0) * 32) % 24;
    ctx.fillStyle = '#90e0ef';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(76, sweatY);
    ctx.quadraticCurveTo(85, sweatY + 14, 76, sweatY + 20);
    ctx.quadraticCurveTo(67, sweatY + 14, 76, sweatY);
    ctx.fill();
    ctx.stroke();
  }

  // 11. 晕眩/猪头旋转小星星
  if (isStunned || isPig) {
    for (let i = 0; i < 3; i += 1) {
      const a = (s.time || 0) * 4.5 + (i * Math.PI * 2) / 3;
      const sx = Math.cos(a) * 86;
      const sy = -126 + Math.sin(a) * 18;
      drawStar(ctx, sx, sy, 12, 5.5, 5, i % 2 === 0 ? PALETTE.feverGold : '#ff758f');
    }
  }

  ctx.restore(); // end head transform
  ctx.restore(); // end boss transform
}

export class BossRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 390;
    this.height = 844;
    this.dpr = 1;
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(canvas);
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(rect.width * this.dpr);
    const targetH = Math.round(rect.height * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  render(state) {
    // 防止手机 Safari/微信地址栏动画导致 canvas 内外比例失配变形
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width && rect.height) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (
        Math.round(rect.width * dpr) !== this.canvas.width ||
        Math.round(rect.height * dpr) !== this.canvas.height
      ) {
        this.resize();
      }
    }

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 画面震动偏移
    if (state.shakeMag > 0.2) {
      const ox = (Math.random() * 2 - 1) * state.shakeMag;
      const oy = (Math.random() * 2 - 1) * state.shakeMag;
      ctx.translate(ox, oy);
    }

    this._drawBackground(ctx, w, h, state);

    // 老板核心坐标（自适应手机竖屏，避开顶部 HUD 和底部 Fever 槽）
    const cx = w * 0.5;
    const cy = state.mode === 'idle' ? h * 0.43 : h * 0.52;
    const baseScale = Math.min(w / 370, h / 700) * 1.04;

    drawBossPortrait(ctx, cx, cy, baseScale, state);

    // 格挡护盾：画饼PPT / 大黑锅 + 对侧指引箭头
    if (state.shieldActive && state.mode === 'playing') {
      this._drawShield(ctx, cx, cy, baseScale, state);
    }

    // 对称性嘲讽提示（无护盾且左右差 >= symmetryWarnDiff）
    if (!state.shieldActive && (state.mode === 'playing' || state.mode === 'fever')) {
      const diff = state.leftSwell - state.rightSwell;
      if (Math.abs(diff) >= CONFIG.symmetryWarnDiff) {
        const targetSide = diff > 0 ? 'right' : 'left';
        this._drawTargetHint(ctx, cx, cy, baseScale, targetSide, state.time, '抽这边!');
      }
    }

    // 飞脱道具（眼镜、假发、牙齿、汗珠、火花）
    this._drawPropsAndParticles(ctx, state);

    // 摄像头实时同步的虚拟手掌光标（所见即所得，右手在右、左手在左！）
    if (
      state.liveHand &&
      state.liveHand.active &&
      (state.mode === 'calibrating' || state.mode === 'playing' || state.mode === 'fever')
    ) {
      this._drawLiveHand(ctx, w, h, baseScale, state.liveHand);
    }

    // 挥来的大巴掌动画
    if (state.slapHands.length > 0) {
      this._drawSlapHands(ctx, cx, cy, baseScale, state);
    }

    // 打击闪白冲击波
    if (state.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 250, 224, ${state.flashAlpha})`;
      ctx.fillRect(-30, -30, w + 60, h + 60);
    }

    // 漫画拟声大字（啪! / 暴击!! / 打断施法!!）
    this._drawPopTexts(ctx, state);

    // 老板对话气泡（含 PUA 倒计时读条）
    if (state.bubbleText && state.mode !== 'idle') {
      this._drawSpeechBubble(ctx, w, cy - 178 * baseScale, state);
    }

    // Fever 顶部高能角标
    if (state.mode === 'fever') {
      ctx.save();
      ctx.translate(cx, Math.max(132, cy - 235 * baseScale));
      ctx.rotate(-0.04 + Math.sin(state.time * 18) * 0.03);
      ctx.font = `900 ${Math.round(28 * baseScale)}px "ZCOOL QingKe HuangYou", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = PALETTE.ink;
      ctx.fillStyle = PALETTE.feverGold;
      const text = `狂暴 FEVER  ${state.feverTimer.toFixed(1)}s`;
      ctx.strokeText(text, 0, 0);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawLiveHand(ctx, w, h, baseScale, hand) {
    const px = hand.x * w;
    const py = Math.max(115, Math.min(h - 110, hand.y * h));
    const isRightSide = hand.x >= 0.5;
    const s = (hand.isOpenPalm ? 0.92 : 0.78) * baseScale;

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(s * (isRightSide ? -1 : 1), s);
    ctx.globalAlpha = 0.78;

    // 发光光环指示手掌已锁定
    ctx.fillStyle = hand.isOpenPalm ? 'rgba(245, 183, 0, 0.36)' : 'rgba(42, 157, 143, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();

    // 卡通手掌轮廓
    ctx.fillStyle = hand.isOpenPalm ? '#ffe39a' : '#ffdfbf';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(0, 6, 20, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const fingers = [
      [-20, -2, 6.5, 13, -0.78],
      [-12, -19, 5.5, 15, -0.26],
      [-1, -24, 5.8, 17, -0.02],
      [9, -20, 5.5, 15, 0.2],
      [18, -12, 5, 12, 0.44],
    ];
    fingers.forEach(([fx, fy, rx, ry, ang]) => {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  _drawBackground(ctx, w, h, state) {
    const isFever = state.mode === 'fever';
    const isPua = Boolean(state.puaActive);

    // 底色
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    if (isFever) {
      bgGrad.addColorStop(0, '#fff1a6');
      bgGrad.addColorStop(0.55, '#ffd166');
      bgGrad.addColorStop(1, '#f77f00');
    } else if (isPua) {
      bgGrad.addColorStop(0, '#fff3e6');
      bgGrad.addColorStop(0.65, '#f2d3c4');
      bgGrad.addColorStop(1, '#d67c7c');
    } else {
      bgGrad.addColorStop(0, '#fffaf0');
      bgGrad.addColorStop(0.65, PALETTE.paper);
      bgGrad.addColorStop(1, PALETTE.paperWarm);
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-30, -30, w + 60, h + 60);

    // 办公室百叶窗与墙面便利贴装饰（简约背景不抢戏）
    if (!isFever) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#c8b89a';
      ctx.fillRect(0, h * 0.74, w, 6);
      ctx.restore();

      // 左侧小窗光影
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.strokeStyle = 'rgba(26, 22, 20, 0.16)';
      ctx.lineWidth = 2;
      ctx.fillRect(16, h * 0.2, 74, 118);
      ctx.strokeRect(16, h * 0.2, 74, 118);
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(16, h * 0.2 + i * 20);
        ctx.lineTo(90, h * 0.2 + i * 20);
        ctx.stroke();
      }
      ctx.restore();

      // 墙面漫画便利贴
      const notes = [
        { x: 24, y: h * 0.46, rot: -0.09, txt: 'KPI' },
        { x: w - 66, y: h * 0.62, rot: 0.11, txt: '加班' },
      ];
      notes.forEach((n) => {
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.rotate(n.rot);
        ctx.fillStyle = 'rgba(245, 183, 0, 0.34)';
        ctx.strokeStyle = 'rgba(26, 22, 20, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.fillRect(0, 0, 42, 42);
        ctx.strokeRect(0, 0, 42, 42);
        ctx.fillStyle = 'rgba(26, 22, 20, 0.36)';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(n.txt, 21, 26);
        ctx.restore();
      });

      // 角落半色调漫画网点（轻微质感）
      ctx.fillStyle = 'rgba(26, 22, 20, 0.055)';
      for (let y = h * 0.78; y < h; y += 16) {
        for (let x = 8; x < w; x += 16) {
          const r = 1.2 + ((y - h * 0.78) / (h * 0.22)) * 2.2;
          ctx.beginPath();
          ctx.arc(x + ((y / 16) % 2) * 8, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // Fever 漫画放射速度线
      const cx = w * 0.5;
      const cy = h * 0.52;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(state.time * 1.4);
      const rays = 28;
      for (let i = 0; i < rays; i += 1) {
        const a = (i / rays) * Math.PI * 2;
        const spread = (Math.PI / rays) * (i % 2 === 0 ? 0.55 : 0.25);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(230, 57, 70, 0.26)' : 'rgba(255, 250, 240, 0.35)';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 110, Math.sin(a) * 110);
        ctx.lineTo(Math.cos(a - spread) * Math.max(w, h), Math.sin(a - spread) * Math.max(w, h));
        ctx.lineTo(Math.cos(a + spread) * Math.max(w, h), Math.sin(a + spread) * Math.max(w, h));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // PUA 警戒斜纹边框
    if (isPua) {
      ctx.save();
      ctx.strokeStyle = 'rgba(230, 57, 70, 0.35)';
      ctx.lineWidth = 10;
      const pulse = 0.55 + Math.sin(state.time * 12) * 0.4;
      ctx.globalAlpha = pulse;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.restore();
    }
  }

  _drawShield(ctx, cx, cy, scale, state) {
    const dir = state.shieldSide === 'left' ? -1 : 1;
    const sx = cx + dir * 74 * scale;
    const sy = cy + 16 * scale + Math.sin(state.time * 9) * 4;
    const bounce = state.shieldBounce || 0;
    const tele = state.shieldTelegraph || 0;
    const teleRatio = tele > 0 ? 1 - tele / Math.max(0.01, CONFIG.shieldTelegraphSec) : 1;
    const popScale = tele > 0 ? 0.45 + teleRatio * 0.55 : 1;

    ctx.save();
    ctx.globalAlpha = tele > 0 ? 0.55 + teleRatio * 0.45 : 1;
    ctx.translate(sx + dir * bounce * 18, sy + (1 - popScale) * 24);
    ctx.scale(scale * popScale, scale * popScale);

    if (state.shieldType === 'pot') {
      // 大黑锅
      ctx.fillStyle = '#2d3138';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#5c6370';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.stroke();

      // 手柄
      ctx.fillStyle = '#6c3c1e';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 3.5;
      ctx.fillRect(dir * 38 - 10, 40, 20, 46);
      ctx.strokeRect(dir * 38 - 10, 40, 20, 46);

      ctx.fillStyle = PALETTE.cream;
      ctx.font = '900 22px "ZCOOL QingKe HuangYou", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('大黑锅', 0, -4);
      ctx.fillStyle = PALETTE.feverGold;
      ctx.font = '900 13px "Noto Sans SC", sans-serif';
      ctx.fillText('挡住了!', 0, 18);
    } else {
      // 画饼 PPT 护盾
      ctx.rotate(dir * -0.06);
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4.5;
      drawRoundedRect(ctx, -56, -56, 112, 112, 12);
      ctx.fill();
      ctx.stroke();

      // 饼图
      ctx.fillStyle = PALETTE.feverGold;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.arc(0, -10, 30, 0, Math.PI * 1.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.slapRed;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.arc(0, -10, 30, Math.PI * 1.45, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.ink;
      ctx.font = '900 16px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('画饼PPT', 0, 40);
    }

    ctx.restore();

    // 高亮提示玩家抽另一边
    const oppositeSide = state.shieldSide === 'left' ? 'right' : 'left';
    this._drawTargetHint(ctx, cx, cy, scale, oppositeSide, state.time, '打这边!');
  }

  _drawTargetHint(ctx, cx, cy, scale, targetSide, time, label) {
    const dir = targetSide === 'left' ? -1 : 1;
    const pulse = Math.sin(time * 10) * 6;
    const hx = cx + dir * (112 * scale + pulse);
    const hy = cy + 28 * scale;

    ctx.save();
    ctx.translate(hx, hy);
    ctx.fillStyle = PALETTE.moodGreen;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -38, -20, 76, 36, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.cream;
    ctx.font = '900 15px "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 4);

    // 指向脸颊小箭头
    ctx.fillStyle = PALETTE.feverGold;
    ctx.beginPath();
    if (dir < 0) {
      ctx.moveTo(46, -2);
      ctx.lineTo(32, -12);
      ctx.lineTo(32, 8);
    } else {
      ctx.moveTo(-46, -2);
      ctx.lineTo(-32, -12);
      ctx.lineTo(-32, 8);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawSlapHands(ctx, cx, cy, scale, state) {
    state.slapHands.forEach((h) => {
      const p = h.progress; // 0 -> 1
      const fromLeft = h.side === 'left';
      const dir = fromLeft ? 1 : -1;

      // 快速甩入 -> 短暂停留撞击 -> 弹退消失
      let offset;
      let alpha = 1;
      if (p < 0.35) {
        const k = p / 0.35;
        offset = (1 - k * k) * 230 * -dir;
      } else {
        const k = (p - 0.35) / 0.65;
        offset = k * 90 * -dir;
        alpha = 1 - k;
      }

      const x = cx + (fromLeft ? -68 : 68) * scale + offset * scale;
      const y = cy + 28 * scale;
      const handScale = (h.isCrit ? 1.55 : 1.25) * scale;

      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.rotate((fromLeft ? 0.35 : -0.35) * (1 - p * 0.5));
      ctx.scale(handScale * (fromLeft ? 1 : -1), handScale);

      // 漫画大巴掌
      ctx.fillStyle = h.isCrit ? '#ffccd5' : '#ffdfbf';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 6, 28, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const fingers = [
        [-28, -4, 9, 18, -0.78],
        [-17, -28, 7.5, 22, -0.26],
        [-2, -34, 8, 25, -0.02],
        [13, -29, 7.5, 22, 0.2],
        [26, -18, 6.8, 17, 0.44],
      ];
      fingers.forEach(([fx, fy, rx, ry, ang]) => {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      // 冲击星爆（撞击瞬间）
      if (p >= 0.22 && p <= 0.55) {
        drawStar(ctx, 20, -4, h.isCrit ? 40 : 28, 14, 7, h.isCrit ? PALETTE.feverGold : PALETTE.cream);
      }

      ctx.restore();
    });
  }

  _drawPropsAndParticles(ctx, state) {
    // 飞脱眼镜/假发/牙齿
    state.props.forEach((p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(p.scale, p.scale);
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      if (p.kind === 'glasses') {
        drawGlasses(ctx, true);
      } else if (p.kind === 'wig') {
        drawWigShape(ctx);
      } else if (p.kind === 'tooth') {
        ctx.fillStyle = PALETTE.cream;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3;
        drawRoundedRect(ctx, -10, -12, 20, 22, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.feverGold;
        ctx.fillRect(-5, -8, 6, 4);
      }
      ctx.restore();
    });

    // 汗珠/火花/冲击波
    state.particles.forEach((pt) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.kind === 'ring') {
        const radius = pt.size + (1 - pt.life / pt.maxLife) * 85;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 5 * (pt.life / pt.maxLife);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'star') {
        drawStar(ctx, pt.x, pt.y, pt.size, pt.size * 0.45, 5, pt.color);
      } else {
        ctx.fillStyle = pt.color;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  _drawPopTexts(ctx, state) {
    state.popTexts.forEach((t) => {
      const ratio = t.life / t.maxLife;
      const scale = ratio > 0.78 ? 1 + (1 - ratio) * 1.4 : 1;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, Math.min(1, ratio * 1.45));
      ctx.font = `900 ${t.size}px "ZCOOL QingKe HuangYou", "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = PALETTE.ink;
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    });
  }

  _drawSpeechBubble(ctx, w, anchorY, state) {
    const isPua = Boolean(state.puaActive);
    const maxBubbleW = Math.min(w - 36, isPua ? 320 : 270);
    const padX = 16;
    const padY = 10;

    ctx.save();
    ctx.font = `900 ${isPua ? 15.5 : 14}px "Noto Sans SC", sans-serif`;

    // 简易两行换行
    const chars = Array.from(state.bubbleText);
    const lines = [];
    let current = '';
    for (const ch of chars) {
      if (ctx.measureText(current + ch).width > maxBubbleW - padX * 2) {
        lines.push(current);
        current = ch;
      } else {
        current += ch;
      }
    }
    if (current) lines.push(current);

    const lineH = 21;
    const bh = lines.length * lineH + padY * 2 + (isPua ? 32 : 0);
    const bw = Math.min(maxBubbleW, Math.max(120, Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2));
    const bx = Math.max(14, Math.min(w - bw - 14, w * 0.5 - bw / 2));
    const by = Math.max(120, Math.min(anchorY - bh * 0.55, w * 0.52));

    // 硬阴影
    ctx.fillStyle = PALETTE.ink;
    drawRoundedRect(ctx, bx + 4, by + 4, bw, bh, 14);
    ctx.fill();

    // 气泡主体
    ctx.fillStyle = isPua ? '#ffe3e6' : PALETTE.cream;
    ctx.strokeStyle = isPua ? PALETTE.slapRedDark : PALETTE.ink;
    ctx.lineWidth = isPua ? 3.8 : 3;
    drawRoundedRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.stroke();

    // 气泡小尾巴（无接缝漫画三角）
    ctx.fillStyle = isPua ? '#ffe3e6' : PALETTE.cream;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 9, by + bh - 1);
    ctx.lineTo(w * 0.5, by + bh + 13);
    ctx.lineTo(w * 0.5 + 9, by + bh - 1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 8.5, by + bh - 3);
    ctx.lineTo(w * 0.5 + 8.5, by + bh - 3);
    ctx.lineTo(w * 0.5, by + bh + 11.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isPua ? PALETTE.slapRedDark : PALETTE.ink;
    ctx.textAlign = 'center';
    lines.forEach((line, idx) => {
      ctx.fillText(line, bx + bw / 2, by + padY + 16 + idx * lineH);
    });

    if (isPua) {
      const progress = Math.max(0, Math.min(1, state.puaRemaining / state.puaDuration));
      const barX = bx + 12;
      const barY = by + bh - 17;
      const barW = bw - 24;
      ctx.fillStyle = '#f1c6cb';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, barX, barY, barW, 10, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.slapRed;
      drawRoundedRect(ctx, barX, barY, Math.max(6, barW * progress), 10, 5);
      ctx.fill();

      ctx.fillStyle = PALETTE.slapRedDark;
      ctx.font = '900 10.5px sans-serif';
      ctx.fillText('快狠抽一巴掌打断施法!', bx + bw / 2, barY - 5);
    }

    ctx.restore();
  }
}
