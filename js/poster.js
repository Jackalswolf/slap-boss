import { drawBossPortrait } from './bossRenderer.js';
import { PALETTE, getRankTitle, pickRandom, QUOTES } from './constants.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function generateBattlePoster(summary, bossSnapshot) {
  const W = 750;
  const H = 1100;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. 复古纸感海报底纹
  const bg = ctx.createRadialGradient(W / 2, 390, 60, W / 2, 460, 740);
  bg.addColorStop(0, '#fffaf0');
  bg.addColorStop(0.6, PALETTE.paper);
  bg.addColorStop(1, '#e6d5b2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 放射装饰线
  ctx.save();
  ctx.translate(W / 2, 435);
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 183, 0, 0.14)' : 'rgba(230, 57, 70, 0.06)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 520, Math.sin(a) * 520);
    ctx.lineTo(Math.cos(a + Math.PI / 24) * 520, Math.sin(a + Math.PI / 24) * 520);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 外框漫画墨线
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.lineWidth = 4;
  ctx.strokeRect(38, 38, W - 76, H - 76);

  // 2. 顶部刊头
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(58, 58, W - 116, 52);
  ctx.fillStyle = PALETTE.feverGold;
  ctx.font = '900 24px "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('职场解压战报 · 专治画饼总监', W / 2, 92);

  ctx.font = '900 66px "ZCOOL QingKe HuangYou", "Noto Sans SC", sans-serif';
  ctx.lineWidth = 9;
  ctx.strokeStyle = PALETTE.ink;
  const headline = summary.won ? '把老板抽成猪头!' : '今天先忍一手!';
  ctx.strokeText(headline, W / 2, 182);
  ctx.fillStyle = summary.won ? PALETTE.slapRed : PALETTE.suitTeal;
  ctx.fillText(headline, W / 2, 182);

  // 3. 老板最终大头照定格框
  ctx.save();
  roundRect(ctx, 72, 212, W - 144, 424, 26);
  ctx.fillStyle = summary.won ? '#ffe9d6' : '#dfe7ec';
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.clip();

  const portraitScale = bossSnapshot.customAvatar ? 1.08 : 1.32;
  const portraitCy = bossSnapshot.customAvatar ? 430 : 452;
  drawBossPortrait(ctx, W / 2, portraitCy, portraitScale, {
    ...bossSnapshot,
    headAngle: summary.won ? 0.14 : -0.06,
    headX: 0,
    headY: 0,
    leftBounce: 0,
    rightBounce: 0,
    squashX: 0,
    hurtTimer: 0,
    puaActive: false,
    victory: summary.won,
    time: 1.2,
  });
  ctx.restore();

  // 斜盖红色荣誉印章
  const diff = Math.abs(summary.leftSwell - summary.rightSwell);
  const rank = getRankTitle(summary.won, summary.stars, diff);
  ctx.save();
  ctx.translate(W - 156, 268);
  ctx.rotate(0.18);
  roundRect(ctx, -96, -38, 192, 76, 14);
  ctx.fillStyle = summary.won ? PALETTE.slapRed : PALETTE.suitTeal;
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '900 32px "ZCOOL QingKe HuangYou", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(rank, 0, 12);
  ctx.restore();

  // 4. 星级条（留足与画框的呼吸间距）
  if (summary.won) {
    const starsStr = '★'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);
    ctx.font = '900 54px sans-serif';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 8;
    ctx.strokeText(starsStr, W / 2, 704);
    ctx.fillStyle = PALETTE.feverGold;
    ctx.fillText(starsStr, W / 2, 704);
  } else {
    ctx.font = '900 30px "Noto Sans SC", sans-serif';
    ctx.fillStyle = PALETTE.suitTeal;
    ctx.fillText('情绪值耗尽 · 待重整旗鼓', W / 2, 698);
  }

  // 5. 六项战绩卡片
  const symmetryPct = Math.max(0, Math.round(100 - Math.abs(summary.leftSwell - summary.rightSwell)));
  const stats = [
    ['总巴掌数', `${summary.totalSlaps} 下`],
    ['最高连击', `${summary.maxCombo} 连击`],
    ['总用时', `${summary.elapsedSec.toFixed(1)}s`],
    ['打断PUA', `${summary.puaInterrupted} 次`],
    ['剩余情绪', `${Math.round(summary.mood)} / 100`],
    ['左右对称度', `${symmetryPct}%`],
  ];

  const startX = 66;
  const startY = 738;
  const cellW = 194;
  const cellH = 88;
  const gapX = 18;
  const gapY = 16;

  stats.forEach(([label, val], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = startX + col * (cellW + gapX);
    const y = startY + row * (cellH + gapY);

    ctx.fillStyle = PALETTE.ink;
    roundRect(ctx, x + 5, y + 5, cellW, cellH, 14);
    ctx.fill();

    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    roundRect(ctx, x, y, cellW, cellH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5c5147';
    ctx.font = '700 20px "Noto Sans SC", sans-serif';
    ctx.fillText(label, x + cellW / 2, y + 32);

    ctx.fillStyle = PALETTE.slapRedDark;
    ctx.font = '900 32px "ZCOOL QingKe HuangYou", "Noto Sans SC", sans-serif';
    ctx.fillText(val, x + cellW / 2, y + 70);
  });

  // 6. 幽默结语与底标（优先按标点处均衡断行，避免孤立标点）
  const verdict = pickRandom(summary.won ? QUOTES.victory : QUOTES.defeat);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 23px "Noto Sans SC", sans-serif';
  const commaIdx = verdict.indexOf('，');
  if (verdict.length > 18 && commaIdx > 4 && commaIdx < verdict.length - 4) {
    ctx.fillText(verdict.slice(0, commaIdx + 1), W / 2, 976);
    ctx.fillText(verdict.slice(commaIdx + 1), W / 2, 1009);
  } else if (verdict.length > 20) {
    const mid = Math.ceil(verdict.length / 2);
    ctx.fillText(verdict.slice(0, mid), W / 2, 976);
    ctx.fillText(verdict.slice(mid), W / 2, 1009);
  } else {
    ctx.fillText(verdict, W / 2, 992);
  }

  ctx.fillStyle = '#6c5f53';
  ctx.font = '700 18px "Noto Sans SC", sans-serif';
  ctx.fillText('《抽老板耳光：专治画饼总监》 · 纯解压娱乐请勿模仿', W / 2, 1046);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    canvas,
  };
}
