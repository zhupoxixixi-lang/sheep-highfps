(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const SAVE_KEY = 'pj_run_save_v1';
  const SAVE_VERSION = 2;
  const ALLOWED_STATES = new Set(['blindSelect', 'play', 'cashout', 'shop', 'pack']);

  function getDefaultStorage() {
    try {
      if (typeof localStorage !== 'undefined') return localStorage;
    } catch (e) {}
    return null;
  }

  function cloneMasterCard(c) {
    return {
      masterId: Number(c.masterId) || 0,
      rank: Number(c.rank) || 2,
      suit: c.suit || 'S',
      enhancement: c.enhancement || null,
      edition: c.edition || null,
      seal: c.seal || null,
      extraChips: Number(c.extraChips) || 0
    };
  }

  function cloneRuntimeCard(c) {
    return {
      id: Number(c.id) || 0,
      masterId: Number(c.masterId) || 0,
      rank: Number(c.rank) || 2,
      suit: c.suit || 'S',
      enhancement: c.enhancement || null,
      edition: c.edition || null,
      seal: c.seal || null,
      extraChips: Number(c.extraChips) || 0
    };
  }

  function clonePlainObj(obj) {
    if (!obj || typeof obj !== 'object') return {};
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (e) {
      return {};
    }
  }

  function migrateV1(obj) {
    if (!obj || typeof obj !== 'object' || obj.version !== 1) return obj;
    const seed = obj.seed || (PJ.RNG ? PJ.RNG.randomSeedCode() : 'LEGACY01');
    const rngState =
      typeof obj.rngState === 'number' && Number.isFinite(obj.rngState)
        ? obj.rngState >>> 0
        : PJ.RNG
        ? PJ.RNG.hashSeed(seed)
        : 1;
    return Object.assign({}, obj, {
      version: SAVE_VERSION,
      deckId: obj.deckId || 'red',
      stakeId: obj.stakeId || 'white',
      seed,
      seeded: !!obj.seeded,
      rngState,
      bossDisabledJokerIdx: typeof obj.bossDisabledJokerIdx === 'number' ? obj.bossDisabledJokerIdx : -1,
      jokers: Array.isArray(obj.jokers)
        ? obj.jokers.map((j) =>
            Object.assign({}, j, {
              stickers: Array.isArray(j.stickers) ? j.stickers.slice() : [],
              perishRounds: Number(j.perishRounds) || 0,
              debuffed: !!j.debuffed,
              bossDisabled: !!j.bossDisabled
            })
          )
        : [],
      consumables: Array.isArray(obj.consumables)
        ? obj.consumables.map((c) => Object.assign({}, c, { negative: !!c.negative }))
        : []
    });
  }

  function serializeRun(game) {
    if (!game || !ALLOWED_STATES.has(game.state)) return null;
    if (game.state === 'play' && game.phase === 'busy') return null;

    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      state: game.state,
      deckId: game.deckId || 'red',
      stakeId: game.stakeId || 'white',
      challengeId: game.challengeId || null,
      seed: game.seed || 'PIXELJKR',
      seeded: !!game.seeded,
      rngState: game.rng && typeof game.rng.getState === 'function' ? game.rng.getState() : 1,
      bossDisabledJokerIdx: typeof game.bossDisabledJokerIdx === 'number' ? game.bossDisabledJokerIdx : -1,
      tarotsUsedCount: Number(game.tarotsUsedCount) || 0,
      grosMichelExtinct: !!game.grosMichelExtinct,
      lastUsedConsumable: game.lastUsedConsumable ? clonePlainObj(game.lastUsedConsumable) : null,
      roundPlayedHandTypes: Array.isArray(game.roundPlayedHandTypes) ? game.roundPlayedHandTypes.slice() : [],
      endless: !!game.endless,
      ante: Number(game.ante) || 1,
      blindIdx: Number(game.blindIdx) || 0,
      anteBossId: game.anteBossId || 'heart_wall',
      anteVoucherId: game.anteVoucherId || null,
      money: Number(game.money) || 0,
      handSizePenalty: Number(game.handSizePenalty) || 0,
      handLimit: Number(game.handLimit) || 8,
      handsLeft: Number(game.handsLeft) || 0,
      discardsLeft: Number(game.discardsLeft) || 0,
      handsPlayedInRound: Number(game.handsPlayedInRound) || 0,
      discardsUsedInRound: Number(game.discardsUsedInRound) || 0,
      glassBrokenCount: Number(game.glassBrokenCount) || 0,
      targetScore: Number(game.targetScore) || 300,
      roundScore: Number(game.roundScore) || 0,
      bestHand: Number(game.bestHand) || 0,
      handsPlayedTotal: Number(game.handsPlayedTotal) || 0,
      lastPlayedHandType: game.lastPlayedHandType || 'HIGH',
      sortMode: game.sortMode === 'suit' || game.sortMode === 'custom' ? game.sortMode : 'rank',
      rerollCost: Number(game.rerollCost) || 5,
      cardSeq: Number(game.cardSeq) || 1,
      masterSeq: Number(game.masterSeq) || 1,
      consSeq: Number(game.consSeq) || 1,
      vouchers: Array.from(game.vouchers || []),
      unlockedSecretHands: Array.from(game.unlockedSecretHands || []),
      activeTags: Array.isArray(game.activeTags) ? game.activeTags.slice() : [],
      blindTags: Array.isArray(game.blindTags) ? game.blindTags.slice(0, 2) : [null, null],
      skippedBlinds: Array.isArray(game.skippedBlinds) ? [!!game.skippedBlinds[0], !!game.skippedBlinds[1]] : [false, false],
      levels: clonePlainObj(game.levels),
      handPlayCounts: clonePlainObj(game.handPlayCounts),
      masterDeck: (game.masterDeck || []).map(cloneMasterCard),
      deck: (game.deck || []).map(cloneRuntimeCard),
      hand: (game.hand || []).map(cloneRuntimeCard),
      jokers: (game.jokers || []).map((jk) => ({
        id: jk.id,
        edition: jk.edition || null,
        state: clonePlainObj(jk.state),
        sellBonus: Number(jk.sellBonus) || 0,
        stickers: Array.isArray(jk.stickers) ? jk.stickers.slice() : [],
        perishRounds: Number(jk.perishRounds) || 0,
        debuffed: !!jk.debuffed,
        bossDisabled: !!jk.bossDisabled,
        faceDown: !!jk.faceDown
      })),
      consumables: (game.consumables || []).map((it) => ({
        uid: Number(it.uid) || 0,
        kind: it.kind,
        id: it.id,
        negative: !!it.negative
      })),
      shopItems: (game.shopItems || []).map((it) => ({
        kind: it.kind,
        id: it.id,
        handId: it.handId || null,
        edition: it.edition || null,
        stickers: Array.isArray(it.stickers) ? it.stickers.slice() : [],
        cost: Number(it.cost) || 0,
        free: !!it.free,
        sold: !!it.sold
      })),
      shopVoucher: game.shopVoucher
        ? {
            id: game.shopVoucher.id,
            cost: Number(game.shopVoucher.cost) || 0,
            sold: !!game.shopVoucher.sold
          }
        : null,
      shopPacks: (game.shopPacks || []).map((pk) => ({
        id: pk.id,
        tier: pk.tier || 'normal',
        cost: Number(pk.cost) || 0,
        sold: !!pk.sold
      })),
      cashoutInfo: game.cashoutInfo ? clonePlainObj(game.cashoutInfo) : null,
      packState: game.packState
        ? {
            packId: game.packState.packId,
            name: game.packState.name,
            picksLeft: Number(game.packState.picksLeft) || 0,
            needsHand: !!game.packState.needsHand,
            hint: game.packState.hint || '',
            returnState: game.packState.returnState || 'shop',
            options: (game.packState.options || []).map((opt) => {
              if (opt.kind === 'card' && opt.card) {
                return { kind: 'card', picked: !!opt.picked, card: cloneRuntimeCard(opt.card) };
              }
              return {
                kind: opt.kind,
                id: opt.id,
                handId: opt.handId || null,
                edition: opt.edition || null,
                stickers: Array.isArray(opt.stickers) ? opt.stickers.slice() : [],
                picked: !!opt.picked
              };
            }),
            hand: (game.packState.hand || []).map(cloneRuntimeCard)
          }
        : null
    };
  }

  function validatePayload(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.version !== SAVE_VERSION) return false;
    if (!ALLOWED_STATES.has(obj.state)) return false;
    if (typeof obj.ante !== 'number' || !Number.isFinite(obj.ante) || obj.ante < 1) return false;
    if (typeof obj.blindIdx !== 'number' || obj.blindIdx < 0 || obj.blindIdx > 2) return false;
    if (typeof obj.money !== 'number' || !Number.isFinite(obj.money)) return false;
    if (!Array.isArray(obj.masterDeck) || obj.masterDeck.length === 0) return false;
    if (!Array.isArray(obj.jokers) || !Array.isArray(obj.consumables)) return false;
    if (!Array.isArray(obj.deck) || !Array.isArray(obj.hand)) return false;

    const D = PJ.DATA;
    if (D) {
      if (!D.BOSS_MAP || !D.BOSS_MAP[obj.anteBossId]) return false;
      if (D.DECK_MAP && obj.deckId && !D.DECK_MAP[obj.deckId]) return false;
      if (D.STAKE_MAP && obj.stakeId && !D.STAKE_MAP[obj.stakeId]) return false;
      for (let i = 0; i < obj.jokers.length; i++) {
        const jk = obj.jokers[i];
        if (!jk || !D.JOKER_MAP || !D.JOKER_MAP[jk.id]) return false;
      }
      for (let i = 0; i < obj.consumables.length; i++) {
        const c = obj.consumables[i];
        if (!c) return false;
        if (c.kind === 'tarot' && (!D.TAROT_MAP || !D.TAROT_MAP[c.id])) return false;
        if (c.kind === 'spectral' && (!D.SPECTRAL_MAP || !D.SPECTRAL_MAP[c.id])) return false;
        if (c.kind === 'planet' && (!D.PLANET_MAP || !D.PLANET_MAP[c.id])) return false;
      }
      if (obj.shopVoucher && obj.shopVoucher.id && (!D.VOUCHER_MAP || !D.VOUCHER_MAP[obj.shopVoucher.id])) {
        return false;
      }
    }

    if (obj.state === 'cashout' && (!obj.cashoutInfo || typeof obj.cashoutInfo.total !== 'number')) return false;
    if (obj.state === 'pack' && (!obj.packState || !Array.isArray(obj.packState.options))) return false;
    if (obj.state === 'play' && obj.hand.length === 0 && obj.deck.length === 0) return false;

    return true;
  }

  function saveRun(game, storage) {
    const store = storage || getDefaultStorage();
    if (!store) return false;
    const payload = serializeRun(game);
    if (!payload) return false;
    try {
      store.setItem(SAVE_KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadRun(storage) {
    const store = storage || getDefaultStorage();
    if (!store) return null;
    try {
      const raw = store.getItem(SAVE_KEY);
      if (!raw) return null;
      let parsed = JSON.parse(raw);
      if (parsed && parsed.version === 1) {
        parsed = migrateV1(parsed);
      }
      if (!validatePayload(parsed)) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function getRunSummary(storage) {
    const data = loadRun(storage);
    if (!data) return null;
    return {
      ante: data.ante,
      endless: !!data.endless,
      blindIdx: data.blindIdx,
      state: data.state,
      deckId: data.deckId || 'red',
      stakeId: data.stakeId || 'white',
      seed: data.seed || '',
      seeded: !!data.seeded,
      money: data.money,
      jokerCount: data.jokers.length,
      deckCount: data.masterDeck.length,
      savedAt: data.savedAt || 0
    };
  }

  function clearRun(storage) {
    const store = storage || getDefaultStorage();
    if (!store) return;
    try {
      store.removeItem(SAVE_KEY);
    } catch (e) {}
  }

  PJ.SAVE = {
    SAVE_KEY,
    SAVE_VERSION,
    migrateV1,
    serializeRun,
    validatePayload,
    saveRun,
    loadRun,
    getRunSummary,
    clearRun
  };
})();
