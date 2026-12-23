export const PALETTE = {
  paper: '#f7f1e3',
  paperWarm: '#ede0c4',
  ink: '#1a1614',
  cream: '#fffaf0',
  slapRed: '#e63946',
  slapRedDark: '#b91c2b',
  feverGold: '#f5b700',
  feverOrange: '#f77f00',
  suitTeal: '#264653',
  suitDark: '#1c343e',
  moodGreen: '#2a9d8f',
  skinBase: '#f7cfb0',
  skinShadow: '#e0aa83',
  skinBlush: '#ff6f7d',
  bruisePurple: '#6c5ce7',
};

export const CONFIG = {
  maxMood: 100,
  blockPenalty: 6,       // 误打护盾 -6
  puaPenalty: 15,        // PUA 完整念完 -15
  interruptHeal: 10,     // 打断 PUA 施法 +10
  comboHealStep: 8,      // 每 8 连击回复情绪
  comboHealAmount: 5,

  // 调慢涨肿速度：约 55~75 巴掌彻底抽成猪头，爽感更持久
  baseDamageMin: 2.0,
  baseDamageMax: 3.4,
  openPalmBonus: 1.15,
  critMultiplier: 1.32,
  critSpeedThreshold: 0.72,
  interruptDamageMult: 1.45,
  feverDamageMult: 1.35,

  symmetryWarnDiff: 32,  // 左右脸肿胀差 >= 32% 提示对称抽
  shieldBreakBonus: 1.2, // 抽未防御侧顺带破盾额外伤害

  feverChargeNormal: 4.5,
  feverChargeCrit: 7.5,
  feverChargeInterrupt: 14,
  feverDuration: 4.2,

  // 提高格挡技能频次
  shieldFirstCooldown: 1.6,
  shieldCooldownMin: 1.5,
  shieldCooldownMax: 2.6,
  shieldDurationMin: 2.4,
  shieldDurationMax: 3.4,
  shieldTelegraphSec: 0.28, // 抬盾起手短暂预警，反应快可避免误打

  puaFirstCooldown: 3.8,
  puaCooldownMin: 4.2,
  puaCooldownMax: 6.2,
  puaDurationMin: 3.4,
  puaDurationMax: 4.3,

  stunAfterInterrupt: 1.05,
  comboTimeout: 2.35,
  maxHandprints: 16,
  maxLostTeeth: 4,

  glassesCrackThreshold: 25,
  glassesFlyThreshold: 55,
  wigFlyThreshold: 55,
  bandaidThreshold: 45,
  bruiseThreshold: 50,
  pigThreshold: 85,
};

export const QUOTES = {
  intro: [
    '小王，今年年终奖靠奋斗！',
    '周末来加个班，我很看好你',
    '这个需求很简单，明早上线！',
  ],
  hurtLight: [
    '哎呦！你敢顶嘴？',
    '嘶——你绩效不想要了？',
    '唔！反了你了！',
    '轻点！我脸上打的玻尿酸！',
  ],
  hurtHeavy: [
    '嗷！！假发歪了！！',
    '哇啊啊！牙松了！',
    '别打脸！靠脸吃饭开会呢！',
    '救命！HR快来护驾！',
  ],
  symmetryLeftLow: [
    '对称点打啊！左边不疼！',
    '没吃饭？左脸跟没打一样！',
    '你偏心！左边也来两下！',
  ],
  symmetryRightLow: [
    '对称点打啊！右边还光着呢！',
    '这边白嫩着呢，用力啊！',
    '打成大小脸算什么本事！',
  ],
  blockTaunt: [
    '看我祖传画饼 PPT 防御！',
    '这口大黑锅你接不接？',
    '哼，先过我的审批流程！',
  ],
  blockSuccess: [
    '哈哈！流程驳回！',
    '背锅反弹！扣你情绪值！',
    '没打着~ 先写周报去！',
  ],
  blockBroken: [
    '卧槽！居然绕开我的锅！',
    '哎呀！我的 PPT 裂开了！',
  ],
  puaCast: [
    '年轻人要多吃苦，别老想着钱！',
    '这个需求很简单，今晚顺手改完！',
    '公司就是你的家，要学会感恩！',
    '你看看隔壁小王，每天自愿到十点！',
    '现在大环境不好，给你机会你要珍惜！',
  ],
  puaInterrupted: [
    '咳咳……嘴皮子咬着了！',
    '呜啊！刚要升华主题！',
    '别打断我画饼啊！！',
  ],
  puaLanded: [
    '哈哈哈！破防了吧？继续加班！',
    '听懂掌声！记得把PPT发我！',
  ],
  feverPanic: [
    '别打了别打了！我要报警了！',
    '住手啊！手速太快了！！',
    '救命！年终奖给你三倍还不行吗！',
  ],
  pigBeg: [
    '呜呜……别打了，明天全员调休！',
    '大哥我错了！年终奖双倍现发！',
    '脸肿成猪头了……再也不画饼了！',
  ],
  victory: [
    '画饼总监已肿成标准猪头，当场宣布全员涨薪调休！',
    '左右对称、手印饱满，堪称年度解压艺术品！',
    '老板哭着签完了年假条，并表示再也不提“格局”二字。',
  ],
  defeat: [
    '被画饼念叨得头昏脑涨，明天买杯奶茶满血再来抽他！',
    '别慌，只是今天情绪额度用完了，换个姿势继续破防！',
  ],
};

export const SFX_WORDS = {
  light: ['啪!', 'pia!', '脆响!'],
  heavy: ['啪!!', '暴击!!', '爽!!', '狠抽!'],
  interrupt: ['打断施法!!', '闭嘴吧你!', '碎饼!!'],
  blocked: ['铛!!', '驳回!', '挡住了!'],
  fever: ['狂暴!!', '啪啪啪!', '超爽!'],
};

export function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function computeStars({ won, elapsedSec, mood, leftSwell, rightSwell }) {
  if (!won) return 0;
  const diff = Math.abs(leftSwell - rightSwell);
  if (elapsedSec <= 65 && mood >= 70 && diff <= 28) return 3;
  if (elapsedSec <= 100 || mood >= 40) return 2;
  return 1;
}

export function getRankTitle(won, stars, diff) {
  if (!won) return '暂避锋芒';
  if (stars === 3) return diff <= 12 ? '对称宗师' : '职场清道夫';
  if (stars === 2) return '专治画饼侠';
  return '解压打工人';
}
