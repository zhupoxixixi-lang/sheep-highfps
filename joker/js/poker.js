(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  function extractRules(jokers) {
    const D = PJ.DATA;
    const rules = { fourFingers: false, shortcut: false, splash: false, disablesBoss: false, oddsMult: 1 };
    const list = jokers || [];
    for (let i = 0; i < list.length; i++) {
      const raw = list[i];
      if (raw && typeof raw === 'object' && (raw.debuffed || raw.bossDisabled)) continue;
      const id = typeof raw === 'string' ? raw : raw.id;
      const def = D.JOKER_MAP[id];
      if (!def) continue;
      if (def.rule && def.rule in rules) {
        rules[def.rule] = true;
      }
      if (def.disablesBoss) rules.disablesBoss = true;
      if (def.oddsDouble) rules.oddsMult *= 2;
    }
    return rules;
  }

  function findFlushCards(normal, need) {
    if (normal.length < need) return null;
    const suits = PJ.DATA.SUITS;
    let best = null;
    for (let s = 0; s < suits.length; s++) {
      const suit = suits[s];
      const matched = normal.filter((c) => c.enhancement === 'wild' || c.suit === suit);
      if (matched.length >= need && (!best || matched.length > best.length)) {
        best = matched;
      }
    }
    return best;
  }

  function findStraightCards(normal, need, shortcut) {
    if (normal.length < need) return null;
    const maxGap = shortcut ? 2 : 1;

    function bestChain(rankValues) {
      const unique = Array.from(new Set(rankValues)).sort((a, b) => a - b);
      if (unique.length < need) return null;
      let bestRun = null;
      let run = [unique[0]];
      for (let i = 1; i < unique.length; i++) {
        if (unique[i] - unique[i - 1] <= maxGap) {
          run.push(unique[i]);
        } else {
          if (run.length >= need && (!bestRun || run.length > bestRun.length)) {
            bestRun = run.slice();
          }
          run = [unique[i]];
        }
      }
      if (run.length >= need && (!bestRun || run.length > bestRun.length)) {
        bestRun = run.slice();
      }
      return bestRun;
    }

    const normalRanks = normal.map((c) => c.rank);
    let winRanks = bestChain(normalRanks);
    let aceLow = false;
    if (!winRanks && normalRanks.includes(14)) {
      const lowRanks = normalRanks.map((r) => (r === 14 ? 1 : r));
      winRanks = bestChain(lowRanks);
      if (winRanks) aceLow = true;
    }
    if (!winRanks) return null;

    const winSet = new Set(winRanks.map((r) => (aceLow && r === 1 ? 14 : r)));
    return normal.filter((c) => winSet.has(c.rank));
  }

  function evaluateHand(cards, opts) {
    const D = PJ.DATA;
    const rules = (opts && opts.rules) || opts || {};
    if (!cards || cards.length === 0) {
      return { type: 'HIGH', scoring: [], contains: new Set(), name: D.HANDS.HIGH.name };
    }

    const stones = cards.filter((c) => c.enhancement === 'stone');
    const normal = cards.filter((c) => c.enhancement !== 'stone');

    if (normal.length === 0) {
      return {
        type: 'HIGH',
        scoring: stones.slice(),
        contains: new Set(),
        name: D.HANDS.HIGH.name
      };
    }

    const rankMap = new Map();
    for (let i = 0; i < normal.length; i++) {
      const r = normal[i].rank;
      if (!rankMap.has(r)) rankMap.set(r, []);
      rankMap.get(r).push(normal[i]);
    }

    const groups = Array.from(rankMap.entries()).sort((a, b) => {
      if (b[1].length !== a[1].length) return b[1].length - a[1].length;
      return b[0] - a[0];
    });

    const need = rules.fourFingers ? 4 : 5;
    const flushCards = findFlushCards(normal, need);
    const straightCards = findStraightCards(normal, need, !!rules.shortcut);
    const isFlush = !!flushCards;
    const isStraight = !!straightCards;

    const contains = new Set();
    let pairCount = 0;
    let hasThree = false;
    let hasFour = false;
    let hasFive = false;
    for (let i = 0; i < groups.length; i++) {
      const len = groups[i][1].length;
      if (len >= 2) pairCount++;
      if (len >= 3) hasThree = true;
      if (len >= 4) hasFour = true;
      if (len >= 5) hasFive = true;
    }
    if (pairCount >= 1) contains.add('pair');
    if (pairCount >= 2) contains.add('twoPair');
    if (hasThree) contains.add('three');
    if (hasFour) contains.add('four');
    if (hasFive) contains.add('five');
    if (isStraight) contains.add('straight');
    if (isFlush) contains.add('flush');

    const isFullHouse = groups[0][1].length === 3 && groups.length >= 2 && groups[1][1].length >= 2;
    let type = 'HIGH';
    let scoringSet = null;

    if (hasFive && isFlush && D.HANDS.FLUSH_FIVE) {
      type = 'FLUSH_FIVE';
      scoringSet = new Set(groups[0][1]);
    } else if (isFullHouse && isFlush && D.HANDS.FLUSH_HOUSE) {
      type = 'FLUSH_HOUSE';
      scoringSet = new Set(groups[0][1].concat(groups[1][1]));
    } else if (hasFive && D.HANDS.FIVE_OF_A_KIND) {
      type = 'FIVE_OF_A_KIND';
      scoringSet = new Set(groups[0][1]);
    } else if (isFlush && isStraight) {
      type = 'STRAIGHT_FLUSH';
      scoringSet = new Set(flushCards.concat(straightCards));
    } else if (groups[0][1].length === 4) {
      type = 'FOUR';
      scoringSet = new Set(groups[0][1]);
    } else if (isFullHouse) {
      type = 'FULL_HOUSE';
      scoringSet = new Set(groups[0][1].concat(groups[1][1]));
    } else if (isFlush) {
      type = 'FLUSH';
      scoringSet = new Set(flushCards);
    } else if (isStraight) {
      type = 'STRAIGHT';
      scoringSet = new Set(straightCards);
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
      let best = normal[0];
      for (let i = 1; i < normal.length; i++) {
        if (normal[i].rank > best.rank) best = normal[i];
      }
      scoringSet = new Set([best]);
    }

    // Stone cards always score; Splash makes every played card score
    for (let i = 0; i < stones.length; i++) scoringSet.add(stones[i]);
    if (rules.splash) {
      for (let i = 0; i < cards.length; i++) scoringSet.add(cards[i]);
    }

    const scoring = cards.filter((c) => scoringSet.has(c));
    return { type, scoring, contains, name: D.HANDS[type].name };
  }

  function isCardDebuffed(card, boss) {
    if (!boss || !card) return false;
    if (card.enhancement === 'stone') return false;
    if (boss.debuffSuit && (card.enhancement === 'wild' || card.suit === boss.debuffSuit)) {
      return true;
    }
    if (boss.debuffFace && PJ.DATA.FACE_RANKS && PJ.DATA.FACE_RANKS.has(card.rank)) {
      return true;
    }
    return false;
  }

  function normalizeJokerEntries(jokers) {
    const D = PJ.DATA;
    return (jokers || [])
      .map((j) => {
        if (typeof j === 'string') {
          const def = D.JOKER_MAP[j];
          return def ? { id: def.id, edition: null, state: def.initState ? def.initState() : {}, sellBonus: 0, debuffed: false, def } : null;
        }
        const def = D.JOKER_MAP[j.id] || j;
        if (!def) return null;
        if (!j.state) j.state = def.initState ? def.initState() : {};
        return {
          raw: j,
          id: def.id,
          edition: j.edition || null,
          state: j.state,
          sellBonus: j.sellBonus || 0,
          debuffed: !!(j.debuffed || j.bossDisabled),
          def
        };
      })
      .filter(Boolean);
  }

  // Resolve Blueprint (right neighbor) & Brainstorm (leftmost) with cycle & debuff protection
  function resolveEffectiveJoker(entries, idx) {
    if (idx < 0 || idx >= entries.length || entries[idx].debuffed) return null;
    const visited = new Set([idx]);
    let curIdx = idx;
    while (curIdx >= 0 && curIdx < entries.length) {
      const e = entries[curIdx];
      if (e.debuffed) return null;
      const mode = e.def.copyMode;
      if (!mode) {
        return {
          def: e.def,
          instance: e.raw || e,
          sourceIndex: curIdx,
          isCopy: curIdx !== idx
        };
      }
      const nextIdx = mode === 'right' ? curIdx + 1 : 0;
      if (nextIdx < 0 || nextIdx >= entries.length || visited.has(nextIdx)) {
        return null;
      }
      visited.add(nextIdx);
      curIdx = nextIdx;
    }
    return null;
  }

  function isCopyCompatible(def) {
    if (!def) return false;
    return !!(
      typeof def.onHand === 'function' ||
      typeof def.onCard === 'function' ||
      typeof def.onHeldCard === 'function' ||
      typeof def.retriggerCard === 'function' ||
      typeof def.retriggerHeld === 'function' ||
      def.onFirstSinglePlay ||
      def.onFirstDiscardUpgrade ||
      def.onFirstSingleDiscard ||
      def.onLeaveShopDuplicate ||
      def.roundEndMoney ||
      def.onPlayUpgradeChance
    );
  }

  // UI-facing resolver using the exact same chain rules as computeScore
  function resolveCopyInfo(jokers, idx) {
    const entries = normalizeJokerEntries(jokers);
    if (idx < 0 || idx >= entries.length) {
      return { isCopyJoker: false, active: false };
    }
    const self = entries[idx];
    if (!self || !self.def || !self.def.copyMode) {
      return { isCopyJoker: false, active: false };
    }
    const mode = self.def.copyMode;
    if (self.debuffed) {
      return { isCopyJoker: true, mode, active: false, compatible: false, reason: 'debuffed', targetIndex: -1, targetDef: null };
    }
    const visited = new Set([idx]);
    let curIdx = idx;
    while (curIdx >= 0 && curIdx < entries.length) {
      const e = entries[curIdx];
      if (e.debuffed) {
        return { isCopyJoker: true, mode, active: false, compatible: false, reason: 'debuffed', targetIndex: curIdx, targetDef: e.def };
      }
      const m = e.def.copyMode;
      if (!m) {
        const compatible = isCopyCompatible(e.def);
        return {
          isCopyJoker: true,
          mode,
          active: compatible,
          compatible,
          reason: compatible ? 'ok' : 'incompatible',
          targetIndex: curIdx,
          targetDef: e.def
        };
      }
      const nextIdx = m === 'right' ? curIdx + 1 : 0;
      if (nextIdx < 0 || nextIdx >= entries.length) {
        return { isCopyJoker: true, mode, active: false, compatible: false, reason: 'empty', targetIndex: -1, targetDef: null };
      }
      if (visited.has(nextIdx)) {
        return { isCopyJoker: true, mode, active: false, compatible: false, reason: 'cycle', targetIndex: -1, targetDef: null };
      }
      visited.add(nextIdx);
      curIdx = nextIdx;
    }
    return { isCopyJoker: true, mode, active: false, compatible: false, reason: 'empty', targetIndex: -1, targetDef: null };
  }

  function roundMult(m) {
    return Math.round(m * 100) / 100;
  }

  function computeScore(played, jokers, st) {
    const D = PJ.DATA;
    const state = st || {};
    const levels = state.levels || {};
    const boss = state.boss || null;
    const discardsLeft = state.discardsLeft !== undefined ? state.discardsLeft : 0;
    const money = state.money !== undefined ? state.money : 0;
    const deckCount = state.deckCount !== undefined ? state.deckCount : 0;
    const heldHand = state.heldHand || [];
    const rng = state.rng || Math.random;

    const entries = normalizeJokerEntries(jokers);
    const resolved = entries.map((_, i) => resolveEffectiveJoker(entries, i));
    const rules = extractRules(entries);
    const effectiveBoss = rules.disablesBoss ? null : boss;
    const oddsMult = rules.oddsMult || 1;
    const vouchersSet = state.vouchers instanceof Set ? state.vouchers : new Set(state.vouchers || []);
    const consumables = state.consumables || [];

    const evalRes = evaluateHand(played, rules);
    const handDef = D.HANDS[evalRes.type];
    const level = Math.max(1, levels[evalRes.type] || 1);

    // The Eye (no repeat hand types) & The Mouth (only first played hand type) Boss check
    const roundPlayed = Array.isArray(state.roundPlayedHandTypes) ? state.roundPlayedHandTypes : [];
    const blockedByEye = !!(effectiveBoss && effectiveBoss.noRepeatHand && roundPlayed.includes(evalRes.type));
    const blockedByMouth = !!(effectiveBoss && effectiveBoss.onlyOneHand && roundPlayed.length > 0 && roundPlayed[0] !== evalRes.type);
    if (blockedByEye || blockedByMouth) {
      const reqName = blockedByMouth && D.HANDS[roundPlayed[0]] ? D.HANDS[roundPlayed[0]].name : '';
      const msg = blockedByEye ? '眼睛封锁: 牌型不可重复!' : '嘴巴封锁: 本回合只能出 ' + reqName;
      return {
        type: evalRes.type,
        name: handDef.name,
        level,
        chips: 0,
        mult: 0,
        total: 0,
        blockedByBoss: effectiveBoss.id,
        scoringIds: new Set(),
        events: [{ kind: 'bossBlock', text: msg, color: '#ef4444', chipsAfter: 0, multAfter: 0 }],
        moneyEarned: 0,
        shatterCardIds: [],
        strippedCardIds: [],
        midasCardIds: [],
        hikerUpgrades: [],
        rules
      };
    }

    let chips = handDef.chips + (level - 1) * handDef.upChips;
    let mult = handDef.mult + (level - 1) * handDef.upMult;
    let moneyEarned = 0;

    if (effectiveBoss && effectiveBoss.halveBase) {
      chips = Math.max(1, Math.floor(chips / 2));
      mult = Math.max(1, Math.floor(mult / 2));
    }

    const scoringIds = new Set(evalRes.scoring.map((c) => c.id));
    const events = [];
    const shatterCardIds = [];
    const strippedCardIds = [];
    const midasCardIds = [];
    const hikerUpgrades = [];

    events.push({
      kind: 'base',
      text: handDef.name + ' Lv.' + level,
      color: '#ffd166',
      chipsAfter: chips,
      multAfter: mult
    });

    const isFace = (c) => !!c && c.enhancement !== 'stone' && D.FACE_RANKS.has(c.rank);
    const isDebuffed = (c) => isCardDebuffed(c, effectiveBoss);

    let firstFaceId = null;
    for (let i = 0; i < evalRes.scoring.length; i++) {
      const c = evalRes.scoring[i];
      if (!isDebuffed(c) && isFace(c)) {
        firstFaceId = c.id;
        break;
      }
    }

    // Lowest non-stone card remaining in hand (for Raised Fist)
    let lowestHeldId = null;
    let lowestRank = Infinity;
    for (let i = 0; i < heldHand.length; i++) {
      const hc = heldHand[i];
      if (hc.enhancement === 'stone') continue;
      if (hc.rank <= lowestRank) {
        lowestRank = hc.rank;
        lowestHeldId = hc.id;
      }
    }

    const handPlayCounts = state.handPlayCounts || {};
    const handPlayCount = (handPlayCounts[evalRes.type] || 0) + 1;
    const masterDeck = state.masterDeck || [];
    const steelCount =
      state.steelCount !== undefined
        ? state.steelCount
        : masterDeck.filter((c) => c.enhancement === 'steel').length;

    const ctx = {
      type: evalRes.type,
      contains: evalRes.contains,
      scoring: evalRes.scoring,
      played,
      heldHand,
      jokers: entries.map((e) => e.def),
      rawJokers: entries.map((e) => e.raw || e),
      discardsLeft,
      money,
      deckCount,
      firstFaceId,
      lowestHeldId,
      handPlayCount,
      steelCount,
      glassBrokenCount: state.glassBrokenCount || 0,
      tarotsUsedCount: state.tarotsUsedCount || 0,
      isFace,
      isDebuffed,
      strippedCardIds,
      midasCardIds,
      hikerUpgrades
    };

    function applyMod(mod, targetKind, targetIdx, cardId, extra) {
      if (!mod) return;
      const ex = extra || {};
      if (mod.chips) {
        chips += mod.chips;
        events.push({
          kind: targetKind,
          cardId,
          heldCardId: ex.heldCardId || null,
          jokerIndex: targetIdx,
          retrigger: !!ex.retrigger,
          text: '+' + mod.chips,
          color: '#3a86ff',
          chipsAfter: chips,
          multAfter: mult
        });
      }
      if (mod.mult) {
        mult = roundMult(mult + mod.mult);
        events.push({
          kind: targetKind,
          cardId,
          heldCardId: ex.heldCardId || null,
          jokerIndex: targetIdx,
          retrigger: !!ex.retrigger,
          text: '+' + mod.mult + ' 倍率',
          color: '#ef476f',
          chipsAfter: chips,
          multAfter: mult
        });
      }
      if (mod.xmult) {
        mult = roundMult(mult * mod.xmult);
        events.push({
          kind: targetKind,
          cardId,
          heldCardId: ex.heldCardId || null,
          jokerIndex: targetIdx,
          retrigger: !!ex.retrigger,
          text: '×' + mod.xmult + ' 倍率',
          color: '#d90429',
          isXMult: true,
          chipsAfter: chips,
          multAfter: mult
        });
      }
      if (mod.money) {
        moneyEarned += mod.money;
        events.push({
          kind: targetKind,
          cardId,
          heldCardId: ex.heldCardId || null,
          jokerIndex: targetIdx,
          moneyDelta: mod.money,
          text: '+$' + mod.money,
          color: '#ffd166',
          chipsAfter: chips,
          multAfter: mult
        });
      }
      if (mod.note) {
        events.push({
          kind: targetKind,
          cardId,
          heldCardId: ex.heldCardId || null,
          jokerIndex: targetIdx,
          text: mod.note,
          color: mod.color || '#ffd166',
          chipsAfter: chips,
          multAfter: mult
        });
      }
    }

    function applyEdition(edition, targetKind, targetIdx, cardId) {
      if (!edition) return;
      if (edition === 'foil') applyMod({ chips: 50 }, targetKind, targetIdx, cardId);
      else if (edition === 'holo') applyMod({ mult: 10 }, targetKind, targetIdx, cardId);
      else if (edition === 'poly') applyMod({ xmult: 1.5 }, targetKind, targetIdx, cardId);
    }

    // Stage 1: Pre-scoring scaling hooks (only on active non-copy jokers)
    for (let j = 0; j < entries.length; j++) {
      const e = entries[j];
      if (e.debuffed) continue;
      if (typeof e.def.onBeforeScore === 'function') {
        const res = e.def.onBeforeScore(ctx, e.raw || e, j);
        if (res && res.text) {
          events.push({
            kind: 'joker',
            jokerIndex: j,
            text: res.text,
            color: res.color || '#ffd166',
            chipsAfter: chips,
            multAfter: mult
          });
        }
      }
    }

    // Stage 2: Played scoring cards (with retriggers, enhancements, editions, seals, onCard jokers)
    for (let i = 0; i < evalRes.scoring.length; i++) {
      const card = evalRes.scoring[i];
      if (isDebuffed(card)) {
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

      let triggers = 1 + (card.seal === 'red' ? 1 : 0);
      for (let j = 0; j < resolved.length; j++) {
        const rj = resolved[j];
        if (rj && typeof rj.def.retriggerCard === 'function') {
          triggers += rj.def.retriggerCard(ctx, card, i) || 0;
        }
      }

      const wasGlass = card.enhancement === 'glass';
      for (let tr = 0; tr < triggers; tr++) {
        const isRetrigger = tr > 0;
        // 2a. Base card chips
        const baseChips = card.enhancement === 'stone' ? 50 : D.cardChips(card.rank) + (card.extraChips || 0);
        chips += baseChips;
        events.push({
          kind: 'card',
          cardId: card.id,
          retrigger: isRetrigger,
          text: (isRetrigger ? '重触发 +' : '+') + baseChips,
          color: '#3a86ff',
          chipsAfter: chips,
          multAfter: mult
        });

        // 2b. Enhancement trigger
        if (card.enhancement === 'bonus') {
          applyMod({ chips: 30 }, 'card', null, card.id, { retrigger: isRetrigger });
        } else if (card.enhancement === 'mult') {
          applyMod({ mult: 4 }, 'card', null, card.id, { retrigger: isRetrigger });
        } else if (card.enhancement === 'glass') {
          applyMod({ xmult: 2 }, 'card', null, card.id, { retrigger: isRetrigger });
        } else if (card.enhancement === 'lucky') {
          if (rng() < Math.min(1, 0.2 * oddsMult)) applyMod({ mult: 20 }, 'card', null, card.id, { retrigger: isRetrigger });
          if (rng() < Math.min(1, (1 / 15) * oddsMult)) applyMod({ money: 20 }, 'card', null, card.id, { retrigger: isRetrigger });
        }

        // 2c. Card Edition
        applyEdition(card.edition, 'card', null, card.id);

        // 2d. Gold Seal immediate money
        if (card.seal === 'gold') {
          applyMod({ money: 3 }, 'card', null, card.id, { retrigger: isRetrigger });
        }

        // 2e. Jokers onCard (left-to-right, including Blueprint/Brainstorm copies)
        for (let j = 0; j < resolved.length; j++) {
          const rj = resolved[j];
          if (rj && typeof rj.def.onCard === 'function') {
            const mod = rj.def.onCard(ctx, card, rj.instance, j);
            applyMod(mod, 'joker', j, card.id, { retrigger: isRetrigger });
          }
        }
      }

      // Glass card 1/4 shatter roll after scoring (scaled by Oops! All 6s)
      if (wasGlass && rng() < Math.min(1, 0.25 * oddsMult)) {
        shatterCardIds.push(card.id);
      }
    }

    // Stage 3: Held-in-hand cards (Steel, Baron, Shoot the Moon, Raised Fist + Red Seal / Mime retriggers)
    for (let i = 0; i < heldHand.length; i++) {
      const hCard = heldHand[i];
      if (isDebuffed(hCard)) continue;

      let triggers = 1 + (hCard.seal === 'red' ? 1 : 0);
      for (let j = 0; j < resolved.length; j++) {
        const rj = resolved[j];
        if (rj && typeof rj.def.retriggerHeld === 'function') {
          triggers += rj.def.retriggerHeld(ctx, hCard) || 0;
        }
      }

      for (let tr = 0; tr < triggers; tr++) {
        const isRetrigger = tr > 0;
        if (hCard.enhancement === 'steel') {
          applyMod({ xmult: 1.5 }, 'held', null, hCard.id, { heldCardId: hCard.id, retrigger: isRetrigger });
        }
        for (let j = 0; j < resolved.length; j++) {
          const rj = resolved[j];
          if (rj && typeof rj.def.onHeldCard === 'function') {
            const mod = rj.def.onHeldCard(ctx, hCard, rj.instance, j);
            applyMod(mod, 'joker', j, hCard.id, { heldCardId: hCard.id, retrigger: isRetrigger });
          }
        }
      }
    }

    // Stage 4: Independent Jokers (left-to-right) + Joker's own Edition
    for (let j = 0; j < entries.length; j++) {
      if (entries[j].debuffed) continue;
      const rj = resolved[j];
      if (rj && typeof rj.def.onHand === 'function') {
        const mod = rj.def.onHand(ctx, rj.instance, rj.sourceIndex);
        applyMod(mod, 'joker', j, null);
      }
      // Joker's own Foil / Holo / Poly edition triggers immediately after its slot
      applyEdition(entries[j].edition, 'joker', j, null);
    }

    // Stage 4.5: Observatory Voucher — held Planet cards matching played hand grant ×1.5 Mult each
    if (vouchersSet.has('observatory') && consumables.length > 0 && D.PLANET_MAP) {
      for (let ci = 0; ci < consumables.length; ci++) {
        const item = consumables[ci];
        if (!item || item.kind !== 'planet') continue;
        const pDef = D.PLANET_MAP[item.id];
        if (pDef && pDef.handId === evalRes.type) {
          applyMod({ xmult: 1.5 }, 'consumable', ci, null);
        }
      }
    }

    // Stage 4.9: Plasma Deck — balance Chips & Mult to their arithmetic mean before multiplication
    if (state.deckId === 'plasma') {
      const balanced = Math.round(((chips + mult) / 2) * 10) / 10;
      chips = balanced;
      mult = balanced;
      events.push({
        kind: 'balance',
        text: '等离子平衡!',
        color: '#e879f9',
        chipsAfter: chips,
        multAfter: mult
      });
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
      events,
      moneyEarned,
      shatterCardIds,
      strippedCardIds,
      midasCardIds,
      hikerUpgrades,
      rules
    };
  }

  PJ.POKER = {
    extractRules,
    evaluateHand,
    computeScore,
    isCardDebuffed,
    normalizeJokerEntries,
    resolveEffectiveJoker,
    isCopyCompatible,
    resolveCopyInfo
  };
})();
