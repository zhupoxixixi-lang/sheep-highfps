(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});
  const D = PJ.DATA;
  if (!D) return;

  // 1. Secret Hands (3) + Secret Planets (3)
  const SECRET_HANDS = ['FLUSH_FIVE', 'FLUSH_HOUSE', 'FIVE_OF_A_KIND'];
  const SECRET_HAND_DEFS = {
    FIVE_OF_A_KIND: {
      id: 'FIVE_OF_A_KIND',
      name: '五条',
      chips: 120,
      mult: 12,
      upChips: 35,
      upMult: 3,
      planet: '星球X',
      secret: true
    },
    FLUSH_HOUSE: {
      id: 'FLUSH_HOUSE',
      name: '同花葫芦',
      chips: 140,
      mult: 14,
      upChips: 40,
      upMult: 4,
      planet: '谷神星',
      secret: true
    },
    FLUSH_FIVE: {
      id: 'FLUSH_FIVE',
      name: '同花五条',
      chips: 160,
      mult: 16,
      upChips: 50,
      upMult: 3,
      planet: '阋神星',
      secret: true
    }
  };

  Object.keys(SECRET_HAND_DEFS).forEach((k) => {
    D.HANDS[k] = SECRET_HAND_DEFS[k];
  });

  const ALL_HAND_ORDER = SECRET_HANDS.concat(D.HAND_ORDER);
  const SECRET_PLANETS = SECRET_HANDS.map((handId) => ({
    id: 'planet_' + handId,
    kind: 'planet',
    handId,
    name: D.HANDS[handId].planet,
    short: D.HANDS[handId].planet,
    desc: D.HANDS[handId].name + '等级+1 (+' + D.HANDS[handId].upChips + '筹码, +' + D.HANDS[handId].upMult + '倍率)',
    cost: 3,
    secret: true
  }));

  // Normalize existing base planets with kind/short
  D.PLANETS.forEach((p) => {
    p.kind = 'planet';
    p.short = p.name;
  });

  const ALL_PLANETS = D.PLANETS.concat(SECRET_PLANETS);
  const PLANET_MAP = {};
  ALL_PLANETS.forEach((p) => {
    PLANET_MAP[p.id] = p;
    PLANET_MAP[p.handId] = p;
  });

  // 2. Enhancements (8)
  const ENHANCEMENTS = {
    bonus: { id: 'bonus', name: '奖励牌', short: '奖励', desc: '计分时 +30 筹码', color: '#38bdf8' },
    mult:  { id: 'mult',  name: '倍率牌', short: '倍率', desc: '计分时 +4 倍率', color: '#fb7185' },
    wild:  { id: 'wild',  name: '万能牌', short: '万能', desc: '视为任意花色', color: '#facc15' },
    glass: { id: 'glass', name: '玻璃牌', short: '玻璃', desc: '计分 ×2 倍率，1/4 概率碎裂', color: '#bae6fd' },
    steel: { id: 'steel', name: '钢铁牌', short: '钢铁', desc: '留在手牌中时 ×1.5 倍率', color: '#cbd5e1' },
    stone: { id: 'stone', name: '石头牌', short: '石头', desc: '恒计分 +50 筹码，无点数花色', color: '#94a3b8' },
    gold:  { id: 'gold',  name: '黄金牌', short: '黄金', desc: '过关时留在手牌获得 $3', color: '#ffd166' },
    lucky: { id: 'lucky', name: '幸运牌', short: '幸运', desc: '1/5 概率 +20 倍，1/15 概率 +$20', color: '#4ade80' }
  };
  const ENHANCEMENT_LIST = Object.keys(ENHANCEMENTS);

  // 3. Editions (4)
  const EDITIONS = {
    foil:     { id: 'foil',     name: '闪箔', desc: '+50 筹码', color: '#7dd3fc', extraCost: 2 },
    holo:     { id: 'holo',     name: '全息', desc: '+10 倍率', color: '#c084fc', extraCost: 3 },
    poly:     { id: 'poly',     name: '多彩', desc: '×1.5 倍率', color: '#fb7185', extraCost: 5 },
    negative: { id: 'negative', name: '负片', desc: '小丑槽位上限 +1', color: '#a855f7', extraCost: 5, jokerOnly: true }
  };

  // 4. Seals (4)
  const SEALS = {
    red:    { id: 'red',    name: '红封', desc: '额外重新触发 1 次', color: '#ef4444' },
    blue:   { id: 'blue',   name: '蓝封', desc: '过关留手产该牌型星球', color: '#38bdf8' },
    gold:   { id: 'gold',   name: '金封', desc: '计分时获得 $3', color: '#ffd166' },
    purple: { id: 'purple', name: '紫封', desc: '弃牌时生成随机塔罗', color: '#a855f7' }
  };
  const SEAL_LIST = Object.keys(SEALS);

  function fmtX(v) {
    return '×' + (Math.round(v * 100) / 100);
  }

  // 5. 30 New Building Jokers (Total 26 + 30 = 56)
  const EXTRA_JOKERS = [
    // --- Retrigger (4) ---
    {
      id: 'hanging_chad',
      name: '悬挂票',
      short: '悬挂票',
      desc: '第一张计分牌额外重新触发 2 次',
      rarity: 'common',
      cost: 4,
      retriggerCard(ctx, card, cardIdx) {
        return cardIdx === 0 ? 2 : 0;
      }
    },
    {
      id: 'sock_buskin',
      name: '喜与悲',
      short: '喜与悲',
      desc: '所有计分人头牌额外重新触发 1 次',
      rarity: 'uncommon',
      cost: 6,
      retriggerCard(ctx, card) {
        return ctx.isFace(card) ? 1 : 0;
      }
    },
    {
      id: 'hack',
      name: '黑客',
      short: '黑客',
      desc: '所有计分 2/3/4/5 额外重新触发 1 次',
      rarity: 'uncommon',
      cost: 6,
      retriggerCard(ctx, card) {
        return card.enhancement !== 'stone' && card.rank >= 2 && card.rank <= 5 ? 1 : 0;
      }
    },
    {
      id: 'mime',
      name: '哑剧',
      short: '哑剧',
      desc: '留在手牌中的所有效果重新触发 1 次',
      rarity: 'uncommon',
      cost: 5,
      retriggerHeld() {
        return 1;
      }
    },

    // --- Copy & Rule-Bending (6) ---
    {
      id: 'blueprint',
      name: '蓝图',
      short: '蓝图',
      desc: '复制右侧紧邻小丑牌的效果',
      rarity: 'rare',
      cost: 10,
      copyMode: 'right'
    },
    {
      id: 'brainstorm',
      name: '头脑风暴',
      short: '脑暴',
      desc: '复制最左侧小丑牌的效果',
      rarity: 'rare',
      cost: 10,
      copyMode: 'first'
    },
    {
      id: 'dna',
      name: 'DNA',
      short: 'DNA',
      desc: '每回合首次出牌仅 1 张时，永久复制并加入手牌',
      rarity: 'rare',
      cost: 8,
      onFirstSinglePlay: true
    },
    {
      id: 'four_fingers',
      name: '四指',
      short: '四指',
      desc: '同花与顺子仅需 4 张牌即可成立',
      rarity: 'uncommon',
      cost: 7,
      rule: 'fourFingers'
    },
    {
      id: 'shortcut',
      name: '捷径',
      short: '捷径',
      desc: '顺子允许相邻牌点数间隔 1 (如 Q-10-8-7-5)',
      rarity: 'uncommon',
      cost: 7,
      rule: 'shortcut'
    },
    {
      id: 'splash',
      name: '飞溅',
      short: '飞溅',
      desc: '打出的每一张牌均参与计分',
      rarity: 'common',
      cost: 3,
      rule: 'splash'
    },

    // --- Scaling +Mult / +Chips / xMult (11) ---
    {
      id: 'green_joker',
      name: '绿小丑',
      short: '绿小丑',
      desc: '每次出牌 +1 倍率，每次弃牌 -1 倍率',
      rarity: 'common',
      cost: 4,
      initState() { return { mult: 0 }; },
      liveLabel(jk) { return '+' + ((jk.state && jk.state.mult) || 0) + '倍'; },
      onBeforeScore(ctx, jk) {
        jk.state.mult = (jk.state.mult || 0) + 1;
        return { text: '成长 +1倍', color: '#4ade80' };
      },
      onHand(ctx, jk) {
        const m = (jk.state && jk.state.mult) || 0;
        return m > 0 ? { mult: m } : null;
      }
    },
    {
      id: 'ride_bus',
      name: '巴士之旅',
      short: '巴士',
      desc: '连续打出不含计分人头牌的手牌 +1 倍率，否则清零',
      rarity: 'common',
      cost: 6,
      initState() { return { mult: 0 }; },
      liveLabel(jk) { return '+' + ((jk.state && jk.state.mult) || 0) + '倍'; },
      onBeforeScore(ctx, jk) {
        const hasFace = ctx.scoring.some((c) => !ctx.isDebuffed(c) && ctx.isFace(c));
        if (hasFace) {
          const had = (jk.state && jk.state.mult) || 0;
          jk.state.mult = 0;
          return had > 0 ? { text: '已重置!', color: '#ef4444' } : null;
        }
        jk.state.mult = (jk.state.mult || 0) + 1;
        return { text: '巴士 +1倍', color: '#ffd166' };
      },
      onHand(ctx, jk) {
        const m = (jk.state && jk.state.mult) || 0;
        return m > 0 ? { mult: m } : null;
      }
    },
    {
      id: 'runner',
      name: '奔跑者',
      short: '奔跑者',
      desc: '出牌包含顺子时永久 +15 筹码',
      rarity: 'common',
      cost: 5,
      initState() { return { chips: 0 }; },
      liveLabel(jk) { return '+' + ((jk.state && jk.state.chips) || 0) + '筹'; },
      onBeforeScore(ctx, jk) {
        if (!ctx.contains.has('straight')) return null;
        jk.state.chips = (jk.state.chips || 0) + 15;
        return { text: '永久+15筹', color: '#38bdf8' };
      },
      onHand(ctx, jk) {
        const ch = (jk.state && jk.state.chips) || 0;
        return ch > 0 ? { chips: ch } : null;
      }
    },
    {
      id: 'square',
      name: '方形小丑',
      short: '方形',
      desc: '正好打出 4 张牌时永久 +4 筹码',
      rarity: 'common',
      cost: 4,
      initState() { return { chips: 0 }; },
      liveLabel(jk) { return '+' + ((jk.state && jk.state.chips) || 0) + '筹'; },
      onBeforeScore(ctx, jk) {
        if (ctx.played.length !== 4) return null;
        jk.state.chips = (jk.state.chips || 0) + 4;
        return { text: '永久+4筹', color: '#38bdf8' };
      },
      onHand(ctx, jk) {
        const ch = (jk.state && jk.state.chips) || 0;
        return ch > 0 ? { chips: ch } : null;
      }
    },
    {
      id: 'trousers',
      name: '备用长裤',
      short: '长裤',
      desc: '出牌包含两对时永久 +2 倍率',
      rarity: 'uncommon',
      cost: 6,
      initState() { return { mult: 0 }; },
      liveLabel(jk) { return '+' + ((jk.state && jk.state.mult) || 0) + '倍'; },
      onBeforeScore(ctx, jk) {
        if (!ctx.contains.has('twoPair')) return null;
        jk.state.mult = (jk.state.mult || 0) + 2;
        return { text: '永久+2倍', color: '#fb7185' };
      },
      onHand(ctx, jk) {
        const m = (jk.state && jk.state.mult) || 0;
        return m > 0 ? { mult: m } : null;
      }
    },
    {
      id: 'supernova',
      name: '超新星',
      short: '超新星',
      desc: '增加本局打出当前牌型总次数的倍率',
      rarity: 'common',
      cost: 5,
      onHand(ctx) {
        const cnt = ctx.handPlayCount || 0;
        return cnt > 0 ? { mult: cnt } : null;
      }
    },
    {
      id: 'constellation',
      name: '星座',
      short: '星座',
      desc: '每使用 1 张星球牌永久获得 +0.1× 倍率',
      rarity: 'uncommon',
      cost: 6,
      initState() { return { xmult: 1 }; },
      liveLabel(jk) { return fmtX((jk.state && jk.state.xmult) || 1); },
      onHand(ctx, jk) {
        const xm = Math.round(((jk.state && jk.state.xmult) || 1) * 100) / 100;
        return xm > 1 ? { xmult: xm } : null;
      }
    },
    {
      id: 'hologram',
      name: '全息图',
      short: '全息图',
      desc: '每向牌组加入 1 张牌永久获得 +0.25× 倍率',
      rarity: 'uncommon',
      cost: 7,
      initState() { return { xmult: 1 }; },
      liveLabel(jk) { return fmtX((jk.state && jk.state.xmult) || 1); },
      onHand(ctx, jk) {
        const xm = Math.round(((jk.state && jk.state.xmult) || 1) * 100) / 100;
        return xm > 1 ? { xmult: xm } : null;
      }
    },
    {
      id: 'vampire',
      name: '吸血鬼',
      short: '吸血鬼',
      desc: '吸取计分牌增强效果，每张永久 +0.1× 倍率',
      rarity: 'uncommon',
      cost: 7,
      initState() { return { xmult: 1 }; },
      liveLabel(jk) { return fmtX((jk.state && jk.state.xmult) || 1); },
      onBeforeScore(ctx, jk) {
        let eaten = 0;
        for (let i = 0; i < ctx.scoring.length; i++) {
          const c = ctx.scoring[i];
          if (!ctx.isDebuffed(c) && c.enhancement) {
            c.enhancement = null;
            ctx.strippedCardIds.push(c.id);
            eaten++;
          }
        }
        if (eaten > 0) {
          jk.state.xmult = Math.round((((jk.state && jk.state.xmult) || 1) + eaten * 0.1) * 100) / 100;
          return { text: '吸取 ' + fmtX(jk.state.xmult), color: '#c084fc' };
        }
        return null;
      },
      onHand(ctx, jk) {
        const xm = Math.round(((jk.state && jk.state.xmult) || 1) * 100) / 100;
        return xm > 1 ? { xmult: xm } : null;
      }
    },
    {
      id: 'steel_joker',
      name: '钢铁小丑',
      short: '钢铁',
      desc: '完整牌组每有 1 张钢铁牌 +0.2× 倍率',
      rarity: 'uncommon',
      cost: 7,
      liveLabel(jk, game) {
        const n = game && game.masterDeck ? game.masterDeck.filter((c) => c.enhancement === 'steel').length : 0;
        return fmtX(1 + n * 0.2);
      },
      onHand(ctx) {
        const xm = Math.round((1 + (ctx.steelCount || 0) * 0.2) * 100) / 100;
        return xm > 1 ? { xmult: xm } : null;
      }
    },
    {
      id: 'glass_joker',
      name: '玻璃小丑',
      short: '玻璃',
      desc: '本局每碎裂 1 张玻璃牌 +0.75× 倍率',
      rarity: 'uncommon',
      cost: 6,
      liveLabel(jk, game) {
        const n = (game && game.glassBrokenCount) || 0;
        return fmtX(1 + n * 0.75);
      },
      onHand(ctx) {
        const xm = Math.round((1 + (ctx.glassBrokenCount || 0) * 0.75) * 100) / 100;
        return xm > 1 ? { xmult: xm } : null;
      }
    },

    // --- Held-in-Hand & Card Growth (4) ---
    {
      id: 'baron',
      name: '男爵',
      short: '男爵',
      desc: '留在手牌中的每张 K 提供 ×1.5 倍率',
      rarity: 'rare',
      cost: 8,
      onHeldCard(ctx, card) {
        return card.enhancement !== 'stone' && card.rank === 13 ? { xmult: 1.5 } : null;
      }
    },
    {
      id: 'shoot_moon',
      name: '射月',
      short: '射月',
      desc: '留在手牌中的每张 Q 提供 +13 倍率',
      rarity: 'common',
      cost: 5,
      onHeldCard(ctx, card) {
        return card.enhancement !== 'stone' && card.rank === 12 ? { mult: 13 } : null;
      }
    },
    {
      id: 'raised_fist',
      name: '举拳',
      short: '举拳',
      desc: '留在手牌中点数最低的牌提供其点数 ×2 倍率',
      rarity: 'common',
      cost: 5,
      onHeldCard(ctx, card) {
        if (card.id !== ctx.lowestHeldId) return null;
        return { mult: D.cardChips(card.rank) * 2 };
      }
    },
    {
      id: 'hiker',
      name: '徒步者',
      short: '徒步者',
      desc: '每张计分牌永久获得 +5 额外筹码',
      rarity: 'uncommon',
      cost: 5,
      onCard(ctx, card) {
        card.extraChips = (card.extraChips || 0) + 5;
        ctx.hikerUpgrades.push({ cardId: card.id, masterId: card.masterId, add: 5 });
        return { note: '永久+5筹', color: '#38bdf8' };
      }
    },

    // --- Economy & Utility (5) ---
    {
      id: 'golden',
      name: '黄金小丑',
      short: '黄金',
      desc: '每回合过关额外获得 $4',
      rarity: 'common',
      cost: 6,
      roundEndMoney: 4
    },
    {
      id: 'trading_card',
      name: '交易卡',
      short: '交易卡',
      desc: '首次弃牌仅 1 张时，销毁该牌并得 $3',
      rarity: 'uncommon',
      cost: 6,
      onFirstSingleDiscard: true
    },
    {
      id: 'egg',
      name: '鸡蛋',
      short: '鸡蛋',
      desc: '每回合过关售价永久 +$3',
      rarity: 'common',
      cost: 4,
      roundEndSellBonus: 3,
      liveLabel(jk) { return '卖$' + (Math.max(1, Math.floor(4 / 2)) + (jk.sellBonus || 0)); }
    },
    {
      id: 'swashbuckler',
      name: '侠客',
      short: '侠客',
      desc: '其余所有小丑售价总和转为 +倍率',
      rarity: 'common',
      cost: 4,
      liveLabel(jk, game) {
        if (!game || !game.jokers) return '+0倍';
        let sum = 0;
        for (let i = 0; i < game.jokers.length; i++) {
          const o = game.jokers[i];
          if (o === jk) continue;
          const d = D.JOKER_MAP[o.id];
          sum += Math.max(1, Math.floor((d ? d.cost : 2) / 2)) + (o.sellBonus || 0);
        }
        return '+' + sum + '倍';
      },
      onHand(ctx, jk, idx) {
        let sum = 0;
        for (let i = 0; i < ctx.rawJokers.length; i++) {
          if (i === idx) continue;
          const o = ctx.rawJokers[i];
          const d = D.JOKER_MAP[o.id];
          sum += Math.max(1, Math.floor((d ? d.cost : 2) / 2)) + (o.sellBonus || 0);
        }
        return sum > 0 ? { mult: sum } : null;
      }
    },
    {
      id: 'burnt',
      name: '焦糊小丑',
      short: '焦糊',
      desc: '每回合首次弃牌直接升级被弃牌型 +1 级',
      rarity: 'rare',
      cost: 8,
      onFirstDiscardUpgrade: true
    }
  ];

  EXTRA_JOKERS.forEach((j) => {
    D.JOKERS.push(j);
    D.JOKER_MAP[j.id] = j;
  });

  // 6. 18 Tarot Cards
  const TAROTS = [
    { id: 'magician',   kind: 'tarot', name: '魔术师',   short: '魔术师', desc: '选 1-2 张牌变为幸运牌',             cost: 3, targetType: 'cards', minSel: 1, maxSel: 2, enhance: 'lucky' },
    { id: 'empress',    kind: 'tarot', name: '皇后',     short: '皇后',   desc: '选 1-2 张牌变为倍率牌 (+4倍)',      cost: 3, targetType: 'cards', minSel: 1, maxSel: 2, enhance: 'mult' },
    { id: 'hierophant', kind: 'tarot', name: '教皇',     short: '教皇',   desc: '选 1-2 张牌变为奖励牌 (+30筹)',     cost: 3, targetType: 'cards', minSel: 1, maxSel: 2, enhance: 'bonus' },
    { id: 'lovers',     kind: 'tarot', name: '恋人',     short: '恋人',   desc: '选 1 张牌变为万能牌 (任意花色)',     cost: 3, targetType: 'cards', minSel: 1, maxSel: 1, enhance: 'wild' },
    { id: 'chariot',    kind: 'tarot', name: '战车',     short: '战车',   desc: '选 1 张牌变为钢铁牌 (留手×1.5)',    cost: 3, targetType: 'cards', minSel: 1, maxSel: 1, enhance: 'steel' },
    { id: 'justice',    kind: 'tarot', name: '正义',     short: '正义',   desc: '选 1 张牌变为玻璃牌 (×2 易碎)',     cost: 3, targetType: 'cards', minSel: 1, maxSel: 1, enhance: 'glass' },
    { id: 'devil',      kind: 'tarot', name: '恶魔',     short: '恶魔',   desc: '选 1 张牌变为黄金牌 (留手+$3)',     cost: 3, targetType: 'cards', minSel: 1, maxSel: 1, enhance: 'gold' },
    { id: 'tower',      kind: 'tarot', name: '高塔',     short: '高塔',   desc: '选 1 张牌变为石头牌 (+50筹)',       cost: 3, targetType: 'cards', minSel: 1, maxSel: 1, enhance: 'stone' },
    { id: 'strength',   kind: 'tarot', name: '力量',     short: '力量',   desc: '选 1-2 张牌点数 +1 (K→A)',          cost: 3, targetType: 'cards', minSel: 1, maxSel: 2, action: 'rankUp' },
    { id: 'hanged_man', kind: 'tarot', name: '倒吊人',   short: '倒吊人', desc: '永久销毁选中的 1-2 张牌',           cost: 3, targetType: 'cards', minSel: 1, maxSel: 2, action: 'destroy' },
    { id: 'death',      kind: 'tarot', name: '死神',     short: '死神',   desc: '选 2 张牌，左牌完全复制为右牌',      cost: 3, targetType: 'cards', minSel: 2, maxSel: 2, action: 'death' },
    { id: 'star',       kind: 'tarot', name: '星星',     short: '星星',   desc: '选 1-3 张牌转为方片 ♦',             cost: 3, targetType: 'cards', minSel: 1, maxSel: 3, setSuit: 'D' },
    { id: 'moon',       kind: 'tarot', name: '月亮',     short: '月亮',   desc: '选 1-3 张牌转为梅花 ♣',             cost: 3, targetType: 'cards', minSel: 1, maxSel: 3, setSuit: 'C' },
    { id: 'sun',        kind: 'tarot', name: '太阳',     short: '太阳',   desc: '选 1-3 张牌转为红桃 ♥',             cost: 3, targetType: 'cards', minSel: 1, maxSel: 3, setSuit: 'H' },
    { id: 'world',      kind: 'tarot', name: '世界',     short: '世界',   desc: '选 1-3 张牌转为黑桃 ♠',             cost: 3, targetType: 'cards', minSel: 1, maxSel: 3, setSuit: 'S' },
    { id: 'hermit',     kind: 'tarot', name: '隐者',     short: '隐者',   desc: '当前金钱翻倍 (最多 +$20)',          cost: 3, targetType: 'none',  action: 'hermit' },
    { id: 'temperance', kind: 'tarot', name: '节制',     short: '节制',   desc: '获得全部小丑总售价 (最多 +$50)',    cost: 3, targetType: 'none',  action: 'temperance' },
    { id: 'wheel',      kind: 'tarot', name: '命运之轮', short: '命轮',   desc: '1/4 概率为随机小丑赋予闪箔/全息/多彩', cost: 3, targetType: 'joker', action: 'wheel' }
  ];
  const TAROT_MAP = {};
  TAROTS.forEach((t) => { TAROT_MAP[t.id] = t; });

  // 7. 10 Spectral Cards
  const SPECTRALS = [
    { id: 'familiar',  kind: 'spectral', name: '亲信',     short: '亲信',   desc: '随机毁 1 张手牌，加 2 张增强人头牌', cost: 4, targetType: 'hand_any', action: 'familiar' },
    { id: 'grim',      kind: 'spectral', name: '严峻',     short: '严峻',   desc: '随机毁 1 张手牌，加 2 张增强 A',     cost: 4, targetType: 'hand_any', action: 'grim' },
    { id: 'aura',      kind: 'spectral', name: '灵气',     short: '灵气',   desc: '选 1 张牌赋予闪箔/全息/多彩版本',    cost: 4, targetType: 'cards', minSel: 1, maxSel: 1, action: 'aura' },
    { id: 'deja_vu',   kind: 'spectral', name: '似曾相识', short: '红封',   desc: '选 1 张牌贴上红封 (重触发+1)',       cost: 4, targetType: 'cards', minSel: 1, maxSel: 1, setSeal: 'red' },
    { id: 'trance',    kind: 'spectral', name: '恍惚',     short: '蓝封',   desc: '选 1 张牌贴上蓝封 (留手产星球)',     cost: 4, targetType: 'cards', minSel: 1, maxSel: 1, setSeal: 'blue' },
    { id: 'talisman',  kind: 'spectral', name: '护符',     short: '金封',   desc: '选 1 张牌贴上金封 (计分+$3)',        cost: 4, targetType: 'cards', minSel: 1, maxSel: 1, setSeal: 'gold' },
    { id: 'medium',    kind: 'spectral', name: '灵媒',     short: '紫封',   desc: '选 1 张牌贴上紫封 (弃牌产塔罗)',     cost: 4, targetType: 'cards', minSel: 1, maxSel: 1, setSeal: 'purple' },
    { id: 'cryptid',   kind: 'spectral', name: '神秘生物', short: '克隆',   desc: '选 1 张牌永久克隆 2 张加入牌组',     cost: 4, targetType: 'cards', minSel: 1, maxSel: 1, action: 'cryptid' },
    { id: 'ectoplasm', kind: 'spectral', name: '灵质',     short: '灵质',   desc: '随机小丑变负片 (+1槽)，手牌上限 -1', cost: 4, targetType: 'joker',    action: 'ectoplasm' },
    { id: 'immolate',  kind: 'spectral', name: '献祭',     short: '献祭',   desc: '随机毁 5 张手牌，立刻获得 $20',      cost: 4, targetType: 'hand_any', action: 'immolate' }
  ];
  const SPECTRAL_MAP = {};
  SPECTRALS.forEach((s) => { SPECTRAL_MAP[s.id] = s; });

  // 8. 5 Booster Packs
  const PACKS = [
    { id: 'arcana',    name: '秘术包',   short: '秘术包', desc: '3 选 1 塔罗牌立即使用',       cost: 4, choices: 3, picks: 1, needsHand: true,  color: '#a855f7' },
    { id: 'celestial', name: '天体包',   short: '天体包', desc: '3 选 1 星球牌立即升级',       cost: 4, choices: 3, picks: 1, needsHand: false, color: '#38bdf8' },
    { id: 'standard',  name: '标准牌包', short: '标准包', desc: '3 选 1 强化扑克永久入库',     cost: 4, choices: 3, picks: 1, needsHand: false, color: '#f97316' },
    { id: 'buffoon',   name: '小丑包',   short: '小丑包', desc: '3 选 1 小丑牌免费收入',       cost: 4, choices: 3, picks: 1, needsHand: false, color: '#ef4444' },
    { id: 'spectral',  name: '幻灵包',   short: '幻灵包', desc: '2 选 1 幻灵牌立即使用',       cost: 6, choices: 2, picks: 1, needsHand: true,  color: '#22d3ee' }
  ];
  const PACK_MAP = {};
  PACKS.forEach((p) => { PACK_MAP[p.id] = p; });

  // 9. 10 Ante Vouchers
  const VOUCHERS = [
    { id: 'grabber',        name: '抓手',       short: '抓手',   desc: '永久每回合出牌 +1',          cost: 10 },
    { id: 'wasteful',       name: '挥霍',       short: '挥霍',   desc: '永久每回合弃牌 +1',          cost: 10 },
    { id: 'paint_brush',    name: '画笔',       short: '画笔',   desc: '永久手牌上限 +1',            cost: 10 },
    { id: 'crystal_ball',   name: '水晶球',     short: '水晶球', desc: '消耗品槽位上限 +1 (2→3)',    cost: 10 },
    { id: 'overstock',      name: '库存过剩',   short: '库存+',  desc: '商店上层货位 +1 (2→3)',      cost: 10 },
    { id: 'clearance',      name: '清仓大甩卖', short: '75折',   desc: '商店全商品降价 25%',         cost: 10 },
    { id: 'reroll_surplus', name: '刷新盈余',   short: '刷新-',  desc: '商店基础刷新费 -$2',         cost: 10 },
    { id: 'seed_money',     name: '种子资金',   short: '利息+',  desc: '储蓄利息上限提升至 $10',     cost: 10 },
    { id: 'hone',           name: '磨砺',       short: '磨砺',   desc: '闪箔/全息/多彩出现率翻倍',    cost: 10 },
    { id: 'telescope',      name: '望远镜',     short: '望远镜', desc: '天体包必出最常用牌型星球',    cost: 10 }
  ];
  const VOUCHER_MAP = {};
  VOUCHERS.forEach((v) => { VOUCHER_MAP[v.id] = v; });

  // 10. 10 Skip Blind Tags
  const SKIP_TAGS = [
    { id: 'rare_tag',       name: '稀有标签', short: '稀有', desc: '下次商店免费出现 1 张稀有小丑',     color: '#ef4444', timing: 'shop' },
    { id: 'uncommon_tag',   name: '罕见标签', short: '罕见', desc: '下次商店免费出现 1 张罕见小丑',     color: '#10b981', timing: 'shop' },
    { id: 'foil_tag',       name: '闪箔标签', short: '闪箔', desc: '下次商店首张小丑免费且附带闪箔',    color: '#7dd3fc', timing: 'shop' },
    { id: 'holo_tag',       name: '全息标签', short: '全息', desc: '下次商店首张小丑免费且附带全息',    color: '#c084fc', timing: 'shop' },
    { id: 'poly_tag',       name: '多彩标签', short: '多彩', desc: '下次商店首张小丑免费且附带多彩',    color: '#fb7185', timing: 'shop' },
    { id: 'negative_tag',   name: '负片标签', short: '负片', desc: '下次商店首张小丑免费且附带负片',    color: '#a855f7', timing: 'shop' },
    { id: 'investment_tag', name: '投资标签', short: '投资', desc: '击败本底注 Boss 后额外获得 $25',    color: '#ffd166', timing: 'boss' },
    { id: 'economy_tag',    name: '经济标签', short: '翻倍', desc: '立刻将当前金钱翻倍 (最多 +$40)',    color: '#4ade80', timing: 'immediate' },
    { id: 'charm_tag',      name: '魅力标签', short: '秘术', desc: '立刻免费开启超大秘术包 (5 选 2)',   color: '#c084fc', timing: 'immediate' },
    { id: 'meteor_tag',     name: '流星标签', short: '天体', desc: '立刻免费开启天体包 (3 选 1)',       color: '#38bdf8', timing: 'immediate' }
  ];
  const SKIP_TAG_MAP = {};
  SKIP_TAGS.forEach((t) => { SKIP_TAG_MAP[t.id] = t; });

  Object.assign(D, {
    SECRET_HANDS,
    ALL_HAND_ORDER,
    SECRET_PLANETS,
    ALL_PLANETS,
    PLANET_MAP,
    ENHANCEMENTS,
    ENHANCEMENT_LIST,
    EDITIONS,
    SEALS,
    SEAL_LIST,
    TAROTS,
    TAROT_MAP,
    SPECTRALS,
    SPECTRAL_MAP,
    PACKS,
    PACK_MAP,
    VOUCHERS,
    VOUCHER_MAP,
    SKIP_TAGS,
    SKIP_TAG_MAP
  });
})();
