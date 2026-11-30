(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_NAMES = { S: '黑桃', H: '红桃', D: '方片', C: '梅花' };
  const SUIT_SYMBOLS = { S: '♠', H: '♥', D: '♦', C: '♣' };

  const HANDS = {
    HIGH:           { id: 'HIGH',           name: '高牌',   chips: 5,   mult: 1, upChips: 10, upMult: 1, planet: '冥王星' },
    PAIR:           { id: 'PAIR',           name: '对子',   chips: 10,  mult: 2, upChips: 15, upMult: 1, planet: '水星' },
    TWO_PAIR:       { id: 'TWO_PAIR',       name: '两对',   chips: 20,  mult: 2, upChips: 20, upMult: 1, planet: '天王星' },
    THREE:          { id: 'THREE',          name: '三条',   chips: 30,  mult: 3, upChips: 20, upMult: 2, planet: '金星' },
    STRAIGHT:       { id: 'STRAIGHT',       name: '顺子',   chips: 30,  mult: 4, upChips: 30, upMult: 3, planet: '土星' },
    FLUSH:          { id: 'FLUSH',          name: '同花',   chips: 35,  mult: 4, upChips: 15, upMult: 2, planet: '木星' },
    FULL_HOUSE:     { id: 'FULL_HOUSE',     name: '葫芦',   chips: 40,  mult: 4, upChips: 25, upMult: 2, planet: '地球' },
    FOUR:           { id: 'FOUR',           name: '四条',   chips: 60,  mult: 7, upChips: 30, upMult: 3, planet: '火星' },
    STRAIGHT_FLUSH: { id: 'STRAIGHT_FLUSH', name: '同花顺', chips: 100, mult: 8, upChips: 40, upMult: 4, planet: '海王星' }
  };

  const HAND_ORDER = [
    'STRAIGHT_FLUSH',
    'FOUR',
    'FULL_HOUSE',
    'FLUSH',
    'STRAIGHT',
    'THREE',
    'TWO_PAIR',
    'PAIR',
    'HIGH'
  ];

  const PLANETS = HAND_ORDER.map((handId) => ({
    id: 'planet_' + handId,
    handId,
    name: HANDS[handId].planet,
    desc: HANDS[handId].name + '等级+1 (+' + HANDS[handId].upChips + '筹码, +' + HANDS[handId].upMult + '倍率)',
    cost: 3
  }));

  const EVEN_RANKS = new Set([2, 4, 6, 8, 10]);
  const ODD_RANKS = new Set([14, 3, 5, 7, 9]);
  const FIB_RANKS = new Set([14, 2, 3, 5, 8]);
  const FACE_RANKS = new Set([11, 12, 13]);

  function rankLabel(rank) {
    if (rank === 14) return 'A';
    if (rank === 13) return 'K';
    if (rank === 12) return 'Q';
    if (rank === 11) return 'J';
    return String(rank);
  }

  function cardChips(rank) {
    if (rank === 14) return 11;
    if (rank >= 10) return 10;
    return rank;
  }

  function cardHasSuit(card, suit) {
    if (!card || card.enhancement === 'stone') return false;
    return card.enhancement === 'wild' || card.suit === suit;
  }

  function isRankCard(card) {
    return !!card && card.enhancement !== 'stone';
  }

  const JOKERS = [
    {
      id: 'joker',
      name: '小丑',
      short: '小丑',
      desc: '+4 倍率',
      rarity: 'common',
      cost: 2,
      onHand() { return { mult: 4 }; }
    },
    {
      id: 'greedy',
      name: '贪婪小丑',
      short: '贪婪',
      desc: '每张计分方片牌 +3 倍率',
      rarity: 'common',
      cost: 5,
      onCard(ctx, card) { return cardHasSuit(card, 'D') ? { mult: 3 } : null; }
    },
    {
      id: 'lusty',
      name: '色欲小丑',
      short: '色欲',
      desc: '每张计分红桃牌 +3 倍率',
      rarity: 'common',
      cost: 5,
      onCard(ctx, card) { return cardHasSuit(card, 'H') ? { mult: 3 } : null; }
    },
    {
      id: 'wrathful',
      name: '暴怒小丑',
      short: '暴怒',
      desc: '每张计分黑桃牌 +3 倍率',
      rarity: 'common',
      cost: 5,
      onCard(ctx, card) { return cardHasSuit(card, 'S') ? { mult: 3 } : null; }
    },
    {
      id: 'gluttonous',
      name: '暴食小丑',
      short: '暴食',
      desc: '每张计分梅花牌 +3 倍率',
      rarity: 'common',
      cost: 5,
      onCard(ctx, card) { return cardHasSuit(card, 'C') ? { mult: 3 } : null; }
    },
    {
      id: 'jolly',
      name: '开心小丑',
      short: '开心',
      desc: '出牌包含对子时 +8 倍率',
      rarity: 'common',
      cost: 3,
      onHand(ctx) { return ctx.contains.has('pair') ? { mult: 8 } : null; }
    },
    {
      id: 'zany',
      name: '疯狂小丑',
      short: '疯狂',
      desc: '出牌包含三条时 +12 倍率',
      rarity: 'common',
      cost: 4,
      onHand(ctx) { return ctx.contains.has('three') ? { mult: 12 } : null; }
    },
    {
      id: 'mad',
      name: '癫狂小丑',
      short: '癫狂',
      desc: '出牌包含两对时 +10 倍率',
      rarity: 'common',
      cost: 4,
      onHand(ctx) { return ctx.contains.has('twoPair') ? { mult: 10 } : null; }
    },
    {
      id: 'crazy',
      name: '狂野小丑',
      short: '狂野',
      desc: '出牌包含顺子时 +12 倍率',
      rarity: 'common',
      cost: 4,
      onHand(ctx) { return ctx.contains.has('straight') ? { mult: 12 } : null; }
    },
    {
      id: 'droll',
      name: '滑稽小丑',
      short: '滑稽',
      desc: '出牌包含同花时 +10 倍率',
      rarity: 'common',
      cost: 4,
      onHand(ctx) { return ctx.contains.has('flush') ? { mult: 10 } : null; }
    },
    {
      id: 'sly',
      name: '狡猾小丑',
      short: '狡猾',
      desc: '出牌包含对子时 +50 筹码',
      rarity: 'common',
      cost: 3,
      onHand(ctx) { return ctx.contains.has('pair') ? { chips: 50 } : null; }
    },
    {
      id: 'half',
      name: '半个小丑',
      short: '半个',
      desc: '出牌张数不超过3张时 +20 倍率',
      rarity: 'common',
      cost: 5,
      onHand(ctx) { return ctx.played.length <= 3 ? { mult: 20 } : null; }
    },
    {
      id: 'banner',
      name: '旗帜',
      short: '旗帜',
      desc: '每剩余1次弃牌 +30 筹码',
      rarity: 'common',
      cost: 5,
      onHand(ctx) { return ctx.discardsLeft > 0 ? { chips: ctx.discardsLeft * 30 } : null; }
    },
    {
      id: 'summit',
      name: '神秘之巅',
      short: '之巅',
      desc: '剩余弃牌为0时 +15 倍率',
      rarity: 'common',
      cost: 5,
      onHand(ctx) { return ctx.discardsLeft === 0 ? { mult: 15 } : null; }
    },
    {
      id: 'scary',
      name: '恐怖面孔',
      short: '恐怖',
      desc: '每张计分人头牌(J/Q/K) +30 筹码',
      rarity: 'common',
      cost: 4,
      onCard(ctx, card) { return isRankCard(card) && FACE_RANKS.has(card.rank) ? { chips: 30 } : null; }
    },
    {
      id: 'even',
      name: '偶数史蒂文',
      short: '偶数',
      desc: '每张计分偶数牌(2/4/6/8/10) +4 倍率',
      rarity: 'common',
      cost: 4,
      onCard(ctx, card) { return isRankCard(card) && EVEN_RANKS.has(card.rank) ? { mult: 4 } : null; }
    },
    {
      id: 'odd',
      name: '奇数托德',
      short: '奇数',
      desc: '每张计分奇数牌(A/3/5/7/9) +31 筹码',
      rarity: 'common',
      cost: 4,
      onCard(ctx, card) { return isRankCard(card) && ODD_RANKS.has(card.rank) ? { chips: 31 } : null; }
    },
    {
      id: 'scholar',
      name: '学者',
      short: '学者',
      desc: '每张计分 A +20 筹码和 +4 倍率',
      rarity: 'common',
      cost: 4,
      onCard(ctx, card) { return isRankCard(card) && card.rank === 14 ? { chips: 20, mult: 4 } : null; }
    },
    {
      id: 'fib',
      name: '斐波那契',
      short: '斐波',
      desc: '每张计分 A/2/3/5/8 +8 倍率',
      rarity: 'uncommon',
      cost: 8,
      onCard(ctx, card) { return isRankCard(card) && FIB_RANKS.has(card.rank) ? { mult: 8 } : null; }
    },
    {
      id: 'abstract',
      name: '抽象小丑',
      short: '抽象',
      desc: '每拥有1张小丑牌 +3 倍率',
      rarity: 'uncommon',
      cost: 4,
      onHand(ctx) { return ctx.jokers.length > 0 ? { mult: ctx.jokers.length * 3 } : null; }
    },
    {
      id: 'bull',
      name: '斗牛',
      short: '斗牛',
      desc: '每拥有 $1 +2 筹码',
      rarity: 'uncommon',
      cost: 6,
      onHand(ctx) { return ctx.money > 0 ? { chips: ctx.money * 2 } : null; }
    },
    {
      id: 'blue',
      name: '蓝色小丑',
      short: '蓝色',
      desc: '牌库每剩1张牌 +2 筹码',
      rarity: 'common',
      cost: 5,
      onHand(ctx) { return ctx.deckCount > 0 ? { chips: ctx.deckCount * 2 } : null; }
    },
    {
      id: 'photo',
      name: '照片',
      short: '照片',
      desc: '第一张计分的人头牌 ×2 倍率',
      rarity: 'common',
      cost: 5,
      onCard(ctx, card) {
        return card.id === ctx.firstFaceId ? { xmult: 2 } : null;
      }
    },
    {
      id: 'duo',
      name: '二重奏',
      short: '二重',
      desc: '出牌包含对子时 ×2 倍率',
      rarity: 'rare',
      cost: 8,
      onHand(ctx) { return ctx.contains.has('pair') ? { xmult: 2 } : null; }
    },
    {
      id: 'tribe',
      name: '部落',
      short: '部落',
      desc: '出牌包含同花时 ×2 倍率',
      rarity: 'rare',
      cost: 8,
      onHand(ctx) { return ctx.contains.has('flush') ? { xmult: 2 } : null; }
    },
    {
      id: 'cavendish',
      name: '卡文迪许',
      short: '香蕉',
      desc: '×3 倍率',
      rarity: 'rare',
      cost: 8,
      onHand() { return { xmult: 3 }; }
    }
  ];

  const JOKER_MAP = {};
  JOKERS.forEach((j) => { JOKER_MAP[j.id] = j; });

  const RARITY_INFO = {
    common: { name: '普通', color: '#8d99ae', weight: 70 },
    uncommon: { name: '罕见', color: '#2ec4b6', weight: 25 },
    rare: { name: '稀有', color: '#e63946', weight: 5 }
  };

  const ANTE_BASE = [300, 800, 2000, 5000, 11000, 20000, 35000, 50000];

  function getAnteBase(ante) {
    if (ante <= ANTE_BASE.length) return ANTE_BASE[ante - 1];
    let v = ANTE_BASE[ANTE_BASE.length - 1];
    for (let i = ANTE_BASE.length; i < ante; i++) {
      v = Math.round((v * 1.6) / 100) * 100;
    }
    return v;
  }

  const BOSSES = [
    { id: 'heart_wall',   name: '心之墙',   desc: '所有红桃牌被削弱',     debuffSuit: 'H', mult: 2 },
    { id: 'club_lock',    name: '梅花之锁', desc: '所有梅花牌被削弱',     debuffSuit: 'C', mult: 2 },
    { id: 'spade_lock',   name: '黑桃之锁', desc: '所有黑桃牌被削弱',     debuffSuit: 'S', mult: 2 },
    { id: 'diamond_win',  name: '方片之窗', desc: '所有方片牌被削弱',     debuffSuit: 'D', mult: 2 },
    { id: 'needle',       name: '针',       desc: '本回合只有1次出牌机会', hands: 1, mult: 1 },
    { id: 'water',        name: '水',       desc: '本回合0次弃牌机会',     discards: 0, mult: 2 },
    { id: 'wall',         name: '墙',       desc: '超大目标分数 (×4)',    mult: 4 },
    { id: 'psychic',      name: '通灵',     desc: '必须正好打出5张牌',     exactFive: true, mult: 2 },
    { id: 'flint',        name: '燧石',     desc: '基础筹码与倍率减半',   halveBase: true, mult: 2 },
    { id: 'manacle',      name: '镣铐',     desc: '手牌上限 -1',          handDelta: -1, mult: 2 }
  ];

  const BOSS_MAP = {};
  BOSSES.forEach((b) => { BOSS_MAP[b.id] = b; });

  PJ.DATA = {
    SUITS,
    SUIT_NAMES,
    SUIT_SYMBOLS,
    HANDS,
    HAND_ORDER,
    PLANETS,
    EVEN_RANKS,
    ODD_RANKS,
    FIB_RANKS,
    FACE_RANKS,
    rankLabel,
    cardChips,
    JOKERS,
    JOKER_MAP,
    RARITY_INFO,
    ANTE_BASE,
    getAnteBase,
    BOSSES,
    BOSS_MAP
  };
})();
