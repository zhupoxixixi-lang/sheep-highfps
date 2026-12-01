(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});
  const D = PJ.DATA;
  if (!D) return;

  function fmtX(v) {
    return '×' + (Math.round(v * 100) / 100);
  }

  // 1. Add Legendary rarity
  D.RARITY_INFO.legendary = { name: '传奇', color: '#c084fc', weight: 0 };

  // 2. 8 Starting Decks
  const DECKS = [
    { id: 'red',       name: '红牌组',   short: '红牌组', desc: '每回合基础弃牌 +1',                      color: '#dc2626', accent: '#fca5a5' },
    { id: 'blue',      name: '蓝牌组',   short: '蓝牌组', desc: '每回合基础出牌 +1',                      color: '#2563eb', accent: '#93c5fd' },
    { id: 'yellow',    name: '黄牌组',   short: '黄牌组', desc: '开局额外获得 +$10 (共 $14)',             color: '#d97706', accent: '#fde047' },
    { id: 'black',     name: '黑牌组',   short: '黑牌组', desc: '小丑槽上限 +1，但每回合出牌 -1',          color: '#334155', accent: '#cbd5e1' },
    { id: 'checkered', name: '方格牌组', short: '方格组', desc: '开局 52 张牌全部由黑桃 ♠ 与红桃 ♥ 组成', color: '#991b1b', accent: '#f8fafc' },
    { id: 'ghost',     name: '鬼魂牌组', short: '鬼魂组', desc: '开局送「灵气」幻灵，商店可刷出幻灵牌',    color: '#0e7490', accent: '#67e8f9' },
    { id: 'abandoned', name: '遗弃牌组', short: '遗弃组', desc: '移除所有 J/Q/K 的 40 张极简瘦牌库',       color: '#7c2d12', accent: '#fdba74' },
    { id: 'plasma',    name: '等离子组', short: '等离子', desc: '结算前平衡筹码与倍率均值，盲注目标 ×2',   color: '#9333ea', accent: '#f0abfc' }
  ];
  const DECK_MAP = {};
  DECKS.forEach((d) => { DECK_MAP[d.id] = d; });

  // 3. 6-Tier Stakes Difficulty Ladder (cumulative modifiers)
  const STAKES = [
    {
      id: 'white', tier: 0, name: '白注 · 标准', short: '白注', color: '#e2e8f0', border: '#94a3b8',
      desc: '标准体验，无额外负面修正',
      targetMult: 1.0, noSmallReward: false, allowEternal: false, allowPerishable: false, allowRental: false, discardDelta: 0
    },
    {
      id: 'red', tier: 1, name: '红注 · 进阶', short: '红注', color: '#ef4444', border: '#fca5a5',
      desc: '小盲注过关不再提供基础奖金 ($0)',
      targetMult: 1.0, noSmallReward: true, allowEternal: false, allowPerishable: false, allowRental: false, discardDelta: 0
    },
    {
      id: 'green', tier: 2, name: '绿注 · 困难', short: '绿注', color: '#22c55e', border: '#86efac',
      desc: '叠加红注 · 所有盲注目标分数 ×1.25',
      targetMult: 1.25, noSmallReward: true, allowEternal: false, allowPerishable: false, allowRental: false, discardDelta: 0
    },
    {
      id: 'black', tier: 3, name: '黑注 · 专家', short: '黑注', color: '#475569', border: '#cbd5e1',
      desc: '叠加绿注 · 商店小丑 30% 附带「永恒」贴纸 (不可卖)',
      targetMult: 1.25, noSmallReward: true, allowEternal: true, allowPerishable: false, allowRental: false, discardDelta: 0
    },
    {
      id: 'blue', tier: 4, name: '蓝注 · 大师', short: '蓝注', color: '#38bdf8', border: '#bae6fd',
      desc: '叠加黑注 · 基础弃牌 -1 · 小丑 25% 附带「易腐」(5关失效)',
      targetMult: 1.25, noSmallReward: true, allowEternal: true, allowPerishable: true, allowRental: false, discardDelta: -1
    },
    {
      id: 'gold', tier: 5, name: '金注 · 传奇', short: '金注', color: '#ffd166', border: '#fef08a',
      desc: '叠加蓝注 · 目标 ×1.45 · 小丑 25% 附带「租借」(买$1/关-$3)',
      targetMult: 1.45, noSmallReward: true, allowEternal: true, allowPerishable: true, allowRental: true, discardDelta: -1
    }
  ];
  const STAKE_MAP = {};
  STAKES.forEach((s) => { STAKE_MAP[s.id] = s; });

  // 4. 3 Joker Stickers
  const STICKERS = {
    eternal:    { id: 'eternal',    name: '永恒', color: '#a855f7', desc: '无法被卖出或销毁' },
    perishable: { id: 'perishable', name: '易腐', color: '#38bdf8', desc: '经过 5 个回合后失效削弱' },
    rental:     { id: 'rental',     name: '租借', color: '#ffd166', desc: '买价仅 $1，但每过一关扣除 $3 租金' }
  };

  // 5. 9 New Boss Blinds (6 regular + 3 Ante-8 Finisher Bosses -> 19 total)
  const EXTRA_BOSSES = [
    { id: 'hook',          name: '钩子',       desc: '每次出牌后随机弃掉 2 张手牌',          discardOnPlay: 2,        mult: 2 },
    { id: 'arm',           name: '手臂',       desc: '打出牌型降 1 级 (最低Lv.1)',            downgradeHand: true,     mult: 2 },
    { id: 'tooth',         name: '牙齿',       desc: '每打出一张牌扣除 $1',                   payPerCard: 1,           mult: 2 },
    { id: 'the_eye',       name: '眼睛',       desc: '本回合不可重复打出同一牌型',            noRepeatHand: true,      mult: 2 },
    { id: 'the_mouth',     name: '嘴巴',       desc: '本回合只能打出与首手相同的牌型',        onlyOneHand: true,       mult: 2 },
    { id: 'the_plant',     name: '植物',       desc: '所有人头牌 (J/Q/K) 被削弱',             debuffFace: true,        mult: 2 },
    { id: 'crimson_heart', name: '猩红之心',   desc: '【终局】每手随机禁用 1 张小丑牌',       disableRandomJoker: true, finisher: true, mult: 2 },
    { id: 'violet_vessel', name: '紫罗兰容器', desc: '【终局】史诗级超大目标 (×6)',           finisher: true,          mult: 6 },
    { id: 'amber_acorn',   name: '琥珀橡果',   desc: '【终局】开局将全部小丑翻面并随机打乱',   shuffleJokers: true, flipJokers: true, finisher: true, mult: 2 }
  ];
  EXTRA_BOSSES.forEach((b) => {
    D.BOSSES.push(b);
    D.BOSS_MAP[b.id] = b;
  });

  // 6. 10 Tier-2 Upgraded Vouchers (Total 20)
  const TIER2_VOUCHERS = [
    { id: 'nacho_tong',     tier: 2, requires: 'grabber',        name: '玉米片夹', short: '出牌++', desc: '永久每回合出牌再 +1',                cost: 10 },
    { id: 'recyclomancy',   tier: 2, requires: 'wasteful',       name: '循环魔术', short: '弃牌++', desc: '永久每回合弃牌再 +1',                cost: 10 },
    { id: 'palette',        tier: 2, requires: 'paint_brush',    name: '调色板',   short: '手牌++', desc: '永久手牌上限再 +1',                  cost: 10 },
    { id: 'omen_globe',     tier: 2, requires: 'crystal_ball',   name: '预兆球',   short: '预兆球', desc: '秘术包有 20% 概率刷出幻灵牌',         cost: 10 },
    { id: 'overstock_plus', tier: 2, requires: 'overstock',      name: '库存爆仓', short: '库存++', desc: '商店上层货位再 +1 (3→4)',            cost: 10 },
    { id: 'liquidation',    tier: 2, requires: 'clearance',      name: '清盘甩卖', short: '5折',    desc: '商店全场商品降价至 5 折',             cost: 10 },
    { id: 'reroll_glut',    tier: 2, requires: 'reroll_surplus', name: '无限刷新', short: '刷新--', desc: '商店基础刷新费再 -$2 (最低 $1)',      cost: 10 },
    { id: 'money_tree',     tier: 2, requires: 'seed_money',     name: '摇钱树',   short: '利息20', desc: '储蓄利息上限提升至 $20',             cost: 10 },
    { id: 'glow_up',        tier: 2, requires: 'hone',           name: '华丽蜕变', short: '版本4x', desc: '闪箔/全息/多彩出现率提升至 4 倍',     cost: 10 },
    { id: 'observatory',    tier: 2, requires: 'telescope',      name: '天文台',   short: '天文台', desc: '消耗品栏内匹配牌型的星球牌提供 ×1.5', cost: 10 }
  ];
  TIER2_VOUCHERS.forEach((v) => {
    D.VOUCHERS.push(v);
    D.VOUCHER_MAP[v.id] = v;
  });

  // 7. 1 New Spectral: Soul + 1 New Tarot: The Fool
  const SOUL_SPECTRAL = {
    id: 'soul',
    kind: 'spectral',
    name: '灵魂',
    short: '灵魂',
    desc: '直接召唤 1 张随机传奇小丑牌 (需空槽)',
    cost: 4,
    targetType: 'soul',
    action: 'soul',
    rareSpectral: true
  };
  D.SPECTRALS.push(SOUL_SPECTRAL);
  D.SPECTRAL_MAP[SOUL_SPECTRAL.id] = SOUL_SPECTRAL;

  const FOOL_TAROT = {
    id: 'fool',
    kind: 'tarot',
    name: '愚者',
    short: '愚者',
    desc: '生成上一张用过的塔罗或星球牌',
    cost: 3,
    targetType: 'fool',
    action: 'fool'
  };
  if (D.TAROTS && D.TAROT_MAP) {
    D.TAROTS.push(FOOL_TAROT);
    D.TAROT_MAP[FOOL_TAROT.id] = FOOL_TAROT;
  }

  // Tag Cavendish for Gros Michel extinction synergy (backward compatible)
  if (D.JOKER_MAP && D.JOKER_MAP.cavendish) {
    D.JOKER_MAP.cavendish.requiresExtinct = 'gros_michel';
    D.JOKER_MAP.cavendish.extinctChance = 1 / 1000;
  }

  // 8. 12 New Jokers: Oops! All 6s + 5 Legendaries + 6 High-Synergy Classics (Total 56 + 12 = 68)
  const PHASE3_JOKERS = [
    {
      id: 'oops_all_6s',
      name: '全六',
      short: '全六',
      desc: '所有标注概率翻倍 (幸运牌、玻璃碎裂、命运之轮、大麦克、太空)',
      rarity: 'uncommon',
      cost: 4,
      oddsDouble: true
    },
    {
      id: 'gros_michel',
      name: '大麦克',
      short: '大麦克',
      desc: '+15 倍率，每回合末 1/6 概率绝种 (绝种后解锁卡文迪许)',
      rarity: 'common',
      cost: 5,
      extinctChance: 1 / 6,
      unlocksCavendish: true,
      onHand() { return { mult: 15 }; }
    },
    {
      id: 'midas_mask',
      name: '迈达斯面具',
      short: '迈达斯',
      desc: '所有计分人头牌 (J/Q/K) 永久变为黄金牌',
      rarity: 'uncommon',
      cost: 7,
      onBeforeScore(ctx) {
        let turned = 0;
        for (let i = 0; i < ctx.scoring.length; i++) {
          const c = ctx.scoring[i];
          if (!ctx.isDebuffed(c) && ctx.isFace(c) && c.enhancement !== 'gold') {
            c.enhancement = 'gold';
            if (ctx.midasCardIds) ctx.midasCardIds.push(c.id);
            turned++;
          }
        }
        return turned > 0 ? { text: '点金 ×' + turned, color: '#ffd166' } : null;
      }
    },
    {
      id: 'stuntman',
      name: '特技演员',
      short: '特技',
      desc: '+250 筹码，但手牌上限 -2',
      rarity: 'rare',
      cost: 7,
      handLimitDelta: -2,
      onHand() { return { chips: 250 }; }
    },
    {
      id: 'fortune_teller',
      name: '占卜师',
      short: '占卜师',
      desc: '本局每使用过 1 张塔罗牌，永久 +1 倍率',
      rarity: 'common',
      cost: 6,
      liveLabel(jk, game) { return '+' + ((game && game.tarotsUsedCount) || 0) + '倍'; },
      onHand(ctx) {
        const n = ctx.tarotsUsedCount || 0;
        return n > 0 ? { mult: n } : null;
      }
    },
    {
      id: 'flash_card',
      name: '闪卡',
      short: '闪卡',
      desc: '每次在商店刷新货架，永久 +2 倍率',
      rarity: 'uncommon',
      cost: 5,
      onShopReroll: 2,
      initState() { return { mult: 0 }; },
      liveLabel(jk) { return '+' + ((jk.state && jk.state.mult) || 0) + '倍'; },
      onHand(ctx, jk) {
        const m = (jk && jk.state && jk.state.mult) || 0;
        return m > 0 ? { mult: m } : null;
      }
    },
    {
      id: 'space_joker',
      name: '太空小丑',
      short: '太空',
      desc: '每次出牌有 1/4 概率将所打牌型永久升 1 级',
      rarity: 'uncommon',
      cost: 5,
      onPlayUpgradeChance: 0.25
    },
    {
      id: 'triboulet',
      name: '特里布莱',
      short: '特里布',
      desc: '【传奇】每张计分的 K 和 Q 触发 ×2 倍率',
      rarity: 'legendary',
      cost: 20,
      onCard(ctx, card) {
        return card.enhancement !== 'stone' && (card.rank === 13 || card.rank === 12) ? { xmult: 2 } : null;
      }
    },
    {
      id: 'yorick',
      name: '约里克',
      short: '约里克',
      desc: '【传奇】每累计弃掉 23 张牌，永久获得 +1× 倍率',
      rarity: 'legendary',
      cost: 20,
      initState() { return { xmult: 1, left: 23 }; },
      liveLabel(jk) { return fmtX((jk.state && jk.state.xmult) || 1) + ' (' + ((jk.state && jk.state.left) !== undefined ? jk.state.left : 23) + ')'; },
      onHand(ctx, jk) {
        const xm = (jk && jk.state && jk.state.xmult) || 1;
        return xm > 1 ? { xmult: xm } : null;
      }
    },
    {
      id: 'canio',
      name: '卡尼奥',
      short: '卡尼奥',
      desc: '【传奇】每永久销毁 1 张人头牌 (J/Q/K)，永久 +1× 倍率',
      rarity: 'legendary',
      cost: 20,
      initState() { return { xmult: 1 }; },
      liveLabel(jk) { return fmtX((jk.state && jk.state.xmult) || 1); },
      onHand(ctx, jk) {
        const xm = (jk && jk.state && jk.state.xmult) || 1;
        return xm > 1 ? { xmult: xm } : null;
      }
    },
    {
      id: 'chicot',
      name: '奇科',
      short: '奇科',
      desc: '【传奇】直接令当前所有 Boss 盲注的负面效果无效',
      rarity: 'legendary',
      cost: 20,
      disablesBoss: true
    },
    {
      id: 'perkeo',
      name: '佩尔科',
      short: '佩尔科',
      desc: '【传奇】离开商店时复制 1 张随机消耗品并变为负片 (+1 槽)',
      rarity: 'legendary',
      cost: 20,
      onLeaveShopDuplicate: true
    }
  ];

  const LEGENDARY_JOKERS = [];
  PHASE3_JOKERS.forEach((j) => {
    D.JOKERS.push(j);
    D.JOKER_MAP[j.id] = j;
    if (j.rarity === 'legendary') LEGENDARY_JOKERS.push(j);
  });

  // 9. Exponential Endless Ante Scaling + Stake Multiplier
  const ENDLESS_BASE = [
    110000,       // Ante 9
    560000,       // Ante 10
    7200000,      // Ante 11
    300000000,    // Ante 12
    4.7e10,       // Ante 13
    2.9e13,       // Ante 14
    7.7e16,       // Ante 15
    8.6e20        // Ante 16
  ];

  D.getAnteBase = function getAnteBase(ante, stakeMult) {
    const mult = stakeMult || 1;
    let raw;
    if (ante <= D.ANTE_BASE.length) {
      raw = D.ANTE_BASE[Math.max(0, ante - 1)];
    } else {
      const idx = ante - D.ANTE_BASE.length - 1;
      if (idx < ENDLESS_BASE.length) {
        raw = ENDLESS_BASE[idx];
      } else {
        raw = ENDLESS_BASE[ENDLESS_BASE.length - 1];
        for (let a = D.ANTE_BASE.length + ENDLESS_BASE.length + 1; a <= ante; a++) {
          raw *= Math.pow(a, 2.8) * 18;
        }
      }
    }
    const scaled = raw * mult;
    if (scaled < 1e7) return Math.round(scaled / 100) * 100;
    return Math.round(scaled);
  };

  // 9.5 Three-Tier Booster Pack Specs (Normal / Jumbo / Mega) & 5 Preset Challenges
  const PACK_TIERS = {
    normal: { id: 'normal', prefix: '',     costAdd: 0, choicesAdd: 0, picks: 1 },
    jumbo:  { id: 'jumbo',  prefix: '大号', costAdd: 2, choicesAdd: 2, picks: 1 },
    mega:   { id: 'mega',   prefix: '巨型', costAdd: 4, choicesAdd: 2, picks: 2 }
  };

  const CHALLENGES = [
    {
      id: 'glass_master',
      name: '玻璃大师',
      short: '玻璃大师',
      color: '#38bdf8',
      accent: '#bae6fd',
      desc: '开局 12 张随机牌变为玻璃牌 + 送「玻璃小丑」，盲注目标 ×1.25',
      deckId: 'red',
      stakeId: 'white',
      targetMult: 1.25,
      startJokers: [{ id: 'glass_joker', stickers: ['eternal'] }],
      glassCount: 12
    },
    {
      id: 'midas_vampire',
      name: '黄金吸血鬼',
      short: '黄金吸血',
      color: '#f59e0b',
      accent: '#fde047',
      desc: '开局送永恒「迈达斯面具 + 吸血鬼」体验无限成长，小盲注无奖金',
      deckId: 'yellow',
      stakeId: 'red',
      startJokers: [
        { id: 'midas_mask', stickers: ['eternal'] },
        { id: 'vampire', stickers: ['eternal'] }
      ]
    },
    {
      id: 'one_shot',
      name: '极限单手',
      short: '极限单手',
      color: '#ef4444',
      accent: '#fca5a5',
      desc: '26 张精简双色牌库 + 每回合仅 1 次出牌 + 开局 $20',
      deckId: 'checkered',
      stakeId: 'white',
      halfDeck: true,
      handsOverride: 1,
      startMoney: 20
    },
    {
      id: 'twin_royalty',
      name: '双子传奇',
      short: '双子传奇',
      color: '#a855f7',
      accent: '#e9d5ff',
      desc: '开局送永恒「蓝图 + 男爵」，手牌上限 -1，打造红封钢铁 K 盛宴',
      deckId: 'blue',
      stakeId: 'green',
      handDelta: -1,
      startJokers: [
        { id: 'blueprint', stickers: ['eternal'] },
        { id: 'baron', stickers: ['eternal'] }
      ]
    },
    {
      id: 'faceless_run',
      name: '无面禁区',
      short: '无面禁区',
      color: '#22c55e',
      accent: '#86efac',
      desc: '移除所有 J/Q/K + 开局送「巴士之旅」与永恒「超新星」',
      deckId: 'abandoned',
      stakeId: 'white',
      startJokers: [
        { id: 'ride_bus', stickers: [] },
        { id: 'supernova', stickers: ['eternal'] }
      ]
    }
  ];
  const CHALLENGE_MAP = {};
  CHALLENGES.forEach((c) => { CHALLENGE_MAP[c.id] = c; });

  Object.assign(D, {
    DECKS,
    DECK_MAP,
    STAKES,
    STAKE_MAP,
    STICKERS,
    EXTRA_BOSSES,
    TIER2_VOUCHERS,
    LEGENDARY_JOKERS,
    ENDLESS_BASE,
    PACK_TIERS,
    CHALLENGES,
    CHALLENGE_MAP
  });
})();
