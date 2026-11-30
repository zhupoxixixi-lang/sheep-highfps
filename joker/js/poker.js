(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  function evaluateHand(cards) {
    const D = PJ.DATA;
    if (!cards || cards.length === 0) {
      return { type: 'HIGH', scoring: [], contains: new Set() };
    }

    const n = cards.length;
    const rankMap = new Map();
    for (let i = 0; i < n; i++) {
      const r = cards[i].rank;
      if (!rankMap.has(r)) rankMap.set(r, []);
      rankMap.get(r).push(cards[i]);
    }

    const isFlush = n === 5 && cards.every((c) => c.suit === cards[0].suit);
    let isStraight = false;
    if (n === 5 && rankMap.size === 5) {
      const ranks = Array.from(rankMap.keys()).sort((a, b) => a - b);
      if (ranks[4] - ranks[0] === 4) {
        isStraight = true;
      } else if (
        ranks[0] === 2 &&
        ranks[1] === 3 &&
        ranks[2] === 4 &&
        ranks[3] === 5 &&
        ranks[4] === 14
      ) {
        isStraight = true;
      }
    }

    const groups = Array.from(rankMap.entries()).sort((a, b) => {
      if (b[1].length !== a[1].length) return b[1].length - a[1].length;
      return b[0] - a[0];
    });

    const contains = new Set();
    let pairCount = 0;
    let hasThree = false;
    for (let i = 0; i < groups.length; i++) {
      const len = groups[i][1].length;
      if (len >= 2) pairCount++;
      if (len >= 3) hasThree = true;
    }
    if (pairCount >= 1) contains.add('pair');
    if (pairCount >= 2) contains.add('twoPair');
    if (hasThree) contains.add('three');
    if (isStraight) contains.add('straight');
    if (isFlush) contains.add('flush');

    let type = 'HIGH';
    let scoringSet = null;

    if (isFlush && isStraight) {
      type = 'STRAIGHT_FLUSH';
      scoringSet = new Set(cards);
    } else if (groups[0][1].length === 4) {
      type = 'FOUR';
      scoringSet = new Set(groups[0][1]);
    } else if (groups[0][1].length === 3 && groups.length >= 2 && groups[1][1].length >= 2) {
      type = 'FULL_HOUSE';
      scoringSet = new Set(groups[0][1].concat(groups[1][1]));
    } else if (isFlush) {
      type = 'FLUSH';
      scoringSet = new Set(cards);
    } else if (isStraight) {
      type = 'STRAIGHT';
      scoringSet = new Set(cards);
    } else if (groups[0][1].length === 3) {
      type = 'THREE';
      scoringSet = new Set(groups[0][1]);
    } else if (groups[0][1].length === 2 && groups.length >= 2 && groups[1][1].length === 2) {
      type = 'TWO_PAIR';
      scoringSet = new Set(groups[0][1].concat(groups[1][1]));
    } else if (groups[0][1].length === 2) {
      type = 'PAIR';
      scoringSet = new Set(groups[0][1]);
    } else {
      type = 'HIGH';
      let best = cards[0];
      for (let i = 1; i < n; i++) {
        if (cards[i].rank > best.rank) best = cards[i];
      }
      scoringSet = new Set([best]);
    }

    const scoring = cards.filter((c) => scoringSet.has(c));
    return { type, scoring, contains, name: D.HANDS[type].name };
  }

  function isCardDebuffed(card, boss) {
    if (!boss) return false;
    return !!(boss.debuffSuit && card.suit === boss.debuffSuit);
  }

  function resolveJokerList(jokers) {
    const D = PJ.DATA;
    return (jokers || []).map((j) => (typeof j === 'string' ? D.JOKER_MAP[j] : D.JOKER_MAP[j.id] || j)).filter(Boolean);
  }

  function computeScore(played, jokers, st) {
    const D = PJ.DATA;
    const state = st || {};
    const levels = state.levels || {};
    const boss = state.boss || null;
    const discardsLeft = state.discardsLeft !== undefined ? state.discardsLeft : 0;
    const money = state.money !== undefined ? state.money : 0;
    const deckCount = state.deckCount !== undefined ? state.deckCount : 0;

    const evalRes = evaluateHand(played);
    const handDef = D.HANDS[evalRes.type];
    const level = Math.max(1, levels[evalRes.type] || 1);

    let chips = handDef.chips + (level - 1) * handDef.upChips;
    let mult = handDef.mult + (level - 1) * handDef.upMult;

    if (boss && boss.halveBase) {
      chips = Math.max(1, Math.floor(chips / 2));
      mult = Math.max(1, Math.floor(mult / 2));
    }

    const jokerObjs = resolveJokerList(jokers);
    const scoringIds = new Set(evalRes.scoring.map((c) => c.id));
    const events = [];

    events.push({
      kind: 'base',
      text: handDef.name + ' Lv.' + level,
      color: '#ffd166',
      chipsAfter: chips,
      multAfter: mult
    });

    let firstFaceId = null;
    for (let i = 0; i < evalRes.scoring.length; i++) {
      const c = evalRes.scoring[i];
      if (!isCardDebuffed(c, boss) && D.FACE_RANKS.has(c.rank)) {
        firstFaceId = c.id;
        break;
      }
    }

    const ctx = {
      type: evalRes.type,
      contains: evalRes.contains,
      scoring: evalRes.scoring,
      played,
      jokers: jokerObjs,
      discardsLeft,
      money,
      deckCount,
      firstFaceId
    };

    function applyMod(mod, targetKind, targetIdx, cardId) {
      if (!mod) return;
      if (mod.chips) {
        chips += mod.chips;
        events.push({
          kind: targetKind,
          cardId,
          jokerIndex: targetIdx,
          text: '+' + mod.chips,
          color: '#3a86ff',
          chipsAfter: chips,
          multAfter: mult
        });
      }
      if (mod.mult) {
        mult += mod.mult;
        events.push({
          kind: targetKind,
          cardId,
          jokerIndex: targetIdx,
          text: '+' + mod.mult + ' 倍率',
          color: '#ef476f',
          chipsAfter: chips,
          multAfter: mult
        });
      }
      if (mod.xmult) {
        mult *= mod.xmult;
        events.push({
          kind: targetKind,
          cardId,
          jokerIndex: targetIdx,
          text: '×' + mod.xmult + ' 倍率',
          color: '#d90429',
          isXMult: true,
          chipsAfter: chips,
          multAfter: mult
        });
      }
    }

    for (let i = 0; i < evalRes.scoring.length; i++) {
      const card = evalRes.scoring[i];
      if (isCardDebuffed(card, boss)) {
        events.push({
          kind: 'card',
          cardId: card.id,
          text: '已削弱',
          color: '#8d99ae',
          chipsAfter: chips,
          multAfter: mult
        });
        continue;
      }
      const addChips = D.cardChips(card.rank);
      chips += addChips;
      events.push({
        kind: 'card',
        cardId: card.id,
        text: '+' + addChips,
        color: '#3a86ff',
        chipsAfter: chips,
        multAfter: mult
      });

      for (let j = 0; j < jokerObjs.length; j++) {
        const jk = jokerObjs[j];
        if (typeof jk.onCard === 'function') {
          const mod = jk.onCard(ctx, card);
          applyMod(mod, 'joker', j, card.id);
        }
      }
    }

    for (let j = 0; j < jokerObjs.length; j++) {
      const jk = jokerObjs[j];
      if (typeof jk.onHand === 'function') {
        const mod = jk.onHand(ctx);
        applyMod(mod, 'joker', j, null);
      }
    }

    const total = Math.floor(chips * mult);
    return {
      type: evalRes.type,
      name: handDef.name,
      level,
      chips,
      mult,
      total,
      scoringIds,
      events
    };
  }

  PJ.POKER = {
    evaluateHand,
    computeScore,
    isCardDebuffed
  };
})();
