(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const SPEEDS = [1, 2, 4, 8];

  function loadSpeed() {
    try {
      const v = Number(localStorage.getItem('pj_speed'));
      if (SPEEDS.includes(v)) return v;
    } catch (e) {}
    return 1;
  }

  function saveSpeed(s) {
    try {
      localStorage.setItem('pj_speed', String(s));
    } catch (e) {}
  }

  function detectSystemReducedMotion() {
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }
    } catch (e) {}
    return false;
  }

  function loadSettings() {
    const defaults = {
      crt: false,
      reducedMotion: detectSystemReducedMotion(),
      highContrastSuits: true,
      layoutMode: 'auto' // auto | portrait | landscape
    };
    try {
      const raw = localStorage.getItem('pj_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.crt === 'boolean') defaults.crt = parsed.crt;
        if (typeof parsed.reducedMotion === 'boolean') defaults.reducedMotion = parsed.reducedMotion;
        if (typeof parsed.highContrastSuits === 'boolean') defaults.highContrastSuits = parsed.highContrastSuits;
        if (parsed.layoutMode === 'auto' || parsed.layoutMode === 'portrait' || parsed.layoutMode === 'landscape') {
          defaults.layoutMode = parsed.layoutMode;
        }
      }
    } catch (e) {}
    return defaults;
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem('pj_settings', JSON.stringify(settings));
    } catch (e) {}
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function pickOne(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function createGame() {
    const D = PJ.DATA;
    const L = PJ.LAYOUT;
    const vfx = PJ.VFX ? PJ.VFX.createVFX() : null;

    const game = {
      state: 'title', // title | blindSelect | play | cashout | shop | pack | gameover | victory
      phase: 'select', // select | busy
      speed: loadSpeed(),
      settings: loadSettings(),
      deckId: 'red',
      stakeId: 'white',
      challengeId: null,
      seed: 'PIXELJKR',
      seeded: false,
      rng: PJ.RNG ? PJ.RNG.createRng('PIXELJKR') : { next: Math.random, shuffle, pick: pickOne, getState: () => 1, setState: () => {} },
      runConfig: { mode: 'standard', deckId: 'red', stakeId: 'white', challengeId: 'glass_master', customSeed: '' },
      showRunSetup: false,
      showCollection: false,
      collectionTab: 'jokers', // jokers | tarots | spectrals | vouchers | bosses | stats
      collectionPage: 0,
      bossDisabledJokerIdx: -1,
      tarotsUsedCount: 0,
      grosMichelExtinct: false,
      lastUsedConsumable: null,
      roundPlayedHandTypes: [],
      bossBanner: null,
      cashoutSoundStep: 0,
      runEndedRecorded: false,
      lastBuildTitle: null,
      lastRunMedal: null,
      endless: false,
      ante: 1,
      blindIdx: 0, // 0: small, 1: big, 2: boss
      anteBossId: 'heart_wall',
      anteVoucherId: null,
      money: 4,
      jokers: [], // [{ id, edition, state, sellBonus, stickers, perishRounds, debuffed, bossDisabled, ... }]
      consumables: [], // [{ uid, kind: 'tarot'|'planet'|'spectral', id, negative }]
      vouchers: new Set(),
      activeTags: [], // queued skip tag ids
      blindTags: [null, null], // skip tags for small & big blind of current ante
      skippedBlinds: [false, false],
      levels: {},
      handPlayCounts: {},
      unlockedSecretHands: new Set(),
      masterDeck: [], // persistent cards across run
      deck: [], // remaining draw pile in current blind
      hand: [],
      playedCards: [],
      lastPlayedHandType: 'HIGH',
      handSizePenalty: 0,
      handLimit: 8,
      handsLeft: 4,
      discardsLeft: 3,
      handsPlayedInRound: 0,
      discardsUsedInRound: 0,
      glassBrokenCount: 0,
      targetScore: 300,
      roundScore: 0,
      displayRoundScore: 0,
      displayChips: 0,
      displayMult: 0,
      displayTotal: null,
      displayHandName: '--',
      displayHandLevel: 0,
      previewScoringIds: new Set(),
      bestHand: 0,
      handsPlayedTotal: 0,
      selectedIds: new Set(),
      selectedJokerIdx: -1,
      selectedConsumableIdx: -1,
      showHandTable: false,
      showMenu: false,
      showDeckOverlay: false,
      deckOverlayMode: 'remaining', // remaining | full
      sortMode: 'rank',
      shopItems: [], // top shelf: [{ kind: 'joker'|'tarot'|'planet'|'spectral', id, edition, stickers, cost, free, sold }]
      shopVoucher: null, // { id, cost, sold }
      shopPacks: [], // [{ id, cost, sold }]
      // Legacy aliases kept synced for compatibility
      shopJokers: [],
      shopPlanet: null,
      shopRerollT: 0,
      rerollCost: 5,
      packState: null, // active booster pack opening state
      cashoutInfo: null,
      cashoutRevealT: 0,
      queue: [],
      popups: [],
      fx: [],
      vfx,
      roundRoll: null,
      pendingOutcome: null,
      keyPulse: {},
      cardSeq: 1,
      masterSeq: 1,
      consSeq: 1,
      time: 0,
      realTime: 0
    };

    function rand() {
      return game.rng ? game.rng.next() : Math.random();
    }

    function rngShuffle(arr) {
      return game.rng && typeof game.rng.shuffle === 'function' ? game.rng.shuffle(arr) : shuffle(arr);
    }

    function rngPick(arr) {
      return game.rng && typeof game.rng.pick === 'function' ? game.rng.pick(arr) : pickOne(arr);
    }

    function discover(kind, id) {
      if (PJ.PROFILE && id) PJ.PROFILE.recordDiscovery(kind, id, game._profileStorage || game._storage);
    }

    function getStakeDef() {
      return (D.STAKE_MAP && D.STAKE_MAP[game.stakeId]) || {
        id: 'white', tier: 0, name: '白注 · 标准', targetMult: 1,
        noSmallReward: false, allowEternal: false, allowPerishable: false, allowRental: false, discardDelta: 0
      };
    }

    function hasActiveChicot() {
      return game.jokers.some((j) => j.id === 'chicot' && !j.debuffed && !j.bossDisabled);
    }

    function rawBoss() {
      return game.blindIdx === 2 ? D.BOSS_MAP[game.anteBossId] : null;
    }

    function isReduced() {
      return !!(game.settings && game.settings.reducedMotion);
    }

    function getMaxJokers() {
      let neg = 0;
      for (let i = 0; i < game.jokers.length; i++) {
        if (game.jokers[i].edition === 'negative') neg++;
      }
      return 5 + (game.deckId === 'black' ? 1 : 0) + neg;
    }

    function getMaxConsumables() {
      let neg = 0;
      for (let i = 0; i < game.consumables.length; i++) {
        if (game.consumables[i].negative) neg++;
      }
      return 2 + (game.vouchers.has('crystal_ball') ? 1 : 0) + neg;
    }

    function getChallengeDef() {
      return (game.challengeId && D.CHALLENGE_MAP && D.CHALLENGE_MAP[game.challengeId]) || null;
    }

    // Resolve all active joker slots including Blueprint & Brainstorm copy chains
    function getEffectiveJokerSlots(predicate) {
      if (!PJ.POKER || !PJ.POKER.normalizeJokerEntries || !PJ.POKER.resolveEffectiveJoker) {
        const fallback = [];
        for (let i = 0; i < game.jokers.length; i++) {
          const jk = game.jokers[i];
          const def = D.JOKER_MAP[jk.id];
          if (!jk.debuffed && !jk.bossDisabled && def && predicate(def, jk, i)) {
            fallback.push({ slotIndex: i, joker: jk, def, isCopy: false });
          }
        }
        return fallback;
      }
      const entries = PJ.POKER.normalizeJokerEntries(game.jokers);
      const out = [];
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].debuffed) continue;
        const rj = PJ.POKER.resolveEffectiveJoker(entries, i);
        if (rj && rj.def && predicate(rj.def, game.jokers[i], i, rj)) {
          out.push({ slotIndex: i, joker: game.jokers[i], def: rj.def, sourceIndex: rj.sourceIndex, isCopy: rj.isCopy });
        }
      }
      return out;
    }

    function getBaseHands() {
      const ch = getChallengeDef();
      if (ch && ch.handsOverride !== undefined) return Math.max(1, ch.handsOverride);
      return Math.max(
        1,
        4 +
          (game.deckId === 'blue' ? 1 : 0) +
          (game.deckId === 'black' ? -1 : 0) +
          (game.vouchers.has('grabber') ? 1 : 0) +
          (game.vouchers.has('nacho_tong') ? 1 : 0)
      );
    }

    function getBaseDiscards() {
      return Math.max(
        0,
        3 +
          (game.deckId === 'red' ? 1 : 0) +
          (getStakeDef().discardDelta || 0) +
          (game.vouchers.has('wasteful') ? 1 : 0) +
          (game.vouchers.has('recyclomancy') ? 1 : 0)
      );
    }

    function getBaseHandLimit() {
      const ch = getChallengeDef();
      let jokerDelta = 0;
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        if (jk.debuffed || jk.bossDisabled) continue;
        const def = D.JOKER_MAP[jk.id];
        if (def && def.handLimitDelta) jokerDelta += def.handLimitDelta;
      }
      return Math.max(
        3,
        8 +
          (game.vouchers.has('paint_brush') ? 1 : 0) +
          (game.vouchers.has('palette') ? 1 : 0) +
          (ch && ch.handDelta ? ch.handDelta : 0) +
          jokerDelta -
          game.handSizePenalty
      );
    }

    function getMaxInterest() {
      return game.vouchers.has('money_tree') ? 20 : game.vouchers.has('seed_money') ? 10 : 5;
    }

    function getBaseRerollCost() {
      return Math.max(
        1,
        5 -
          (game.vouchers.has('reroll_surplus') ? 2 : 0) -
          (game.vouchers.has('reroll_glut') ? 2 : 0)
      );
    }

    function getShopSlotCount() {
      return 2 + (game.vouchers.has('overstock') ? 1 : 0) + (game.vouchers.has('overstock_plus') ? 1 : 0);
    }

    function discountPrice(cost) {
      if (cost <= 0) return 0;
      if (game.vouchers.has('liquidation')) return Math.max(1, Math.floor(cost * 0.5));
      if (game.vouchers.has('clearance')) return Math.max(1, Math.floor(cost * 0.75));
      return cost;
    }

    function getJokerSellValue(jk) {
      if (jk.stickers && jk.stickers.includes('rental')) {
        return 1 + (jk.sellBonus || 0);
      }
      const def = D.JOKER_MAP[jk.id];
      const edExtra = jk.edition && D.EDITIONS && D.EDITIONS[jk.edition] ? D.EDITIONS[jk.edition].extraCost : 0;
      const base = Math.max(1, Math.floor(((def ? def.cost : 2) + edExtra) / 2));
      return base + (jk.sellBonus || 0);
    }

    function getConsumableDef(item) {
      if (!item) return null;
      if (item.kind === 'tarot') return D.TAROT_MAP && D.TAROT_MAP[item.id];
      if (item.kind === 'spectral') return D.SPECTRAL_MAP && D.SPECTRAL_MAP[item.id];
      if (item.kind === 'planet') return D.PLANET_MAP && D.PLANET_MAP[item.id];
      return null;
    }

    function rollJokerStickers() {
      const st = getStakeDef();
      const list = [];
      if (st.allowEternal && rand() < 0.30) {
        list.push('eternal');
      } else if (st.allowPerishable && rand() < 0.25) {
        list.push('perishable');
      }
      if (st.allowRental && rand() < 0.25) {
        list.push('rental');
      }
      return list;
    }

    function makeJokerInstance(id, edition, x, stickers) {
      const def = D.JOKER_MAP[id];
      const stList = Array.isArray(stickers) ? stickers.slice() : [];
      discover('jokers', id);
      return {
        id,
        edition: edition || null,
        state: def && def.initState ? def.initState() : {},
        sellBonus: 0,
        stickers: stList,
        perishRounds: stList.includes('perishable') ? 5 : 0,
        debuffed: false,
        bossDisabled: false,
        faceDown: false,
        shake: 0.2,
        scale: 1.2,
        vScale: 0,
        rot: 0,
        flash: 0.65,
        x: x !== undefined ? x : 264,
        tx: x !== undefined ? x : 264
      };
    }

    function clearBossDisabled() {
      game.bossDisabledJokerIdx = -1;
      for (let i = 0; i < game.jokers.length; i++) {
        game.jokers[i].bossDisabled = false;
      }
    }

    function clearBossFaceDown() {
      for (let i = 0; i < game.jokers.length; i++) {
        game.jokers[i].faceDown = false;
      }
    }

    function applyCrimsonHeart() {
      clearBossDisabled();
      const boss = activeBoss();
      if (!boss || !boss.disableRandomJoker || game.jokers.length === 0) return;
      const idx = Math.floor(rand() * game.jokers.length);
      game.jokers[idx].bossDisabled = true;
      game.bossDisabledJokerIdx = idx;
    }

    function persistRun() {
      if (!PJ.SAVE) return false;
      return PJ.SAVE.saveRun(game, game._storage);
    }

    function clearSavedRun(storage) {
      if (!PJ.SAVE) return;
      PJ.SAVE.clearRun(storage || game._storage);
    }

    function getSavedSummary(storage) {
      if (!PJ.SAVE) return null;
      return PJ.SAVE.getRunSummary(storage || game._storage);
    }

    function hasSavedRun(storage) {
      return !!getSavedSummary(storage);
    }

    function hydrateRuntimeCard(raw) {
      const dp = L ? L.deckPos() : { x: 856, y: 350 };
      return {
        id: raw.id || game.cardSeq++,
        masterId: raw.masterId,
        rank: raw.rank,
        suit: raw.suit,
        enhancement: raw.enhancement || null,
        edition: raw.edition || null,
        seal: raw.seal || null,
        extraChips: raw.extraChips || 0,
        x: dp.x,
        y: dp.y,
        tx: dp.x,
        ty: dp.y,
        rot: 0,
        targetRot: 0,
        scale: 1,
        vScale: 0,
        flipT: 1,
        flash: 0,
        shake: 0,
        hover: 0
      };
    }

    function setState(next) {
      if (game.state !== next) {
        game.state = next;
        game.showDeckOverlay = false;
        game.selectedJokerIdx = -1;
        game.selectedConsumableIdx = -1;
        if (next !== 'play') {
          if (PJ.FX) PJ.FX.stopTag(game, 'onfire');
          if (game.vfx) game.vfx.onFire = false;
        }
        if (next === 'gameover' || next === 'victory') {
          clearSavedRun();
          if (PJ.PROFILE) {
            game.lastBuildTitle = PJ.PROFILE.computeBuildTitle(game);
            if (!game.runEndedRecorded) {
              game.runEndedRecorded = true;
              game.lastRunMedal = PJ.PROFILE.recordRunEnd(game, next === 'victory', game._profileStorage || game._storage);
            }
          }
        }
        if (game.vfx && PJ.VFX) {
          PJ.VFX.triggerTransition(game.vfx);
        }
      }
      if (PJ.AUDIO && typeof PJ.AUDIO.setScene === 'function') {
        PJ.AUDIO.setScene(next === 'play' && game.blindIdx === 2 ? 'boss' : next);
      }
    }

    function pulseKey(name) {
      game.keyPulse[name] = 0.16;
    }

    function toggleSetting(key) {
      if (!(key in game.settings)) return;
      game.settings[key] = !game.settings[key];
      saveSettings(game.settings);
      if (game.vfx) game.vfx.swirlDirty = true;
      if (PJ.AUDIO) PJ.AUDIO.select(game.settings[key]);
    }

    function cycleLayoutMode() {
      const order = ['auto', 'portrait', 'landscape'];
      const curMode = game.settings.layoutMode || 'auto';
      const next = order[(order.indexOf(curMode) + 1) % order.length];
      game.settings.layoutMode = next;
      saveSettings(game.settings);
      if (PJ.AUDIO) PJ.AUDIO.select(true);
      return next;
    }

    function onLayoutChanged() {
      game.selectedJokerIdx = -1;
      game.selectedConsumableIdx = -1;
      layoutHand();
      for (let i = 0; i < game.hand.length; i++) {
        game.hand[i].x = game.hand[i].tx;
        game.hand[i].y = game.hand[i].ty;
        game.hand[i].rot = game.hand[i].targetRot || 0;
      }
      if (game.packState && game.packState.hand) {
        for (let i = 0; i < game.packState.hand.length; i++) {
          const c = game.packState.hand[i];
          c.x = c.tx;
          c.y = c.ty;
          c.rot = c.targetRot || 0;
        }
      }
      layoutPlayed();
      for (let i = 0; i < game.playedCards.length; i++) {
        game.playedCards[i].x = game.playedCards[i].tx;
        game.playedCards[i].y = game.playedCards[i].ty;
      }
      syncJokerPositions(true);
      if (game.vfx && PJ.VFX && PJ.VFX.syncSwirlOrientation) {
        PJ.VFX.syncSwirlOrientation(game.vfx, !!(L && L.isPortrait && L.isPortrait()));
      }
    }

    function resetLevels() {
      game.levels = {};
      game.handPlayCounts = {};
      const order = D.ALL_HAND_ORDER || D.HAND_ORDER;
      order.forEach((id) => {
        game.levels[id] = 1;
        game.handPlayCounts[id] = 0;
      });
    }

    function pickBoss(prevId, ante) {
      const isFinisher = ante && ante % 8 === 0;
      let pool = D.BOSSES.filter((b) => (isFinisher ? !!b.finisher : !b.finisher) && b.id !== prevId);
      if (pool.length === 0) pool = D.BOSSES.filter((b) => b.id !== prevId);
      return rngPick(pool).id;
    }

    function rollAnteVoucher() {
      if (!D.VOUCHERS) return null;
      const pool = D.VOUCHERS.filter((v) => !game.vouchers.has(v.id) && (!v.requires || game.vouchers.has(v.requires)));
      const picked = rngPick(pool);
      return picked ? picked.id : null;
    }

    function rollAnteSkipTags() {
      if (!D.SKIP_TAGS) return [null, null];
      const pool = D.SKIP_TAGS.slice();
      rngShuffle(pool);
      return [pool[0].id, pool[1].id];
    }

    function getBlindInfo(idx) {
      const stake = getStakeDef();
      const ch = getChallengeDef();
      const deckMult = game.deckId === 'plasma' ? 2 : 1;
      const chMult = ch && ch.targetMult ? ch.targetMult : 1;
      const base = D.getAnteBase(game.ante, (stake.targetMult || 1) * deckMult * chMult);
      const boss = D.BOSS_MAP[game.anteBossId];
      if (idx === 0) {
        return {
          idx: 0,
          kind: 'small',
          name: '小盲注',
          target: base,
          reward: stake.noSmallReward ? 0 : 3,
          boss: null,
          skipTag: game.blindTags[0]
        };
      }
      if (idx === 1) {
        return { idx: 1, kind: 'big', name: '大盲注', target: Math.round(base * 1.5), reward: 4, boss: null, skipTag: game.blindTags[1] };
      }
      const effMult = hasActiveChicot() && boss && boss.mult > 2 ? 2 : boss ? boss.mult : 2;
      return {
        idx: 2,
        kind: boss.id,
        name: 'Boss: ' + boss.name,
        target: Math.round(base * effMult),
        reward: 5,
        boss,
        chicotSealed: hasActiveChicot(),
        skipTag: null
      };
    }

    function activeBoss() {
      if (game.blindIdx !== 2 || hasActiveChicot()) return null;
      return D.BOSS_MAP[game.anteBossId];
    }

    function syncJokerPositions(immediate) {
      if (!L) return;
      const total = Math.max(5, game.jokers.length);
      for (let i = 0; i < game.jokers.length; i++) {
        const slot = L.jokerSlotPos(i, total);
        const jk = game.jokers[i];
        jk.tx = slot.x;
        if (immediate || jk.x === undefined) jk.x = slot.x;
      }
    }

    function syncUpcomingBlindPreview() {
      const nextInfo = getBlindInfo(game.blindIdx);
      const nextBoss = hasActiveChicot() ? null : nextInfo.boss;
      game.targetScore = nextInfo.target;
      game.roundScore = 0;
      game.displayRoundScore = 0;
      game.displayChips = 0;
      game.displayMult = 0;
      game.displayTotal = null;
      game.displayHandName = '--';
      game.displayHandLevel = 0;
      game.handsLeft = nextBoss && nextBoss.hands !== undefined ? nextBoss.hands : getBaseHands();
      game.discardsLeft = nextBoss && nextBoss.discards !== undefined ? nextBoss.discards : getBaseDiscards();
    }

    // Persistent Master Deck helpers (respects Checkered & Abandoned decks)
    function createStandardMasterDeck(deckId) {
      const arr = [];
      const did = deckId || game.deckId || 'red';
      const suits = did === 'checkered' ? ['S', 'S', 'H', 'H'] : D.SUITS;
      for (let s = 0; s < suits.length; s++) {
        for (let r = 2; r <= 14; r++) {
          if (did === 'abandoned' && r >= 11 && r <= 13) continue;
          arr.push({
            masterId: game.masterSeq++,
            rank: r,
            suit: suits[s],
            enhancement: null,
            edition: null,
            seal: null,
            extraChips: 0
          });
        }
      }
      return arr;
    }

    function makeRuntimeCard(mc) {
      const dp = L ? L.deckPos() : { x: 856, y: 350 };
      return {
        id: game.cardSeq++,
        masterId: mc.masterId,
        rank: mc.rank,
        suit: mc.suit,
        enhancement: mc.enhancement || null,
        edition: mc.edition || null,
        seal: mc.seal || null,
        extraChips: mc.extraChips || 0,
        x: dp.x,
        y: dp.y,
        tx: dp.x,
        ty: dp.y,
        rot: 0,
        targetRot: 0,
        scale: 1,
        vScale: 0,
        flipT: 1,
        flash: 0,
        shake: 0,
        hover: 0
      };
    }

    function syncCardToMaster(card) {
      if (!card || !card.masterId) return;
      const mc = game.masterDeck.find((m) => m.masterId === card.masterId);
      if (!mc) return;
      mc.rank = card.rank;
      mc.suit = card.suit;
      mc.enhancement = card.enhancement || null;
      mc.edition = card.edition || null;
      mc.seal = card.seal || null;
      mc.extraChips = card.extraChips || 0;
    }

    function notifyCanioFaceDestroyed() {
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        if (jk.id === 'canio' && !jk.debuffed && !jk.bossDisabled) {
          if (!jk.state) jk.state = { xmult: 1 };
          jk.state.xmult = Math.round(((jk.state.xmult || 1) + 1) * 100) / 100;
          jk.scale = 1.24;
          jk.flash = 0.8;
          const slot = L ? L.jokerSlotPos(i, Math.max(5, game.jokers.length)) : { cx: 300, cy: 76, y: 26, h: 100 };
          spawnPopup(slot.cx, slot.y + slot.h + 4, '卡尼奥 ×' + jk.state.xmult, '#ffffff', {
            bg: '#581c87',
            border: '#e879f9',
            vy: 18
          });
        }
      }
    }

    function removeMasterCard(masterId) {
      const idx = game.masterDeck.findIndex((m) => m.masterId === masterId);
      if (idx >= 0) {
        const removed = game.masterDeck[idx];
        game.masterDeck.splice(idx, 1);
        if (removed && removed.enhancement !== 'stone' && D.FACE_RANKS && D.FACE_RANKS.has(removed.rank)) {
          notifyCanioFaceDestroyed();
        }
      }
      game.deck = game.deck.filter((c) => c.masterId !== masterId);
      game.hand = game.hand.filter((c) => c.masterId !== masterId);
      if (game.packState && game.packState.hand) {
        game.packState.hand = game.packState.hand.filter((c) => c.masterId !== masterId);
      }
    }

    function notifyHologramCardAdded() {
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        if (jk.id === 'hologram') {
          jk.state.xmult = Math.round(((jk.state.xmult || 1) + 0.25) * 100) / 100;
          jk.scale = 1.22;
          jk.flash = 0.7;
          const slot = L ? L.jokerSlotPos(i, Math.max(5, game.jokers.length)) : { cx: 300, cy: 76, y: 26, h: 100 };
          spawnPopup(slot.cx, slot.y + slot.h + 4, '全息图 ×' + jk.state.xmult, '#ffffff', {
            bg: '#0891b2',
            border: '#67e8f9',
            vy: 18
          });
        }
      }
    }

    function addCardToMaster(spec, targetHand) {
      const mc = {
        masterId: game.masterSeq++,
        rank: spec.rank,
        suit: spec.suit,
        enhancement: spec.enhancement || null,
        edition: spec.edition || null,
        seal: spec.seal || null,
        extraChips: spec.extraChips || 0
      };
      game.masterDeck.push(mc);
      notifyHologramCardAdded();
      if (targetHand) {
        const rc = makeRuntimeCard(mc);
        rc.flipT = isReduced() ? 1 : 0;
        rc.scale = 1.12;
        targetHand.push(rc);
        return rc;
      }
      return mc;
    }

    function notifyConstellationPlanet() {
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        if (jk.id === 'constellation') {
          jk.state.xmult = Math.round(((jk.state.xmult || 1) + 0.1) * 100) / 100;
          jk.scale = 1.22;
          jk.flash = 0.7;
          const slot = L ? L.jokerSlotPos(i, Math.max(5, game.jokers.length)) : { cx: 300, cy: 76, y: 26, h: 100 };
          spawnPopup(slot.cx, slot.y + slot.h + 4, '星座 ×' + jk.state.xmult, '#ffffff', {
            bg: '#1d5bbf',
            border: '#7dd3fc',
            vy: 18
          });
        }
      }
    }

    function levelUpHand(handId, x, y) {
      const def = D.HANDS[handId];
      if (!def) return;
      if (def.secret) game.unlockedSecretHands.add(handId);
      const prevLv = game.levels[handId] || 1;
      game.levels[handId] = prevLv + 1;
      const tc = L ? L.tableCenter() : { x: 592, y: 240 };
      const px = x !== undefined ? x : tc.x;
      const py = y !== undefined ? y : tc.y;
      if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, px, py);
      spawnPopup(px, py - 24, def.name + ' Lv.' + prevLv + ' → Lv.' + game.levels[handId], '#ffd166', {
        bg: '#0c2d57',
        border: '#38bdf8',
        big: true
      });
    }

    function addConsumable(kind, id, opts) {
      const negative = !!(opts && opts.negative);
      const cap = getMaxConsumables() + (negative ? 1 : 0);
      if (game.consumables.length >= cap) return false;
      game.consumables.push({ uid: game.consSeq++, kind, id, negative });
      if (kind === 'tarot') discover('tarots', id);
      else if (kind === 'spectral') discover('spectrals', id);
      return true;
    }

    function rollEdition(allowNegative) {
      const mult = game.vouchers.has('glow_up') ? 4 : game.vouchers.has('hone') ? 2 : 1;
      const r = rand();
      if (allowNegative && r < 0.008 * mult) return 'negative';
      if (r < 0.022 * mult) return 'poly';
      if (r < 0.058 * mult) return 'holo';
      if (r < 0.115 * mult) return 'foil';
      return null;
    }

    function rollRandomCardEdition() {
      const r = rand();
      if (r < 0.5) return 'foil';
      if (r < 0.85) return 'holo';
      return 'poly';
    }

    function rollPlanetDef(preferMostPlayed) {
      if (preferMostPlayed) {
        let bestId = 'PAIR';
        let bestCnt = -1;
        const order = D.ALL_HAND_ORDER || D.HAND_ORDER;
        for (let i = 0; i < order.length; i++) {
          const hid = order[i];
          const cnt = game.handPlayCounts[hid] || 0;
          if (cnt > bestCnt) {
            bestCnt = cnt;
            bestId = hid;
          }
        }
        if (D.PLANET_MAP && D.PLANET_MAP[bestId]) return D.PLANET_MAP[bestId];
      }
      const pool = (D.ALL_PLANETS || D.PLANETS).filter((p) => !p.secret || game.unlockedSecretHands.has(p.handId));
      return rngPick(pool);
    }

    function setRunConfig(partial) {
      if (!partial || typeof partial !== 'object') return;
      if (partial.mode === 'standard' || partial.mode === 'challenge') {
        game.runConfig.mode = partial.mode;
      }
      if (partial.challengeId && (!D.CHALLENGE_MAP || D.CHALLENGE_MAP[partial.challengeId])) {
        game.runConfig.challengeId = partial.challengeId;
      }
      if (partial.deckId && (!D.DECK_MAP || D.DECK_MAP[partial.deckId])) {
        game.runConfig.deckId = partial.deckId;
      }
      if (partial.stakeId && (!D.STAKE_MAP || D.STAKE_MAP[partial.stakeId])) {
        game.runConfig.stakeId = partial.stakeId;
      }
      if (typeof partial.customSeed === 'string') {
        game.runConfig.customSeed = PJ.RNG ? PJ.RNG.normalizeSeed(partial.customSeed) : partial.customSeed.trim().toUpperCase().slice(0, 8);
      }
    }

    function openRunSetup(open) {
      game.showCollection = false;
      game.showRunSetup = open !== undefined ? !!open : !game.showRunSetup;
      if (PJ.AUDIO) PJ.AUDIO.select(game.showRunSetup);
    }

    function toggleCollection(open) {
      game.showRunSetup = false;
      game.showCollection = open !== undefined ? !!open : !game.showCollection;
      if (game.showCollection) game.collectionPage = 0;
      if (PJ.AUDIO) PJ.AUDIO.select(game.showCollection);
    }

    function setCollectionTab(tab) {
      game.collectionTab = tab;
      game.collectionPage = 0;
      if (PJ.AUDIO) PJ.AUDIO.select(true);
    }

    function setCollectionPage(page) {
      game.collectionPage = Math.max(0, page);
      if (PJ.AUDIO) PJ.AUDIO.select(true);
    }

    function startNewRun(opts) {
      const o = opts || {};
      const reqChId = o.challengeId !== undefined
        ? o.challengeId
        : game.runConfig.mode === 'challenge'
        ? game.runConfig.challengeId
        : null;
      const chDef = reqChId && D.CHALLENGE_MAP && D.CHALLENGE_MAP[reqChId] ? D.CHALLENGE_MAP[reqChId] : null;
      const deckId = chDef ? chDef.deckId : (o.deckId || game.runConfig.deckId || 'red');
      const stakeId = chDef ? chDef.stakeId : (o.stakeId || game.runConfig.stakeId || 'white');
      const rawSeed = o.seed !== undefined ? o.seed : game.runConfig.customSeed;
      const normSeed = PJ.RNG ? PJ.RNG.normalizeSeed(rawSeed) : String(rawSeed || '').trim().toUpperCase().slice(0, 8);
      const isSeeded = normSeed.length > 0;
      const finalSeed = isSeeded ? normSeed : PJ.RNG ? PJ.RNG.randomSeedCode() : 'PIXELJKR';

      game.challengeId = chDef ? chDef.id : null;
      game.deckId = D.DECK_MAP && D.DECK_MAP[deckId] ? deckId : 'red';
      game.stakeId = D.STAKE_MAP && D.STAKE_MAP[stakeId] ? stakeId : 'white';
      game.seed = finalSeed;
      game.seeded = isSeeded;
      game.rng = PJ.RNG ? PJ.RNG.createRng(finalSeed) : { next: Math.random, shuffle, pick: pickOne, getState: () => 1, setState: () => {} };
      if (!chDef) {
        game.runConfig.deckId = game.deckId;
        game.runConfig.stakeId = game.stakeId;
      }

      game.endless = false;
      game.runEndedRecorded = false;
      game.lastBuildTitle = null;
      game.lastRunMedal = null;
      game.bossDisabledJokerIdx = -1;
      game.tarotsUsedCount = 0;
      game.grosMichelExtinct = false;
      game.lastUsedConsumable = null;
      game.roundPlayedHandTypes = [];
      game.bossBanner = null;
      game.cashoutSoundStep = 0;
      game.ante = 1;
      game.blindIdx = 0;
      game.vouchers = new Set();
      game.anteBossId = pickBoss(null, 1);
      game.anteVoucherId = rollAnteVoucher();
      game.blindTags = rollAnteSkipTags();
      game.skippedBlinds = [false, false];
      game.activeTags = [];
      game.money = chDef && chDef.startMoney !== undefined ? chDef.startMoney : (game.deckId === 'yellow' ? 14 : 4);
      game.jokers = [];
      if (chDef && Array.isArray(chDef.startJokers)) {
        chDef.startJokers.forEach((spec, idx) => {
          const slot = L ? L.jokerSlotPos(idx, 5) : { x: 264 };
          game.jokers.push(makeJokerInstance(spec.id, spec.edition || null, slot.x, spec.stickers || []));
        });
        syncJokerPositions(true);
      }
      game.consumables = [];
      if (game.deckId === 'ghost') {
        addConsumable('spectral', 'aura');
      }
      game.unlockedSecretHands = new Set();
      game.handSizePenalty = 0;
      game.glassBrokenCount = 0;
      resetLevels();
      game.masterDeck = createStandardMasterDeck(game.deckId);
      if (chDef && chDef.halfDeck) {
        // Keep 26 distinct cards (one S + one H per rank 2..A)
        const kept = [];
        const seen = new Set();
        for (let i = 0; i < game.masterDeck.length; i++) {
          const mc = game.masterDeck[i];
          const key = mc.suit + '_' + mc.rank;
          if (!seen.has(key)) {
            seen.add(key);
            kept.push(mc);
          }
        }
        game.masterDeck = kept;
      }
      if (chDef && chDef.glassCount > 0) {
        const pool = rngShuffle(game.masterDeck.slice());
        for (let i = 0; i < Math.min(chDef.glassCount, pool.length); i++) {
          pool[i].enhancement = 'glass';
        }
      }
      game.deck = [];
      game.hand = [];
      game.playedCards = [];
      game.bestHand = 0;
      game.handsPlayedTotal = 0;
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.selectedJokerIdx = -1;
      game.selectedConsumableIdx = -1;
      game.showHandTable = false;
      game.showMenu = false;
      game.showDeckOverlay = false;
      game.showRunSetup = false;
      game.showCollection = false;
      game.packState = null;
      game.phase = 'select';
      game.queue = [];
      game.popups = [];
      game.fx = [];
      if (game.vfx) {
        game.vfx.particles = [];
        game.vfx.flyCards = [];
        game.vfx.ghostCards = [];
        game.vfx.arcs = [];
        game.vfx.onFire = false;
      }
      game.roundRoll = null;
      game.pendingOutcome = null;
      if (PJ.PROFILE) PJ.PROFILE.recordRunStart(game.seeded, game._profileStorage || game._storage);
      syncUpcomingBlindPreview();
      setState('blindSelect');
      persistRun();
    }

    function resumeSavedRun(storage) {
      if (!PJ.SAVE) return false;
      const store = storage || game._storage;
      const data = PJ.SAVE.loadRun(store);
      if (!data) return false;

      game.deckId = data.deckId || 'red';
      game.stakeId = data.stakeId || 'white';
      game.challengeId = data.challengeId || null;
      game.seed = data.seed || 'PIXELJKR';
      game.seeded = !!data.seeded;
      game.rng = PJ.RNG
        ? PJ.RNG.createRng(typeof data.rngState === 'number' ? data.rngState : game.seed)
        : { next: Math.random, shuffle, pick: pickOne, getState: () => 1, setState: () => {} };
      game.bossDisabledJokerIdx = typeof data.bossDisabledJokerIdx === 'number' ? data.bossDisabledJokerIdx : -1;
      game.tarotsUsedCount = Number(data.tarotsUsedCount) || 0;
      game.grosMichelExtinct = !!data.grosMichelExtinct;
      game.lastUsedConsumable = data.lastUsedConsumable ? { ...data.lastUsedConsumable } : null;
      game.roundPlayedHandTypes = Array.isArray(data.roundPlayedHandTypes) ? data.roundPlayedHandTypes.slice() : [];
      game.bossBanner = null;
      game.cashoutSoundStep = 99;
      game.runEndedRecorded = false;
      game.lastBuildTitle = null;
      game.lastRunMedal = null;

      game.endless = !!data.endless;
      game.ante = data.ante;
      game.blindIdx = data.blindIdx;
      game.anteBossId = data.anteBossId;
      game.anteVoucherId = data.anteVoucherId || null;
      game.money = data.money;
      game.handSizePenalty = data.handSizePenalty || 0;
      game.handLimit = data.handLimit || getBaseHandLimit();
      game.handsLeft = data.handsLeft;
      game.discardsLeft = data.discardsLeft;
      game.handsPlayedInRound = data.handsPlayedInRound || 0;
      game.discardsUsedInRound = data.discardsUsedInRound || 0;
      game.glassBrokenCount = data.glassBrokenCount || 0;
      game.targetScore = data.targetScore;
      game.roundScore = data.roundScore || 0;
      game.displayRoundScore = game.roundScore;
      game.displayChips = 0;
      game.displayMult = 0;
      game.displayTotal = null;
      game.displayHandName = '--';
      game.displayHandLevel = 0;
      game.bestHand = data.bestHand || 0;
      game.handsPlayedTotal = data.handsPlayedTotal || 0;
      game.lastPlayedHandType = data.lastPlayedHandType || 'HIGH';
      game.sortMode = data.sortMode || 'rank';
      game.rerollCost = data.rerollCost || getBaseRerollCost();
      game.cardSeq = Math.max(1, data.cardSeq || 1);
      game.masterSeq = Math.max(1, data.masterSeq || 1);
      game.consSeq = Math.max(1, data.consSeq || 1);

      game.vouchers = new Set((data.vouchers || []).filter((vid) => !D.VOUCHER_MAP || !!D.VOUCHER_MAP[vid]));
      game.unlockedSecretHands = new Set(data.unlockedSecretHands || []);
      game.activeTags = (data.activeTags || []).filter((tid) => !D.SKIP_TAG_MAP || !!D.SKIP_TAG_MAP[tid]);
      game.blindTags = Array.isArray(data.blindTags) ? data.blindTags.slice(0, 2) : rollAnteSkipTags();
      game.skippedBlinds = Array.isArray(data.skippedBlinds) ? [!!data.skippedBlinds[0], !!data.skippedBlinds[1]] : [false, false];

      resetLevels();
      if (data.levels) {
        Object.keys(data.levels).forEach((k) => { game.levels[k] = data.levels[k]; });
      }
      if (data.handPlayCounts) {
        Object.keys(data.handPlayCounts).forEach((k) => { game.handPlayCounts[k] = data.handPlayCounts[k]; });
      }

      game.masterDeck = (data.masterDeck || []).map((c) => ({
        masterId: c.masterId,
        rank: c.rank,
        suit: c.suit,
        enhancement: c.enhancement || null,
        edition: c.edition || null,
        seal: c.seal || null,
        extraChips: c.extraChips || 0
      }));
      game.deck = (data.deck || []).map(hydrateRuntimeCard);
      game.hand = (data.hand || []).map(hydrateRuntimeCard);
      game.playedCards = [];

      game.jokers = (data.jokers || []).map((raw, i) => {
        const slot = L ? L.jokerSlotPos(i, Math.max(5, data.jokers.length)) : { x: 264 };
        const inst = makeJokerInstance(raw.id, raw.edition, slot.x, raw.stickers || []);
        const def = D.JOKER_MAP[raw.id];
        inst.state = Object.assign(def && def.initState ? def.initState() : {}, raw.state || {});
        inst.sellBonus = raw.sellBonus || 0;
        inst.perishRounds = raw.perishRounds !== undefined ? raw.perishRounds : inst.perishRounds;
        inst.debuffed = !!raw.debuffed;
        inst.bossDisabled = !!raw.bossDisabled;
        inst.faceDown = !!raw.faceDown;
        inst.scale = 1;
        inst.shake = 0;
        inst.flash = 0;
        return inst;
      });
      syncJokerPositions(true);

      game.consumables = (data.consumables || []).map((c) => ({ uid: c.uid, kind: c.kind, id: c.id, negative: !!c.negative }));
      game.shopItems = (data.shopItems || []).map((it) => ({ ...it }));
      game.shopVoucher = data.shopVoucher ? { ...data.shopVoucher } : null;
      game.shopPacks = (data.shopPacks || []).map((pk) => ({ ...pk }));
      syncLegacyShopAliases();

      game.cashoutInfo = data.cashoutInfo ? { ...data.cashoutInfo } : null;
      game.cashoutRevealT = data.state === 'cashout' ? 1 : 0;

      if (data.packState) {
        const ps = data.packState;
        game.packState = {
          packId: ps.packId,
          name: ps.name,
          picksLeft: ps.picksLeft,
          needsHand: !!ps.needsHand,
          options: (ps.options || []).map((opt) =>
            opt.kind === 'card' && opt.card ? { kind: 'card', picked: !!opt.picked, card: hydrateRuntimeCard(opt.card) } : { ...opt }
          ),
          hand: (ps.hand || []).map(hydrateRuntimeCard),
          selectedHandIds: new Set(),
          hint: ps.hint || '',
          returnState: ps.returnState || 'shop',
          openAnimT: 0
        };
      } else {
        game.packState = null;
      }

      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.selectedJokerIdx = -1;
      game.selectedConsumableIdx = -1;
      game.showHandTable = false;
      game.showMenu = false;
      game.showDeckOverlay = false;
      game.phase = 'select';
      game.queue = [];
      game.popups = [];
      game.fx = [];
      if (game.vfx) {
        game.vfx.particles = [];
        game.vfx.flyCards = [];
        game.vfx.onFire = false;
      }
      game.roundRoll = null;
      game.pendingOutcome = null;

      setState(data.state);
      layoutHand();
      for (let i = 0; i < game.hand.length; i++) {
        game.hand[i].x = game.hand[i].tx;
        game.hand[i].y = game.hand[i].ty;
        game.hand[i].rot = game.hand[i].targetRot || 0;
      }
      if (game.packState && game.packState.hand) {
        for (let i = 0; i < game.packState.hand.length; i++) {
          const c = game.packState.hand[i];
          c.x = c.tx;
          c.y = c.ty;
          c.rot = c.targetRot || 0;
        }
      }
      if (data.state === 'play') updatePreview();
      return true;
    }

    function returnToTitle() {
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.selectedJokerIdx = -1;
      game.selectedConsumableIdx = -1;
      game.showHandTable = false;
      game.showMenu = false;
      game.showDeckOverlay = false;
      game.packState = null;
      game.phase = 'select';
      game.queue = [];
      game.popups = [];
      game.fx = [];
      if (game.vfx) {
        game.vfx.particles = [];
        game.vfx.flyCards = [];
        game.vfx.onFire = false;
      }
      game.roundRoll = null;
      game.pendingOutcome = null;
      setState('title');
      if (PJ.AUDIO) PJ.AUDIO.select(false);
    }

    function toggleMenu() {
      if (game.showRunSetup) {
        game.showRunSetup = false;
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        return;
      }
      if (game.showCollection) {
        game.showCollection = false;
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        return;
      }
      if (game.showDeckOverlay) {
        game.showDeckOverlay = false;
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        return;
      }
      if (game.showHandTable) {
        game.showHandTable = false;
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        return;
      }
      if (game.state === 'title') return;
      game.showMenu = !game.showMenu;
      pulseKey('menu');
      if (PJ.AUDIO) PJ.AUDIO.select(game.showMenu);
    }

    function toggleDeckOverlay(mode) {
      if (game.state === 'title') return;
      if (mode) {
        game.deckOverlayMode = mode;
        game.showDeckOverlay = true;
      } else {
        game.showDeckOverlay = !game.showDeckOverlay;
        if (game.showDeckOverlay) {
          game.deckOverlayMode = game.state === 'play' ? 'remaining' : 'full';
        }
      }
      if (PJ.AUDIO) PJ.AUDIO.select(game.showDeckOverlay);
    }

    function buildRoundDeck() {
      const cards = game.masterDeck.map((mc) => makeRuntimeCard(mc));
      return rngShuffle(cards);
    }

    function layoutCardRow(cards, selSet, opts) {
      const n = cards.length;
      if (n === 0 || !L) return;
      for (let i = 0; i < n; i++) {
        const c = cards[i];
        const pos = L.handCardLayout(i, n, selSet.has(c.id), opts);
        c.tx = pos.tx;
        c.ty = pos.ty;
        c.targetRot = pos.rot;
      }
    }

    function layoutHand() {
      layoutCardRow(game.hand, game.selectedIds);
      if (game.packState && game.packState.hand) {
        const packCompact = !!(L && L.isPortrait && L.isPortrait() && game.packState.options && game.packState.options.length >= 4);
        layoutCardRow(game.packState.hand, game.packState.selectedHandIds, { packCompact });
      }
    }

    function layoutPlayed() {
      const n = game.playedCards.length;
      if (n === 0 || !L) return;
      for (let i = 0; i < n; i++) {
        const c = game.playedCards[i];
        const pos = L.playedCardLayout(i, n);
        c.tx = pos.tx;
        c.ty = pos.ty;
        c.targetRot = 0;
      }
    }

    function sortCards(arr, mode) {
      const suitOrder = { S: 0, H: 1, C: 2, D: 3 };
      if (mode === 'rank') {
        arr.sort((a, b) => {
          const ar = a.enhancement === 'stone' ? 0 : a.rank;
          const br = b.enhancement === 'stone' ? 0 : b.rank;
          return br !== ar ? br - ar : suitOrder[a.suit] - suitOrder[b.suit];
        });
      } else {
        arr.sort((a, b) => {
          const as = a.enhancement === 'stone' ? 9 : suitOrder[a.suit];
          const bs = b.enhancement === 'stone' ? 9 : suitOrder[b.suit];
          return as !== bs ? as - bs : b.rank - a.rank;
        });
      }
    }

    function sortHand(mode) {
      if (mode) game.sortMode = mode;
      if (game.sortMode === 'rank' || game.sortMode === 'suit') {
        sortCards(game.hand, game.sortMode);
        if (game.packState && game.packState.hand) {
          sortCards(game.packState.hand, game.sortMode);
        }
      }
      layoutHand();
      if (mode) persistRun();
    }

    function reorderHandCard(fromIdx, toIdx) {
      let arr = null;
      if (game.state === 'pack' && game.packState && game.packState.needsHand) {
        arr = game.packState.hand;
      } else if (game.state === 'play' && game.phase === 'select') {
        arr = game.hand;
      }
      if (!arr || arr.length < 2) return false;
      if (fromIdx < 0 || fromIdx >= arr.length || toIdx < 0 || toIdx >= arr.length || fromIdx === toIdx) {
        return false;
      }
      const moved = arr.splice(fromIdx, 1)[0];
      arr.splice(toIdx, 0, moved);
      game.sortMode = 'custom';
      layoutHand();
      if (game.state === 'play') updatePreview();
      if (PJ.AUDIO) PJ.AUDIO.select(true);
      persistRun();
      return true;
    }

    function updatePreview() {
      if (game.phase === 'busy') return;
      const sel = game.hand.filter((c) => game.selectedIds.has(c.id));
      if (sel.length === 0) {
        game.displayHandName = '--';
        game.displayHandLevel = 0;
        game.displayChips = 0;
        game.displayMult = 0;
        game.displayTotal = null;
        game.previewScoringIds.clear();
        return;
      }
      const rules = PJ.POKER.extractRules(game.jokers);
      const evalRes = PJ.POKER.evaluateHand(sel, rules);
      const handDef = D.HANDS[evalRes.type];
      const level = game.levels[evalRes.type] || 1;
      let chips = handDef.chips + (level - 1) * handDef.upChips;
      let mult = handDef.mult + (level - 1) * handDef.upMult;
      const boss = activeBoss();
      if (boss && boss.halveBase) {
        chips = Math.max(1, Math.floor(chips / 2));
        mult = Math.max(1, Math.floor(mult / 2));
      }
      game.displayHandName = handDef.name;
      game.displayHandLevel = level;
      game.displayChips = chips;
      game.displayMult = mult;
      game.displayTotal = null;
      game.previewScoringIds = new Set(evalRes.scoring.map((c) => c.id));
    }

    function drawOneCard() {
      if (game.deck.length === 0 || game.hand.length >= game.handLimit) return false;
      const dp = L ? L.deckPos() : { x: 856, y: 350 };
      const card = game.deck.pop();
      card.x = dp.x;
      card.y = dp.y;
      card.flipT = isReduced() ? 1 : 0;
      card.scale = 0.88;
      card.vScale = 2.2;
      game.hand.push(card);
      if (game.sortMode === 'rank' || game.sortMode === 'suit') {
        sortHand(game.sortMode);
      } else {
        layoutHand();
      }
      return true;
    }

    function enqueueDeal(count, onDone) {
      for (let i = 0; i < count; i++) {
        game.queue.push({
          wait: 0.055,
          fn() {
            if (drawOneCard()) {
              if (PJ.AUDIO && PJ.AUDIO.deal) PJ.AUDIO.deal();
            }
          }
        });
      }
      game.queue.push({
        wait: 0.05,
        fn() {
          if (onDone) onDone();
        }
      });
    }

    function fx(name, x, y, opts) {
      if (PJ.FX) PJ.FX.spawn(game, name, x, y, opts);
    }

    function spawnPopup(x, y, text, color, opts) {
      const o = opts || {};
      let px = x;
      let py = y;
      // Stagger overlapping popups during rapid retriggers so pill badges fan out with zero vertical clip
      let nearCount = 0;
      for (let i = game.popups.length - 1; i >= 0; i--) {
        const p = game.popups[i];
        if (p.life > p.maxLife - 0.44 && Math.abs(p.x - px) < 52 && Math.abs(p.y - py) < 30) {
          nearCount++;
        }
      }
      if (nearCount > 0) {
        const dir = nearCount % 2 === 1 ? 1 : -1;
        px += dir * Math.min(26, 10 + (nearCount - 1) * 5);
        py += (o.vy > 0 ? 1 : -1) * Math.min(78, nearCount * 26);
      }
      const maxLife = o.life || 0.86;
      game.popups.push({
        x: px,
        y: py,
        vy: o.vy !== undefined ? o.vy : -30,
        text,
        color,
        bg: o.bg || null,
        border: o.border || '#090c12',
        big: !!o.big,
        scale: 0.4,
        life: maxLife,
        maxLife
      });
    }

    function startBlind(idx) {
      if (idx !== game.blindIdx) return;
      const info = getBlindInfo(idx);
      const rawB = info.boss;
      if (rawB) discover('bosses', rawB.id);
      const boss = hasActiveChicot() ? null : rawB;
      setState('play');
      game.phase = 'busy';
      game.targetScore = info.target;
      game.roundScore = 0;
      game.displayRoundScore = 0;
      game.displayChips = 0;
      game.displayMult = 0;
      game.displayTotal = null;
      game.displayHandName = '--';
      game.displayHandLevel = 0;
      game.handsLeft = boss && boss.hands !== undefined ? boss.hands : getBaseHands();
      game.discardsLeft = boss && boss.discards !== undefined ? boss.discards : getBaseDiscards();
      game.handLimit = Math.max(3, getBaseHandLimit() + (boss && boss.handDelta ? boss.handDelta : 0));
      game.handsPlayedInRound = 0;
      game.discardsUsedInRound = 0;
      game.roundPlayedHandTypes = [];
      game.deck = buildRoundDeck();
      game.hand = [];
      game.playedCards = [];
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.queue = [];
      game.popups = [];
      game.fx = [];
      game.roundRoll = null;
      clearBossDisabled();
      clearBossFaceDown();

      if (rawB && hasActiveChicot() && L) {
        const tc = L.tableCenter();
        game.bossBanner = {
          title: '★ 奇科已封印 Boss: ' + rawB.name,
          desc: '本回合 Boss 负面效果全部无效',
          color: '#a855f7',
          bg: '#241038',
          t: 0,
          dur: 1.05
        };
        if (game.vfx && PJ.VFX) PJ.VFX.burstBossSigil(game.vfx, tc.x, L.PLAYED_STAGE.y + L.PLAYED_STAGE.h / 2, '#c084fc');
        if (PJ.AUDIO && PJ.AUDIO.foil) PJ.AUDIO.foil();
      } else if (boss && L) {
        const tc = L.tableCenter();
        game.bossBanner = {
          title: '⚠ BOSS 降临: ' + boss.name,
          desc: boss.desc,
          color: '#ef4444',
          bg: '#2b0e16',
          t: 0,
          dur: 1.15
        };
        if (PJ.AUDIO && PJ.AUDIO.bossIntro) PJ.AUDIO.bossIntro();
        if (game.vfx && PJ.VFX) {
          PJ.VFX.burstBossSigil(game.vfx, tc.x, L.PLAYED_STAGE.y + L.PLAYED_STAGE.h / 2, '#ef4444');
          PJ.VFX.shake(game.vfx, 5, 0.3, isReduced());
          PJ.VFX.flash(game.vfx, '#e63946', 0.16, 0.22, isReduced());
        }
        if (boss.shuffleJokers && game.jokers.length > 0) {
          if (game.jokers.length > 1) rngShuffle(game.jokers);
          if (boss.flipJokers) {
            for (let ji = 0; ji < game.jokers.length; ji++) {
              game.jokers[ji].faceDown = true;
            }
          }
          syncJokerPositions(false);
          spawnPopup(tc.x, L.PLAYED_STAGE.y + 12, '琥珀橡果翻面打乱了小丑!', '#fbbf24', { bg: '#451a03', border: '#f59e0b', big: true });
        }
        applyCrimsonHeart();
      } else {
        game.bossBanner = null;
      }

      enqueueDeal(game.handLimit, () => {
        game.phase = 'select';
        updatePreview();
        persistRun();
      });
    }

    function skipBlind(idx) {
      if (game.state !== 'blindSelect' || idx !== game.blindIdx || idx >= 2) return false;
      const tagId = game.blindTags[idx];
      const tagDef = tagId && D.SKIP_TAG_MAP && D.SKIP_TAG_MAP[tagId];
      game.skippedBlinds[idx] = true;
      game.blindIdx++;
      syncUpcomingBlindPreview();
      if (PJ.AUDIO) PJ.AUDIO.buy();

      if (tagDef) {
        const tc = L ? L.tableCenter() : { x: 592, y: 268 };
        const popY = L && L.isPortrait && L.isPortrait() ? L.PLAYED_STAGE.y + 20 : 152;
        spawnPopup(tc.x, popY, '获得 ' + tagDef.name + '!', tagDef.color, {
          bg: '#161e2c',
          border: tagDef.color,
          big: true
        });

        if (tagDef.timing === 'immediate') {
          if (tagDef.id === 'economy_tag') {
            const gain = Math.min(40, game.money);
            game.money += gain;
            coinBurst(tc.x, tc.y, Math.min(12, Math.max(4, gain)));
          } else if (tagDef.id === 'charm_tag') {
            openPack('arcana', 'blindSelect', { choices: 5, picks: 2, name: '超大秘术包' });
          } else if (tagDef.id === 'meteor_tag') {
            openPack('celestial', 'blindSelect', { choices: 3, picks: 1, name: '天体包' });
          }
        } else {
          game.activeTags.push(tagDef.id);
        }
      }
      persistRun();
      return true;
    }

    function toggleCard(cardId) {
      if (game.state === 'pack' && game.packState && game.packState.needsHand) {
        const set = game.packState.selectedHandIds;
        const card = game.packState.hand.find((c) => c.id === cardId);
        if (set.has(cardId)) {
          set.delete(cardId);
          if (card) { card.scale = 0.96; card.vScale = 1.6; }
          if (PJ.AUDIO) PJ.AUDIO.select(false);
        } else if (set.size < 3) {
          set.add(cardId);
          if (card) { card.scale = 1.1; card.vScale = 1.8; }
          if (PJ.AUDIO) PJ.AUDIO.select(true);
        }
        layoutHand();
        return;
      }

      if (game.state !== 'play' || game.phase !== 'select') return;
      const card = game.hand.find((c) => c.id === cardId);
      if (game.selectedIds.has(cardId)) {
        game.selectedIds.delete(cardId);
        if (card) { card.scale = 0.96; card.vScale = 1.6; }
        if (PJ.AUDIO) PJ.AUDIO.select(false);
      } else if (game.selectedIds.size < 5) {
        game.selectedIds.add(cardId);
        if (card) { card.scale = 1.1; card.vScale = 1.8; }
        if (PJ.AUDIO) PJ.AUDIO.select(true);
      }
      layoutHand();
      updatePreview();
    }

    function clearSelection() {
      if (game.state === 'pack' && game.packState) {
        if (game.packState.selectedHandIds.size > 0) {
          game.packState.selectedHandIds.clear();
          layoutHand();
          if (PJ.AUDIO) PJ.AUDIO.select(false);
        }
        return;
      }
      if (game.state !== 'play' || game.phase !== 'select') return;
      if (game.selectedIds.size > 0) {
        game.selectedIds.clear();
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        layoutHand();
        updatePreview();
      }
    }

    function canPlaySelected() {
      if (game.state !== 'play' || game.phase !== 'select') return false;
      if (game.handsLeft <= 0 || game.selectedIds.size === 0) return false;
      const boss = activeBoss();
      if (boss && boss.exactFive && game.selectedIds.size !== 5) return false;
      return true;
    }

    function canDiscardSelected() {
      if (game.state !== 'play' || game.phase !== 'select') return false;
      return game.discardsLeft > 0 && game.selectedIds.size > 0 && game.selectedIds.size <= 5;
    }

    function igniteOnFire(ratio) {
      if (!game.vfx) return;
      const pwr = ratio && ratio > 1 ? Math.min(1.45, 0.95 + Math.log10(ratio + 1) * 0.35) : 1;
      game.vfx.onFirePower = Math.max(game.vfx.onFirePower || 1, pwr);
      if (game.vfx.onFire) return;
      game.vfx.onFire = true;
    }

    function finishRoundOutcome() {
      if (PJ.FX) PJ.FX.stopTag(game, 'onfire');
      if (game.vfx) {
        game.vfx.onFire = false;
        game.vfx.onFirePower = 1;
      }

      // Apply pending post-hand masterDeck mutations (Glass shatters, Hiker, Vampire, Midas)
      if (game.pendingOutcome && game.pendingOutcome.res && !game.pendingOutcome.mutationsApplied) {
        applyScoreMutations(game.pendingOutcome.res);
        game.pendingOutcome.mutationsApplied = true;
      }

      game.playedCards = [];
      game.displayTotal = null;
      game.roundRoll = null;
      game.displayRoundScore = game.roundScore;
      const info = getBlindInfo(game.blindIdx);

      if (game.roundScore >= game.targetScore) {
        if (PJ.AUDIO) PJ.AUDIO.win();
        const tc = L ? L.tableCenter() : { x: 592, y: 268 };
        const isP = !!(L && L.isPortrait && L.isPortrait());
        if (game.vfx && PJ.VFX) {
          PJ.VFX.burstWinConfetti(game.vfx, tc.x, isP ? 460 : 210, isP ? 320 : 480);
          PJ.VFX.shake(game.vfx, 5.5, 0.3, isReduced());
          PJ.VFX.flash(game.vfx, '#ffd166', 0.2, 0.2, isReduced());
        }

        clearBossDisabled();
        clearBossFaceDown();

        // End-of-round held cards (Gold Card +$3, Blue Seal Planet spawn) — Mime is now Blueprint/Brainstorm copyable!
        const mimeSlots = getEffectiveJokerSlots((def) => def.id === 'mime');
        const mimeCount = mimeSlots.length;
        let goldBonus = 0;
        for (let i = 0; i < game.hand.length; i++) {
          const hc = game.hand[i];
          const trigs = 1 + (hc.seal === 'red' ? 1 : 0) + mimeCount;
          if (hc.enhancement === 'gold') goldBonus += 3 * trigs;
          if (hc.seal === 'blue') {
            const pDef = D.PLANET_MAP && D.PLANET_MAP[game.lastPlayedHandType];
            if (pDef) {
              for (let t = 0; t < trigs; t++) addConsumable('planet', pDef.id);
            }
          }
        }

        // Golden Joker is now Blueprint/Brainstorm copyable too!
        let jokerBonus = 0;
        const goldSlots = getEffectiveJokerSlots((def) => !!def.roundEndMoney);
        goldSlots.forEach((s) => { jokerBonus += s.def.roundEndMoney; });

        const oddsMult = PJ.POKER ? (PJ.POKER.extractRules(game.jokers).oddsMult || 1) : 1;
        let rentalFee = 0;
        const extinctIndices = [];
        for (let i = 0; i < game.jokers.length; i++) {
          const jk = game.jokers[i];
          const def = D.JOKER_MAP[jk.id];
          if (!jk.debuffed) {
            if (def && def.roundEndSellBonus) jk.sellBonus = (jk.sellBonus || 0) + def.roundEndSellBonus;
            // Gros Michel (1/6) / Cavendish (1/1000) extinction roll (eternal cannot be destroyed)
            const isEternal = !!(jk.stickers && jk.stickers.includes('eternal'));
            if (!isEternal && def && def.extinctChance && rand() < Math.min(1, def.extinctChance * oddsMult)) {
              extinctIndices.push(i);
            }
          }
          // Perishable sticker countdown
          if (jk.stickers && jk.stickers.includes('perishable') && !jk.debuffed) {
            jk.perishRounds = Math.max(0, (jk.perishRounds || 0) - 1);
            if (jk.perishRounds <= 0) {
              jk.debuffed = true;
              const slot = L ? L.jokerSlotPos(i, Math.max(5, game.jokers.length)) : { cx: 300, y: 26, h: 100 };
              spawnPopup(slot.cx, slot.y + slot.h + 4, '易腐失效!', '#7dd3fc', { bg: '#1e293b', border: '#38bdf8', vy: 18 });
            }
          }
          // Rental sticker end-of-round fee ($3 each)
          if (jk.stickers && jk.stickers.includes('rental')) {
            rentalFee += 3;
          }
        }

        // Remove extinct bananas right-to-left
        for (let ei = extinctIndices.length - 1; ei >= 0; ei--) {
          const idx = extinctIndices[ei];
          const jk = game.jokers[idx];
          const def = D.JOKER_MAP[jk.id];
          const slot = L ? L.jokerSlotPos(idx, Math.max(5, game.jokers.length)) : { cx: 300, cy: 76, y: 26, h: 100 };
          if (def && def.unlocksCavendish) game.grosMichelExtinct = true;
          game.jokers.splice(idx, 1);
          if (game.vfx && PJ.VFX) PJ.VFX.burstPoof(game.vfx, slot.cx, slot.cy, '#fde047');
          if (PJ.AUDIO && PJ.AUDIO.nope) PJ.AUDIO.nope();
          spawnPopup(slot.cx, slot.y + slot.h + 6, (def ? def.short : '香蕉') + ' 绝种!', '#fde047', {
            bg: '#422006',
            border: '#facc15',
            big: true,
            vy: 18
          });
        }
        if (extinctIndices.length > 0) syncJokerPositions(false);

        let tagBonus = 0;
        if (game.blindIdx === 2) {
          for (let i = game.activeTags.length - 1; i >= 0; i--) {
            if (game.activeTags[i] === 'investment_tag') {
              tagBonus += 25;
              game.activeTags.splice(i, 1);
            }
          }
        }

        const interest = Math.min(getMaxInterest(), Math.floor(game.money / 5));
        const handsBonus = game.handsLeft;
        const extraBonus = goldBonus + jokerBonus + tagBonus;
        const totalEarn = info.reward + handsBonus + interest + extraBonus - rentalFee;
        game.cashoutInfo = {
          blindName: info.name,
          blindKind: info.kind,
          reward: info.reward,
          handsBonus,
          interest,
          extraBonus,
          goldBonus,
          jokerBonus,
          tagBonus,
          rentalFee,
          total: totalEarn
        };
        game.cashoutRevealT = 0;
        game.cashoutSoundStep = 0;
        setState('cashout');
        game.phase = 'select';
        game.pendingOutcome = null;
        persistRun();
        return;
      }

      if (game.handsLeft <= 0 || (game.hand.length === 0 && game.deck.length === 0)) {
        clearBossDisabled();
        clearBossFaceDown();
        if (PJ.AUDIO) PJ.AUDIO.lose();
        setState('gameover');
        game.phase = 'select';
        game.pendingOutcome = null;
        return;
      }

      applyCrimsonHeart();
      const need = Math.min(game.handLimit - game.hand.length, game.deck.length);
      if (need > 0) {
        enqueueDeal(need, () => {
          if (game.hand.length === 0 && game.deck.length === 0) {
            if (PJ.AUDIO) PJ.AUDIO.lose();
            setState('gameover');
          }
          game.phase = 'select';
          updatePreview();
          if (game.state === 'play') persistRun();
        });
      } else {
        game.phase = 'select';
        updatePreview();
        persistRun();
      }
      game.pendingOutcome = null;
    }

    function applyScoreMutations(res) {
      // Midas Mask gold conversions -> sync to masterDeck
      if (res.midasCardIds && res.midasCardIds.length > 0) {
        res.midasCardIds.forEach((cid) => {
          const c = game.playedCards.find((x) => x.id === cid);
          if (c) syncCardToMaster(c);
        });
      }
      // Vampire stripped enhancements -> sync to masterDeck
      if (res.strippedCardIds && res.strippedCardIds.length > 0) {
        res.strippedCardIds.forEach((cid) => {
          const c = game.playedCards.find((x) => x.id === cid);
          if (c) syncCardToMaster(c);
        });
      }
      // Hiker permanent extraChips -> sync to masterDeck
      if (res.hikerUpgrades && res.hikerUpgrades.length > 0) {
        res.hikerUpgrades.forEach((u) => {
          const mc = game.masterDeck.find((m) => m.masterId === u.masterId);
          if (mc) mc.extraChips = (mc.extraChips || 0) + u.add;
        });
      }
      // Glass shatter -> permanently destroy from masterDeck & burst sharp glass shards!
      if (res.shatterCardIds && res.shatterCardIds.length > 0) {
        if (PJ.AUDIO && PJ.AUDIO.shatter) PJ.AUDIO.shatter();
        res.shatterCardIds.forEach((cid) => {
          const c = game.playedCards.find((x) => x.id === cid);
          if (c) {
            game.glassBrokenCount++;
            const cw = L ? L.CARD_W : 68;
            const ch = L ? L.CARD_H : 96;
            if (game.vfx && PJ.VFX) PJ.VFX.burstGlass(game.vfx, c.tx + cw / 2, c.ty + ch / 2);
            spawnPopup(c.tx + cw / 2, c.ty, '玻璃碎裂!', '#bae6fd', { bg: '#1e293b', border: '#38bdf8' });
            removeMasterCard(c.masterId);
          }
        });
      }
    }

    function playSelected() {
      if (!canPlaySelected()) return;
      pulseKey('play');
      game.showDeckOverlay = false;
      game.selectedJokerIdx = -1;
      game.selectedConsumableIdx = -1;
      game.phase = 'busy';
      game.handsLeft--;
      game.handsPlayedTotal++;
      if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'hands', 0.9);

      const sel = game.hand.filter((c) => game.selectedIds.has(c.id));
      game.hand = game.hand.filter((c) => !game.selectedIds.has(c.id));
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.playedCards = sel;

      // DNA Joker (Blueprint & Brainstorm copyable!): first hand of round with exactly 1 card -> permanently clone & add to hand!
      const tcPlay = L ? L.tableCenter() : { x: 592, y: 268 };
      const stageTopY = L ? L.PLAYED_STAGE.y : 174;
      if (game.handsPlayedInRound === 0 && sel.length === 1) {
        const dnaSlots = getEffectiveJokerSlots((def) => !!def.onFirstSinglePlay);
        dnaSlots.forEach((entry) => {
          addCardToMaster(sel[0], game.hand);
          entry.joker.scale = 1.24;
          entry.joker.flash = 0.8;
          const jSlot = L ? L.jokerSlotPos(entry.slotIndex, Math.max(5, game.jokers.length)) : { cx: tcPlay.x, y: 26, h: 100 };
          spawnPopup(jSlot.cx, jSlot.y + jSlot.h + 6, entry.isCopy ? '复制 DNA!' : 'DNA 克隆!', '#67e8f9', { bg: '#0c273b', border: '#38bdf8', big: true, vy: 18 });
        });
        if (dnaSlots.length > 0 && (game.sortMode === 'rank' || game.sortMode === 'suit')) sortHand(game.sortMode);
      }
      game.handsPlayedInRound++;

      const bossNow = activeBoss();

      // Tooth Boss: pay $1 per played card
      if (bossNow && bossNow.payPerCard && sel.length > 0) {
        const lost = Math.min(game.money, sel.length * bossNow.payPerCard);
        if (lost > 0) {
          game.money -= lost;
          if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'money', 0.9);
          spawnPopup(tcPlay.x, stageTopY - 6, '牙齿 -$' + lost, '#fca5a5', { bg: '#450a0a', border: '#ef4444', big: true });
        }
      }

      // Hook Boss: randomly discard up to 2 held cards on play
      if (bossNow && bossNow.discardOnPlay && game.hand.length > 0) {
        const dropCount = Math.min(bossNow.discardOnPlay, game.hand.length);
        const dropPool = rngShuffle(game.hand.slice()).slice(0, dropCount);
        const dropIds = new Set(dropPool.map((c) => c.id));
        game.hand = game.hand.filter((c) => !dropIds.has(c.id));
        const hookY = L ? L.HAND_AREA.y - 14 : 308;
        spawnPopup(tcPlay.x, hookY, '钩子弃牌 ×' + dropCount, '#fdba74', { bg: '#431407', border: '#f97316' });
      }

      layoutHand();
      layoutPlayed();

      const preRules = PJ.POKER.extractRules(game.jokers);
      const preEval = PJ.POKER.evaluateHand(sel, preRules);

      // Space Joker (Blueprint & Brainstorm copyable! + Oops! All 6s): 1/4 chance to level up played hand before scoring
      const spaceSlots = getEffectiveJokerSlots((def) => !!def.onPlayUpgradeChance);
      if (spaceSlots.length > 0) {
        const oddsMult = preRules.oddsMult || 1;
        spaceSlots.forEach((entry) => {
          if (rand() < Math.min(1, entry.def.onPlayUpgradeChance * oddsMult)) {
            entry.joker.scale = 1.24;
            entry.joker.flash = 0.8;
            const jSlot = L ? L.jokerSlotPos(entry.slotIndex, Math.max(5, game.jokers.length)) : { cx: tcPlay.x, y: 26, h: 100 };
            levelUpHand(preEval.type, jSlot.cx, jSlot.y + jSlot.h + 24);
          }
        });
      }

      // Arm Boss: downgrade played hand type by 1 level (min Lv.1) before scoring
      if (bossNow && bossNow.downgradeHand) {
        if ((game.levels[preEval.type] || 1) > 1) {
          game.levels[preEval.type]--;
          spawnPopup(tcPlay.x, stageTopY + 20, '手臂降级: ' + D.HANDS[preEval.type].name + ' Lv.' + game.levels[preEval.type], '#93c5fd', {
            bg: '#1e3a8a',
            border: '#3b82f6'
          });
        }
      }

      const res = PJ.POKER.computeScore(sel, game.jokers, {
        levels: game.levels,
        boss: bossNow,
        deckId: game.deckId,
        vouchers: game.vouchers,
        consumables: game.consumables,
        discardsLeft: game.discardsLeft,
        money: game.money,
        deckCount: game.deck.length,
        heldHand: game.hand,
        handPlayCounts: game.handPlayCounts,
        masterDeck: game.masterDeck,
        glassBrokenCount: game.glassBrokenCount,
        tarotsUsedCount: game.tarotsUsedCount,
        roundPlayedHandTypes: game.roundPlayedHandTypes,
        rng: () => rand()
      });

      if (!res.blockedByBoss) {
        game.roundPlayedHandTypes.push(res.type);
        game.lastPlayedHandType = res.type;
        game.handPlayCounts[res.type] = (game.handPlayCounts[res.type] || 0) + 1;
        if (D.HANDS[res.type] && D.HANDS[res.type].secret) {
          game.unlockedSecretHands.add(res.type);
        }
        if (PJ.PROFILE) {
          PJ.PROFILE.recordHandPlayed(res.type, res.total, game.ante, game.seeded, game._profileStorage || game._storage);
        }
      }

      if (res.total > game.bestHand) game.bestHand = res.total;
      const prevScore = game.roundScore;
      const nextScore = prevScore + res.total;
      const isOneShot = game.handsPlayedInRound === 1 && nextScore >= game.targetScore;
      game.pendingOutcome = { res, nextScore, mutationsApplied: false, moneyRemaining: res.moneyEarned || 0 };

      game.queue = [];
      game.queue.push({ wait: 0.22, fn() {} });

      let soundStep = 0;
      let xmultStep = 0;
      const totalJokers = Math.max(5, game.jokers.length);
      const paceScale = res.events.length > 12 ? Math.max(0.38, 12 / res.events.length) : 1;
      for (let i = 0; i < res.events.length; i++) {
        const ev = res.events[i];
        const baseWait = ev.kind === 'base' ? 0.2 : ev.kind === 'card' || ev.kind === 'held' ? 0.3 : 0.34;
        const waitDur = Math.max(0.11, Math.round(baseWait * paceScale * 1000) / 1000);
        const stepIndex = i;
        game.queue.push({
          wait: waitDur,
          fn() {
            game.displayHandName = res.name;
            game.displayHandLevel = res.level;
            game.displayChips = ev.chipsAfter;
            game.displayMult = ev.multAfter;
            const cw = L ? L.CARD_W : 68;
            const ch = L ? L.CARD_H : 96;
            const chA = L && L.chipsBoxAnchor ? L.chipsBoxAnchor() : { x: 60, y: 217 };
            const muA = L && L.multBoxAnchor ? L.multBoxAnchor() : { x: 164, y: 217 };

            if (ev.moneyDelta) {
              game.money += ev.moneyDelta;
              if (game.pendingOutcome) game.pendingOutcome.moneyRemaining = Math.max(0, game.pendingOutcome.moneyRemaining - ev.moneyDelta);
              if (PJ.AUDIO && PJ.AUDIO.coin) PJ.AUDIO.coin();
              if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'money', 0.9);
            }

            const curProjected = prevScore + Math.floor(ev.chipsAfter * ev.multAfter);
            if (curProjected >= game.targetScore) {
              igniteOnFire(curProjected / Math.max(1, game.targetScore));
            }

            if (ev.kind === 'bossBlock') {
              const tc = L ? L.tableCenter() : { x: 592, y: 268 };
              spawnPopup(tc.x, stageTopY + 46, ev.text, '#ffffff', { bg: '#7f1d1d', border: '#ef4444', big: true, life: 1.2 });
              if (game.vfx && PJ.VFX) {
                PJ.VFX.shake(game.vfx, 7, 0.32, isReduced());
                PJ.VFX.flash(game.vfx, '#ef4444', 0.2, 0.2, isReduced());
              }
              if (PJ.AUDIO && PJ.AUDIO.nope) PJ.AUDIO.nope();
            } else if (ev.kind === 'base') {
              if (game.vfx && PJ.VFX) {
                PJ.VFX.bump(game.vfx, 'chips', 0.6);
                PJ.VFX.bump(game.vfx, 'mult', 0.6);
              }
            } else if (ev.kind === 'card' || ev.kind === 'held') {
              const arr = ev.kind === 'held' ? game.hand : game.playedCards;
              const cid = ev.kind === 'held' ? ev.heldCardId : ev.cardId;
              const card = arr.find((c) => c.id === cid);
              if (card) {
                const cx = card.tx + cw / 2;
                const cy = card.ty + ch / 2;
                card.shake = 0.22;
                if (ev.text !== '已削弱') {
                  card.scale = ev.isXMult ? 1.24 : 1.18;
                  card.vScale = 0;
                  card.rot = (stepIndex % 2 === 0 ? 1 : -1) * 0.12;
                  card.flash = 0.72;
                  const isMultEv = !!(ev.isXMult || ev.color === '#ef476f');
                  const bg = ev.moneyDelta ? '#b45309' : ev.isXMult ? '#b91c1c' : ev.color === '#ef476f' ? '#c92a42' : '#1d5bbf';
                  const bd = ev.moneyDelta ? '#ffd166' : ev.isXMult ? '#ffd166' : ev.color === '#ef476f' ? '#fda4af' : '#7dd3fc';
                  spawnPopup(cx, card.ty - 14, ev.text, '#ffffff', { bg, border: bd, vy: -34, big: !!ev.isXMult });
                  if (game.vfx && PJ.VFX) {
                    if (isMultEv) {
                      PJ.VFX.burstMult(game.vfx, cx, cy, !!ev.isXMult);
                      if (!isReduced()) PJ.VFX.shootEnergy(game.vfx, cx, cy, muA.x, muA.y, ev.isXMult ? '#ffd166' : '#fb7185', 'mult');
                      PJ.VFX.bump(game.vfx, 'mult', ev.isXMult ? 1.25 : 1.0);
                    } else if (!ev.moneyDelta) {
                      PJ.VFX.burstChips(game.vfx, cx, cy, 1 + soundStep * 0.1);
                      if (!isReduced()) PJ.VFX.shootEnergy(game.vfx, cx, cy, chA.x, chA.y, '#38bdf8', 'chips');
                      PJ.VFX.bump(game.vfx, 'chips', 1.0);
                    }
                  }
                } else {
                  spawnPopup(cx, card.ty - 12, ev.text, '#cbd5e1', { bg: '#334155', border: '#ef4444', vy: -22 });
                }
              }
              if (PJ.AUDIO) {
                if (ev.isXMult) PJ.AUDIO.xmult(xmultStep++);
                else PJ.AUDIO.chip(soundStep++);
              }
            } else if (ev.kind === 'joker') {
              const jk = game.jokers[ev.jokerIndex];
              const slot = L ? L.jokerSlotPos(ev.jokerIndex, totalJokers) : { cx: 300, cy: 76, y: 26, h: 100 };
              if (jk) {
                jk.shake = 0.26;
                jk.scale = ev.isXMult ? 1.26 : 1.18;
                jk.vScale = 0;
                jk.rot = (stepIndex % 2 === 0 ? 1 : -1) * (ev.isXMult ? 0.15 : 0.11);
                jk.flash = 0.85;
              }
              const isChipBonus = ev.color === '#3a86ff' || ev.color === '#38bdf8';
              spawnPopup(slot.cx, slot.y + slot.h + 6, ev.text, '#ffffff', {
                bg: ev.isXMult ? '#b91c1c' : isChipBonus ? '#1d5bbf' : '#c92a42',
                border: ev.isXMult ? '#ffd166' : isChipBonus ? '#7dd3fc' : '#fda4af',
                vy: 20,
                big: !!ev.isXMult
              });

              if (ev.isXMult) {
                if (game.vfx && PJ.VFX) {
                  PJ.VFX.burstMult(game.vfx, slot.cx, slot.cy, true);
                  if (!isReduced()) PJ.VFX.shootEnergy(game.vfx, slot.cx, slot.cy, muA.x, muA.y, '#ffd166', 'mult');
                  PJ.VFX.bump(game.vfx, 'mult', 1.35);
                  PJ.VFX.shake(game.vfx, 5.5, 0.22, isReduced());
                  PJ.VFX.hitstop(game.vfx, 0.032, isReduced());
                  PJ.VFX.flash(game.vfx, '#ff4d6d', 0.16, 0.15, isReduced());
                }
              } else {
                if (game.vfx && PJ.VFX) {
                  if (isChipBonus) {
                    PJ.VFX.burstChips(game.vfx, slot.cx, slot.cy, 1.3);
                    if (!isReduced()) PJ.VFX.shootEnergy(game.vfx, slot.cx, slot.cy, chA.x, chA.y, '#38bdf8', 'chips');
                    PJ.VFX.bump(game.vfx, 'chips', 1.05);
                  } else {
                    PJ.VFX.burstMult(game.vfx, slot.cx, slot.cy, false);
                    if (!isReduced()) PJ.VFX.shootEnergy(game.vfx, slot.cx, slot.cy, muA.x, muA.y, '#fb7185', 'mult');
                    PJ.VFX.bump(game.vfx, 'mult', 1.1);
                  }
                }
              }

              if (ev.cardId || ev.heldCardId) {
                const arr = ev.heldCardId ? game.hand : game.playedCards;
                const card = arr.find((c) => c.id === (ev.heldCardId || ev.cardId));
                if (card) { card.shake = 0.2; card.scale = 1.14; card.flash = 0.55; }
              }

              if (PJ.AUDIO) {
                if (ev.isXMult) PJ.AUDIO.xmult(xmultStep++);
                else PJ.AUDIO.mult(soundStep++);
              }
            } else if (ev.kind === 'consumable') {
              const cSlot = L ? L.consumableSlotPos(ev.jokerIndex || 0, getMaxConsumables()) : { cx: 810, cy: 90 };
              spawnPopup(cSlot.cx, cSlot.cy + 36, '天文台 ' + ev.text, '#ffffff', {
                bg: '#1e3a8a',
                border: '#38bdf8',
                vy: 18,
                big: true
              });
              if (game.vfx && PJ.VFX) {
                PJ.VFX.burstMult(game.vfx, cSlot.cx, cSlot.cy, true);
                if (!isReduced()) PJ.VFX.shootEnergy(game.vfx, cSlot.cx, cSlot.cy, muA.x, muA.y, '#38bdf8', 'mult');
                PJ.VFX.bump(game.vfx, 'mult', 1.25);
              }
              if (PJ.AUDIO) PJ.AUDIO.xmult(xmultStep++);
            } else if (ev.kind === 'balance') {
              const tc = L ? L.tableCenter() : { x: 592, y: 268 };
              const balY = L ? L.PLAYED_STAGE.y + 18 : 190;
              spawnPopup(tc.x, balY, '⚡ 等离子平衡!', '#f0abfc', {
                bg: '#3b0764',
                border: '#e879f9',
                big: true
              });
              if (game.vfx && PJ.VFX) {
                PJ.VFX.plasmaArc(game.vfx, chA.x, chA.y, muA.x, muA.y);
                PJ.VFX.bump(game.vfx, 'chips', 1.35);
                PJ.VFX.bump(game.vfx, 'mult', 1.35);
                PJ.VFX.flash(game.vfx, '#c084fc', 0.18, 0.2, isReduced());
              }
              if (PJ.AUDIO && PJ.AUDIO.plasma) PJ.AUDIO.plasma();
              else if (PJ.AUDIO && PJ.AUDIO.foil) PJ.AUDIO.foil();
            }
          }
        });
      }

      game.queue.push({
        wait: 0.45,
        fn() {
          game.displayTotal = res.total;
          if (PJ.AUDIO && !res.blockedByBoss) PJ.AUDIO.mult(soundStep + 2);
          if (game.vfx && PJ.VFX) {
            PJ.VFX.bump(game.vfx, 'total', 1.35);
            PJ.VFX.bump(game.vfx, 'scoreBar', 1.2);
          }
          if (nextScore >= game.targetScore) {
            igniteOnFire(nextScore / Math.max(1, game.targetScore));
            if (isOneShot) {
              const tc = L ? L.tableCenter() : { x: 592, y: 268 };
              spawnPopup(tc.x, stageTopY + 14, '★ 一击必杀!', '#fef08a', { bg: '#78350f', border: '#ffd166', big: true, life: 1.05 });
            }
            if (game.vfx && PJ.VFX) {
              PJ.VFX.shake(game.vfx, 4.5, 0.25, isReduced());
              PJ.VFX.flash(game.vfx, '#ffd166', 0.15, 0.18, isReduced());
            }
          }
        }
      });

      game.queue.push({
        wait: 0.55,
        fn() {
          game.roundRoll = { from: prevScore, to: nextScore, t: 0, dur: 0.5 };
          game.roundScore = nextScore;
        }
      });

      game.queue.push({
        wait: 0.24,
        fn() {
          if (game.pendingOutcome && !game.pendingOutcome.mutationsApplied) {
            applyScoreMutations(res);
            game.pendingOutcome.mutationsApplied = true;
          }
          for (let i = 0; i < game.playedCards.length; i++) {
            game.playedCards[i].ty = -140;
          }
        }
      });

      game.queue.push({
        wait: 0.2,
        fn() {
          finishRoundOutcome();
        }
      });
    }

    function skipScoring() {
      if (game.state !== 'play' || game.phase !== 'busy' || !game.pendingOutcome) return;
      const { res, nextScore, moneyRemaining } = game.pendingOutcome;
      if (moneyRemaining > 0) game.money += moneyRemaining;
      game.queue = [];
      game.displayHandName = res.name;
      game.displayHandLevel = res.level;
      game.displayChips = res.chips;
      game.displayMult = res.mult;
      game.roundScore = nextScore;
      game.displayRoundScore = nextScore;
      finishRoundOutcome();
    }

    function discardSelected() {
      if (!canDiscardSelected()) return;
      pulseKey('discard');
      game.showDeckOverlay = false;
      game.phase = 'busy';
      game.discardsLeft--;
      const isFirstDiscard = game.discardsUsedInRound === 0;
      game.discardsUsedInRound++;
      if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'discards', 0.9);
      if (PJ.AUDIO) PJ.AUDIO.discard();

      const selIds = new Set(game.selectedIds);
      const discarded = game.hand.filter((c) => selIds.has(c.id));
      const cw = L ? L.CARD_W : 68;
      const ch = L ? L.CARD_H : 96;
      const suitCols = PJ.ART ? PJ.ART.suitColors(game.settings.highContrastSuits) : {};

      // Burnt Joker (Blueprint & Brainstorm copyable!): first discard levels up discarded hand type!
      if (isFirstDiscard && discarded.length > 0) {
        const burntSlots = getEffectiveJokerSlots((def) => !!def.onFirstDiscardUpgrade);
        if (burntSlots.length > 0) {
          const evalDisc = PJ.POKER.evaluateHand(discarded, PJ.POKER.extractRules(game.jokers));
          const tc = L ? L.tableCenter() : { x: 592, y: 230 };
          burntSlots.forEach((entry, bi) => {
            entry.joker.scale = 1.24;
            entry.joker.flash = 0.8;
            levelUpHand(evalDisc.type, tc.x + bi * 18, tc.y - bi * 14);
          });
        }
      }

      // Trading Card (Blueprint & Brainstorm copyable!): first discard of single card destroys it & gives +$3 per copy!
      if (isFirstDiscard && discarded.length === 1) {
        const tradeSlots = getEffectiveJokerSlots((def) => !!def.onFirstSingleDiscard);
        if (tradeSlots.length > 0) {
          removeMasterCard(discarded[0].masterId);
          const gain = 3 * tradeSlots.length;
          game.money += gain;
          tradeSlots.forEach((e) => { e.joker.scale = 1.22; e.joker.flash = 0.75; });
          coinBurst(discarded[0].x + cw / 2, discarded[0].y + ch / 2, Math.min(10, gain + 2));
          spawnPopup(discarded[0].x + cw / 2, discarded[0].y - 14, '销毁 +$' + gain, '#ffd166', {
            bg: '#2b1b29',
            border: '#ffd166'
          });
        }
      }

      // Green Joker (-1 mult) & Yorick (+1x every 23 discarded cards)
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        if (jk.debuffed || jk.bossDisabled) continue;
        if (jk.id === 'green_joker' && jk.state && jk.state.mult > 0) {
          jk.state.mult = Math.max(0, jk.state.mult - 1);
          const slot = L ? L.jokerSlotPos(i, Math.max(5, game.jokers.length)) : { cx: 300, y: 26, h: 100 };
          spawnPopup(slot.cx, slot.y + slot.h + 4, '-1 倍率', '#fda4af', { bg: '#334155', vy: 18 });
        } else if (jk.id === 'yorick' && discarded.length > 0) {
          if (!jk.state) jk.state = { xmult: 1, left: 23 };
          jk.state.left = (jk.state.left !== undefined ? jk.state.left : 23) - discarded.length;
          while (jk.state.left <= 0) {
            jk.state.left += 23;
            jk.state.xmult = Math.round(((jk.state.xmult || 1) + 1) * 100) / 100;
            jk.scale = 1.26;
            jk.flash = 0.85;
            const slot = L ? L.jokerSlotPos(i, Math.max(5, game.jokers.length)) : { cx: 300, y: 26, h: 100 };
            spawnPopup(slot.cx, slot.y + slot.h + 4, '约里克 ×' + jk.state.xmult, '#ffffff', {
              bg: '#581c87',
              border: '#e879f9',
              vy: 18
            });
          }
        }
      }

      // Purple Seal spawns a random Tarot on discard
      discarded.forEach((c) => {
        const cx = c.x + cw / 2;
        const cy = c.y + ch / 2;
        if (game.vfx && PJ.VFX) {
          PJ.VFX.burstPoof(game.vfx, cx, cy);
          PJ.VFX.discardShreds(game.vfx, cx, cy, suitCols[c.suit]);
        }
        if (c.seal === 'purple' && D.TAROTS) {
          const t = rngPick(D.TAROTS);
          if (t && addConsumable('tarot', t.id)) {
            spawnPopup(cx, cy - 16, '紫封: ' + t.name, '#e9d5ff', { bg: '#3b0764', border: '#c084fc' });
          }
        }
      });

      game.hand = game.hand.filter((c) => !selIds.has(c.id));
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      layoutHand();
      updatePreview();

      const need = Math.min(game.handLimit - game.hand.length, game.deck.length);
      enqueueDeal(need, () => {
        if (game.hand.length === 0 && game.deck.length === 0) {
          if (PJ.AUDIO) PJ.AUDIO.lose();
          setState('gameover');
        }
        game.phase = 'select';
        updatePreview();
        if (game.state === 'play') persistRun();
      });
    }

    // Consumable Usage (Play Tray or Pack Choice)
    function canUseConsumableItem(item, activeHand, selSet, opts) {
      const def = getConsumableDef(item);
      if (!def) return false;
      if (item.kind === 'planet') return true;
      if (def.targetType === 'none') return true;
      if (def.targetType === 'fool') {
        if (!game.lastUsedConsumable) return false;
        const fromTray = !!(opts && opts.fromTray);
        const cap = getMaxConsumables();
        return fromTray ? true : game.consumables.length < cap;
      }
      if (def.targetType === 'soul') return game.jokers.length < getMaxJokers();
      if (def.targetType === 'hand_any') return !!(activeHand && activeHand.length > 0);
      if (def.targetType === 'joker') return game.jokers.some((j) => !j.edition);
      if (def.targetType === 'cards') {
        if (!activeHand || !selSet) return false;
        const cnt = selSet.size;
        return cnt >= (def.minSel || 1) && cnt <= (def.maxSel || 1);
      }
      return false;
    }

    function applyConsumableEffect(item, activeHand, selSet, originPos, opts) {
      const def = getConsumableDef(item);
      if (!def) return false;
      if (item.kind === 'tarot') discover('tarots', item.id);
      else if (item.kind === 'spectral') discover('spectrals', item.id);
      const tcDef = L ? L.tableCenter() : { x: 592, y: 250 };
      const ox = originPos ? originPos.x : tcDef.x;
      const oy = originPos ? originPos.y : tcDef.y;

      if (item.kind === 'planet') {
        game.lastUsedConsumable = { kind: 'planet', id: def.id };
        levelUpHand(def.handId, ox, oy);
        notifyConstellationPlanet();
        if (PJ.AUDIO) PJ.AUDIO.buy();
        return true;
      }

      const selCards = activeHand && selSet ? activeHand.filter((c) => selSet.has(c.id)).sort((a, b) => a.tx - b.tx) : [];
      const cw = L ? L.CARD_W : 68;
      const ch = L ? L.CARD_H : 96;

      let foilTriggered = false;
      let playedCustomSound = false;
      if (def.action === 'fool') {
        if (!game.lastUsedConsumable) return false;
        const src = game.lastUsedConsumable;
        const fromTray = !!(opts && opts.fromTray);
        // When used from tray, tray slot is freed by caller right after; allow push up to cap+1 temporarily
        const cap = getMaxConsumables() + (fromTray ? 1 : 0);
        if (game.consumables.length >= cap) return false;
        game.consumables.push({ uid: game.consSeq++, kind: src.kind, id: src.id, negative: false });
        const srcDef = getConsumableDef(src);
        if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, ox, oy);
        spawnPopup(ox, oy - 14, '愚者生成: ' + (srcDef ? srcDef.short : src.id), '#f0abfc', {
          bg: '#3b0764',
          border: '#c084fc',
          big: true
        });
      } else if (def.enhance) {
        selCards.forEach((c) => {
          c.enhancement = def.enhance;
          c.scale = 1.22;
          c.flash = 0.85;
          syncCardToMaster(c);
          if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, c.tx + cw / 2, c.ty + ch / 2);
        });
      } else if (def.setSuit) {
        selCards.forEach((c) => {
          c.suit = def.setSuit;
          c.scale = 1.2;
          c.flash = 0.8;
          syncCardToMaster(c);
          if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, c.tx + cw / 2, c.ty + ch / 2);
        });
      } else if (def.setSeal) {
        foilTriggered = true;
        selCards.forEach((c) => {
          c.seal = def.setSeal;
          c.scale = 1.24;
          c.flash = 0.85;
          syncCardToMaster(c);
          if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, c.tx + cw / 2, c.ty + ch / 2);
        });
      } else if (def.action === 'rankUp') {
        selCards.forEach((c) => {
          if (c.enhancement !== 'stone') c.rank = c.rank === 14 ? 2 : c.rank + 1;
          c.scale = 1.2;
          c.flash = 0.8;
          syncCardToMaster(c);
          if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, c.tx + cw / 2, c.ty + ch / 2);
        });
      } else if (def.action === 'destroy') {
        selCards.forEach((c) => {
          if (game.vfx && PJ.VFX) PJ.VFX.burstPoof(game.vfx, c.tx + cw / 2, c.ty + ch / 2, '#fda4af');
          removeMasterCard(c.masterId);
        });
      } else if (def.action === 'death' && selCards.length === 2) {
        const left = selCards[0];
        const right = selCards[1];
        if (game.vfx && PJ.VFX && !isReduced()) {
          PJ.VFX.addGhostCard(game.vfx, right, right.tx, right.ty, left.tx, left.ty);
        }
        left.rank = right.rank;
        left.suit = right.suit;
        left.enhancement = right.enhancement;
        left.edition = right.edition;
        left.seal = right.seal;
        left.extraChips = right.extraChips || 0;
        left.scale = 1.28;
        left.flash = 0.9;
        syncCardToMaster(left);
        if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, left.tx + cw / 2, left.ty + ch / 2);
        spawnPopup(left.tx + cw / 2, left.ty - 14, '已复制!', '#ffd166', { bg: '#2a163d', border: '#c084fc' });
      } else if (def.action === 'hermit') {
        const gain = Math.min(20, game.money);
        game.money += gain;
        coinBurst(ox, oy, Math.min(10, Math.max(3, gain)));
        spawnPopup(ox, oy - 12, '+$' + gain, '#ffd166', { bg: '#23242e', border: '#ffd166', big: true });
      } else if (def.action === 'temperance') {
        let sum = 0;
        game.jokers.forEach((jk) => { sum += getJokerSellValue(jk); });
        const gain = Math.min(50, sum);
        game.money += gain;
        coinBurst(ox, oy, Math.min(12, Math.max(3, gain)));
        spawnPopup(ox, oy - 12, '+$' + gain, '#ffd166', { bg: '#23242e', border: '#ffd166', big: true });
      } else if (def.action === 'wheel') {
        const cands = game.jokers.filter((j) => !j.edition);
        if (cands.length === 0) return false;
        const oddsMult = PJ.POKER.extractRules(game.jokers).oddsMult || 1;
        if (rand() < Math.min(1, 0.25 * oddsMult)) {
          foilTriggered = true;
          const jk = rngPick(cands);
          jk.edition = rollRandomCardEdition();
          jk.scale = 1.3;
          jk.flash = 0.9;
          const idx = game.jokers.indexOf(jk);
          const slot = L ? L.jokerSlotPos(idx, Math.max(5, game.jokers.length)) : { cx: ox, cy: oy };
          if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, slot.cx, slot.cy);
          spawnPopup(slot.cx, slot.cy + 40, D.EDITIONS[jk.edition].name + '!', D.EDITIONS[jk.edition].color, {
            bg: '#161e2c',
            border: D.EDITIONS[jk.edition].color,
            big: true
          });
        } else {
          playedCustomSound = true;
          if (PJ.AUDIO && PJ.AUDIO.nope) PJ.AUDIO.nope();
          if (game.vfx && PJ.VFX) PJ.VFX.shake(game.vfx, 3.5, 0.2, isReduced());
          spawnPopup(ox, oy - 10, '不! (Nope!)', '#fde047', { bg: '#2b1b29', border: '#f59e0b', big: true });
        }
      } else if (def.action === 'soul') {
        if (game.jokers.length >= getMaxJokers()) return false;
        const legPool = D.LEGENDARY_JOKERS && D.LEGENDARY_JOKERS.length > 0 ? D.LEGENDARY_JOKERS : [];
        if (legPool.length === 0) return false;
        const ownedIds = new Set(game.jokers.map((j) => j.id));
        const unowned = legPool.filter((j) => !ownedIds.has(j.id));
        const picked = rngPick(unowned.length > 0 ? unowned : legPool);
        if (!picked) return false;
        foilTriggered = true;
        const newIdx = game.jokers.length;
        const slot = L ? L.jokerSlotPos(newIdx, Math.max(5, newIdx + 1)) : { x: 264, cx: 300, cy: 76 };
        game.jokers.push(makeJokerInstance(picked.id, null, slot.x, []));
        syncJokerPositions(false);
        if (game.vfx && PJ.VFX) {
          PJ.VFX.burstWinConfetti(game.vfx, slot.cx, slot.cy, 120);
          PJ.VFX.starDust(game.vfx, slot.cx, slot.cy);
        }
        spawnPopup(slot.cx, slot.cy + 44, '传奇降临: ' + picked.name + '!', '#f0abfc', {
          bg: '#3b0764',
          border: '#ffd166',
          big: true
        });
      } else if (def.action === 'aura' && selCards.length === 1) {
        foilTriggered = true;
        const c = selCards[0];
        c.edition = rollRandomCardEdition();
        c.scale = 1.26;
        c.flash = 0.9;
        syncCardToMaster(c);
        if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, c.tx + cw / 2, c.ty + ch / 2);
      } else if (def.action === 'cryptid' && selCards.length === 1) {
        const c = selCards[0];
        addCardToMaster(c, activeHand);
        addCardToMaster(c, activeHand);
        if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, c.tx + cw / 2, c.ty + ch / 2);
        spawnPopup(c.tx + cw / 2, c.ty - 16, '克隆 ×2!', '#67e8f9', { bg: '#0c2338', border: '#22d3ee', big: true });
      } else if (def.action === 'familiar' || def.action === 'grim') {
        if (!activeHand || activeHand.length === 0) return false;
        const victim = rngPick(activeHand);
        if (game.vfx && PJ.VFX) PJ.VFX.burstPoof(game.vfx, victim.tx + cw / 2, victim.ty + ch / 2, '#67e8f9');
        removeMasterCard(victim.masterId);
        const enhs = ['bonus', 'mult', 'glass', 'steel', 'gold', 'lucky', 'wild'];
        for (let k = 0; k < 2; k++) {
          const rank = def.action === 'grim' ? 14 : rngPick([11, 12, 13]);
          addCardToMaster({ rank, suit: rngPick(D.SUITS), enhancement: rngPick(enhs) }, activeHand);
        }
      } else if (def.action === 'ectoplasm') {
        const cands = game.jokers.filter((j) => !j.edition);
        if (cands.length === 0) return false;
        foilTriggered = true;
        const jk = rngPick(cands);
        jk.edition = 'negative';
        jk.scale = 1.3;
        jk.flash = 0.9;
        game.handSizePenalty++;
        game.handLimit = Math.max(3, getBaseHandLimit());
        const idx = game.jokers.indexOf(jk);
        const slot = L ? L.jokerSlotPos(idx, Math.max(5, game.jokers.length)) : { cx: ox, cy: oy };
        if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, slot.cx, slot.cy);
        spawnPopup(slot.cx, slot.cy + 44, '负片 +1槽!', '#c084fc', { bg: '#12081f', border: '#c084fc', big: true });
      } else if (def.action === 'immolate') {
        if (!activeHand || activeHand.length === 0) return false;
        const pool = rngShuffle(activeHand.slice());
        const victims = pool.slice(0, Math.min(5, pool.length));
        victims.forEach((v) => {
          if (game.vfx && PJ.VFX) PJ.VFX.burstPoof(game.vfx, v.tx + cw / 2, v.ty + ch / 2, '#fb923c');
          removeMasterCard(v.masterId);
        });
        game.money += 20;
        coinBurst(ox, oy, 10);
        spawnPopup(ox, oy - 14, '献祭 +$20!', '#ffd166', { bg: '#450a0a', border: '#ffd166', big: true });
      }

      if (item.kind === 'tarot') {
        game.tarotsUsedCount = (game.tarotsUsedCount || 0) + 1;
        if (def.id !== 'fool') {
          game.lastUsedConsumable = { kind: 'tarot', id: def.id };
        }
      }

      if (selSet) selSet.clear();
      if (game.sortMode === 'rank' || game.sortMode === 'suit') {
        sortHand(game.sortMode);
      } else {
        layoutHand();
      }
      if (game.state === 'play') updatePreview();
      if (PJ.AUDIO && !playedCustomSound) {
        if (foilTriggered && PJ.AUDIO.foil) PJ.AUDIO.foil();
        else PJ.AUDIO.buy();
      }
      return true;
    }

    function selectConsumable(idx) {
      if (game.phase === 'busy') return;
      game.selectedJokerIdx = -1;
      if (idx < 0 || idx >= game.consumables.length) {
        game.selectedConsumableIdx = -1;
        return;
      }
      game.selectedConsumableIdx = game.selectedConsumableIdx === idx ? -1 : idx;
      if (PJ.AUDIO) PJ.AUDIO.select(game.selectedConsumableIdx !== -1);
    }

    function canUseSelectedConsumable() {
      const idx = game.selectedConsumableIdx;
      if (idx < 0 || idx >= game.consumables.length) return false;
      const item = game.consumables[idx];
      const activeHand = game.state === 'pack' && game.packState ? game.packState.hand : game.state === 'play' ? game.hand : null;
      const selSet = game.state === 'pack' && game.packState ? game.packState.selectedHandIds : game.selectedIds;
      return canUseConsumableItem(item, activeHand, selSet, { fromTray: true });
    }

    function useSelectedConsumable() {
      const idx = game.selectedConsumableIdx;
      if (idx < 0 || idx >= game.consumables.length) return false;
      const item = game.consumables[idx];
      const activeHand = game.state === 'pack' && game.packState ? game.packState.hand : game.state === 'play' ? game.hand : null;
      const selSet = game.state === 'pack' && game.packState ? game.packState.selectedHandIds : game.selectedIds;
      if (!canUseConsumableItem(item, activeHand, selSet, { fromTray: true })) return false;

      const slot = L ? L.consumableSlotPos(idx, getMaxConsumables()) : { cx: 810, cy: 90 };
      const ok = applyConsumableEffect(item, activeHand, selSet, { x: slot.cx, y: slot.cy }, { fromTray: true });
      if (ok) {
        game.consumables.splice(idx, 1);
        game.selectedConsumableIdx = -1;
        persistRun();
      }
      return ok;
    }

    function sellSelectedConsumable() {
      const idx = game.selectedConsumableIdx;
      if (idx < 0 || idx >= game.consumables.length) return;
      const def = getConsumableDef(game.consumables[idx]);
      const val = Math.max(1, Math.floor(((def && def.cost) || 3) / 2));
      const slot = L ? L.consumableSlotPos(idx, getMaxConsumables()) : { cx: 810, cy: 90 };
      game.money += val;
      game.consumables.splice(idx, 1);
      game.selectedConsumableIdx = -1;
      if (PJ.AUDIO) PJ.AUDIO.buy();
      if (game.vfx && PJ.VFX) PJ.VFX.burstPoof(game.vfx, slot.cx, slot.cy, '#c084fc');
      coinBurst(slot.cx, slot.cy, 4);
      persistRun();
    }

    // Shop Generation & Purchasing (Gros Michel -> Cavendish extinction unlock!)
    function rollShopJokerDef(excludeIds, forcedRarity) {
      const owned = new Set(game.jokers.map((j) => j.id));
      const candidates = D.JOKERS.filter((j) => {
        if (j.rarity === 'legendary' || owned.has(j.id) || excludeIds.has(j.id)) return false;
        if (j.requiresExtinct === 'gros_michel' && !game.grosMichelExtinct) return false;
        if (j.id === 'gros_michel' && game.grosMichelExtinct) return false;
        return true;
      });
      if (candidates.length === 0) return null;

      const byRarity = { common: [], uncommon: [], rare: [] };
      candidates.forEach((j) => {
        if (j.id === 'cavendish' && game.grosMichelExtinct) {
          // Once Gros Michel goes extinct, Cavendish becomes joyfully accessible in Common pool!
          byRarity.common.push(j);
        } else if (byRarity[j.rarity]) {
          byRarity[j.rarity].push(j);
        }
      });

      let targetRarity = forcedRarity;
      if (!targetRarity) {
        const roll = rand() * 100;
        targetRarity = roll < 70 ? 'common' : roll < 95 ? 'uncommon' : 'rare';
      }
      if (!byRarity[targetRarity] || byRarity[targetRarity].length === 0) {
        if (byRarity.common.length > 0) targetRarity = 'common';
        else if (byRarity.uncommon.length > 0) targetRarity = 'uncommon';
        else targetRarity = 'rare';
      }
      const pick = rngPick(byRarity[targetRarity]);
      if (!pick) return null;
      excludeIds.add(pick.id);
      return pick;
    }

    function syncLegacyShopAliases() {
      game.shopJokers = game.shopItems.filter((it) => it.kind === 'joker');
      game.shopPlanet = game.shopItems.find((it) => it.kind === 'planet') || null;
    }

    function populateShop(consumeTags) {
      const ex = new Set();
      const slots = getShopSlotCount();
      game.shopItems = [];

      // Check queued shop skip tags (only consumed on initial shop entry)
      let forcedRarity = null;
      let forcedEdition = null;
      let freeFirst = false;
      if (consumeTags && game.activeTags.length > 0) {
        for (let i = game.activeTags.length - 1; i >= 0; i--) {
          const tid = game.activeTags[i];
          if (tid === 'rare_tag' && !forcedRarity) {
            forcedRarity = 'rare'; freeFirst = true; game.activeTags.splice(i, 1);
          } else if (tid === 'uncommon_tag' && !forcedRarity) {
            forcedRarity = 'uncommon'; freeFirst = true; game.activeTags.splice(i, 1);
          } else if ((tid === 'foil_tag' || tid === 'holo_tag' || tid === 'poly_tag' || tid === 'negative_tag') && !forcedEdition) {
            forcedEdition = tid.replace('_tag', ''); freeFirst = true; game.activeTags.splice(i, 1);
          }
        }
      }

      const regularSpectrals = (D.SPECTRALS || []).filter((s) => !s.rareSpectral);

      for (let i = 0; i < slots; i++) {
        const mustBeJoker = i === 0;
        const r = rand();
        if (mustBeJoker || r < 0.66) {
          const jDef = rollShopJokerDef(ex, i === 0 ? forcedRarity : null);
          if (jDef) {
            const ed = i === 0 && forcedEdition ? forcedEdition : rollEdition(true);
            const stickers = i === 0 && freeFirst ? [] : rollJokerStickers();
            const edExtra = ed && D.EDITIONS[ed] ? D.EDITIONS[ed].extraCost : 0;
            const rawCost = stickers.includes('rental') ? 1 : discountPrice(jDef.cost + edExtra);
            const cost = i === 0 && freeFirst ? 0 : rawCost;
            discover('jokers', jDef.id);
            game.shopItems.push({ kind: 'joker', id: jDef.id, edition: ed, stickers, cost, free: i === 0 && freeFirst, sold: false });
            continue;
          }
        }
        if (game.deckId === 'ghost' && regularSpectrals.length > 0 && r < 0.78) {
          const sp = rngPick(regularSpectrals);
          discover('spectrals', sp.id);
          game.shopItems.push({ kind: 'spectral', id: sp.id, cost: discountPrice(sp.cost), sold: false });
        } else if (r < 0.85 && D.TAROTS) {
          const t = rngPick(D.TAROTS);
          discover('tarots', t.id);
          game.shopItems.push({ kind: 'tarot', id: t.id, cost: discountPrice(t.cost), sold: false });
        } else {
          const pl = rollPlanetDef(false);
          if (pl) game.shopItems.push({ kind: 'planet', id: pl.id, handId: pl.handId, cost: discountPrice(pl.cost), sold: false });
        }
      }

      syncLegacyShopAliases();
      game.shopRerollT = 0.24;
    }

    function rollShopPacks() {
      if (!D.PACKS) return [];
      const weights = [
        { id: 'arcana', w: 28 },
        { id: 'celestial', w: 25 },
        { id: 'standard', w: 22 },
        { id: 'buffoon', w: 17 },
        { id: 'spectral', w: 8 }
      ];
      const tiers = D.PACK_TIERS || {
        normal: { id: 'normal', costAdd: 0 },
        jumbo: { id: 'jumbo', costAdd: 2 },
        mega: { id: 'mega', costAdd: 4 }
      };
      const picked = [];
      const used = new Set();
      while (picked.length < 2) {
        const tot = weights.reduce((a, b) => a + (used.has(b.id) ? 0 : b.w), 0);
        let r = rand() * tot;
        for (let i = 0; i < weights.length; i++) {
          if (used.has(weights[i].id)) continue;
          r -= weights[i].w;
          if (r <= 0) {
            used.add(weights[i].id);
            const def = D.PACK_MAP[weights[i].id];
            const tRoll = rand();
            const megaP = game.ante >= 3 ? 0.18 : 0.12;
            const jumboP = game.ante >= 2 ? 0.34 : 0.26;
            const tierId = tRoll < megaP ? 'mega' : tRoll < megaP + jumboP ? 'jumbo' : 'normal';
            const tDef = tiers[tierId] || tiers.normal;
            picked.push({ id: def.id, tier: tierId, cost: discountPrice(def.cost + (tDef.costAdd || 0)), sold: false });
            break;
          }
        }
      }
      return picked;
    }

    function enterShop() {
      syncUpcomingBlindPreview();
      setState('shop');
      game.phase = 'select';
      game.rerollCost = getBaseRerollCost();
      populateShop(true);
      if (game.anteVoucherId && !game.vouchers.has(game.anteVoucherId)) {
        discover('vouchers', game.anteVoucherId);
        game.shopVoucher = { id: game.anteVoucherId, cost: discountPrice(D.VOUCHER_MAP[game.anteVoucherId].cost), sold: false };
      } else {
        game.shopVoucher = null;
      }
      game.shopPacks = rollShopPacks();
      persistRun();
    }

    function coinBurst(fromX, fromY, count) {
      const ma = L ? L.moneyAnchor() : { x: 112, y: 390 };
      if (game.vfx && PJ.VFX) {
        PJ.VFX.flyCoins(game.vfx, fromX !== undefined ? fromX : ma.x, fromY !== undefined ? fromY : ma.y, ma.x, ma.y, count || 7);
        PJ.VFX.bump(game.vfx, 'money', 1.1);
      }
    }

    function claimCashout() {
      if (game.state !== 'cashout' || !game.cashoutInfo) return;
      if (PJ.AUDIO) PJ.AUDIO.buy();
      const earn = game.cashoutInfo.total;
      game.money = Math.max(0, game.money + earn);
      const cp = L ? L.CASHOUT_PANEL : { x: 332, y: 164, w: 520, h: 332 };
      if (earn > 0) coinBurst(cp.x + cp.w / 2, cp.y + cp.h - 54, Math.min(12, Math.max(5, earn)));
      game.cashoutInfo = null;
      game.blindIdx++;
      if (game.blindIdx >= 3) {
        if (game.ante === 8 && !game.endless) {
          setState('victory');
          return;
        }
        game.ante++;
        game.blindIdx = 0;
        game.anteBossId = pickBoss(game.anteBossId, game.ante);
        game.anteVoucherId = rollAnteVoucher();
        game.blindTags = rollAnteSkipTags();
        game.skippedBlinds = [false, false];
      }
      enterShop();
    }

    function enterEndless() {
      if (game.state !== 'victory') return;
      game.endless = true;
      game.ante++;
      game.blindIdx = 0;
      game.anteBossId = pickBoss(game.anteBossId, game.ante);
      game.anteVoucherId = rollAnteVoucher();
      game.blindTags = rollAnteSkipTags();
      game.skippedBlinds = [false, false];
      enterShop();
    }

    function buyShopItem(idx) {
      if (game.state !== 'shop') return false;
      const item = game.shopItems[idx];
      if (!item || item.sold || game.money < item.cost) return false;
      const sr = L ? L.shopItemRect(idx, game.shopItems.length) : { cardX: 300, cardY: 200, cardCx: 337, cardCy: 250 };

      if (item.kind === 'joker') {
        const cap = getMaxJokers() + (item.edition === 'negative' ? 1 : 0);
        if (game.jokers.length >= cap) return false;
        game.money -= item.cost;
        item.sold = true;
        const newIdx = game.jokers.length;
        const total = Math.max(5, newIdx + 1);
        const targetSlot = L ? L.jokerSlotPos(newIdx, total) : { x: 264, y: 26, cx: 301, cy: 76 };
        game.jokers.push(makeJokerInstance(item.id, item.edition, targetSlot.x, item.stickers || []));
        syncJokerPositions(false);
        game.handLimit = getBaseHandLimit();
        if (PJ.AUDIO) PJ.AUDIO.buy();
        if (game.vfx && PJ.VFX) {
          PJ.VFX.starDust(game.vfx, targetSlot.cx, targetSlot.cy);
          PJ.VFX.addFlyCard(game.vfx, item.id, sr.cardX, sr.cardY, targetSlot.x, targetSlot.y);
          PJ.VFX.bump(game.vfx, 'money', 0.7);
        }
        persistRun();
        return true;
      }

      if (item.kind === 'planet') {
        game.money -= item.cost;
        item.sold = true;
        applyConsumableEffect(item, null, null, { x: sr.cardCx, y: sr.cardCy });
        if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'money', 0.7);
        persistRun();
        return true;
      }

      if (item.kind === 'tarot' || item.kind === 'spectral') {
        if (game.consumables.length >= getMaxConsumables()) return false;
        game.money -= item.cost;
        item.sold = true;
        addConsumable(item.kind, item.id);
        if (PJ.AUDIO) PJ.AUDIO.buy();
        const cSlot = L ? L.consumableSlotPos(game.consumables.length - 1, getMaxConsumables()) : { cx: 810, cy: 90 };
        if (game.vfx && PJ.VFX) {
          PJ.VFX.starDust(game.vfx, cSlot.cx, cSlot.cy);
          PJ.VFX.bump(game.vfx, 'money', 0.7);
        }
        persistRun();
        return true;
      }
      return false;
    }

    // Legacy compatibility wrappers
    function buyShopJoker(idx) {
      const target = game.shopJokers[idx];
      if (!target) return false;
      const realIdx = game.shopItems.indexOf(target);
      return realIdx >= 0 ? buyShopItem(realIdx) : false;
    }

    function buyShopPlanet() {
      const target = game.shopPlanet;
      if (!target) return false;
      const realIdx = game.shopItems.indexOf(target);
      return realIdx >= 0 ? buyShopItem(realIdx) : false;
    }

    function buyShopVoucher() {
      if (game.state !== 'shop' || !game.shopVoucher || game.shopVoucher.sold) return false;
      const v = game.shopVoucher;
      if (game.money < v.cost) return false;
      game.money -= v.cost;
      v.sold = true;
      game.vouchers.add(v.id);
      discover('vouchers', v.id);
      if (v.id === 'clearance' || v.id === 'liquidation') {
        game.shopItems.forEach((it) => {
          if (!it.sold && !it.free && !(it.stickers && it.stickers.includes('rental'))) {
            const def = it.kind === 'joker' ? D.JOKER_MAP[it.id] : getConsumableDef(it);
            const edExtra = it.edition && D.EDITIONS[it.edition] ? D.EDITIONS[it.edition].extraCost : 0;
            it.cost = discountPrice(((def && def.cost) || it.cost) + edExtra);
          }
        });
        game.shopPacks.forEach((pk) => {
          if (!pk.sold) {
            const tDef = D.PACK_TIERS && pk.tier ? D.PACK_TIERS[pk.tier] : null;
            pk.cost = discountPrice(D.PACK_MAP[pk.id].cost + ((tDef && tDef.costAdd) || 0));
          }
        });
      }
      if (v.id === 'reroll_surplus' || v.id === 'reroll_glut') {
        game.rerollCost = Math.max(1, game.rerollCost - 2);
      }
      if (v.id === 'overstock' || v.id === 'overstock_plus') {
        // Immediately add an extra shelf item!
        const ex = new Set(game.shopItems.filter((x) => x.kind === 'joker').map((x) => x.id));
        const jDef = rollShopJokerDef(ex, null);
        if (jDef) {
          const ed = rollEdition(true);
          const stickers = rollJokerStickers();
          const edExtra = ed && D.EDITIONS[ed] ? D.EDITIONS[ed].extraCost : 0;
          const cost = stickers.includes('rental') ? 1 : discountPrice(jDef.cost + edExtra);
          discover('jokers', jDef.id);
          game.shopItems.push({ kind: 'joker', id: jDef.id, edition: ed, stickers, cost, sold: false });
          syncLegacyShopAliases();
        }
      }
      syncUpcomingBlindPreview();
      if (PJ.AUDIO) PJ.AUDIO.buy();
      const vr = L ? L.shopVoucherRect() : { cx: 494, cy: 430 };
      if (game.vfx && PJ.VFX) {
        PJ.VFX.starDust(game.vfx, vr.cx, vr.cy);
        PJ.VFX.bump(game.vfx, 'money', 0.8);
      }
      spawnPopup(vr.cx, vr.cy - 28, '已购优惠券: ' + D.VOUCHER_MAP[v.id].name, '#ffd166', {
        bg: '#3d280e',
        border: '#ffd166',
        big: true
      });
      persistRun();
      return true;
    }

    function openPack(packId, returnState, customOpts) {
      const def = D.PACK_MAP && D.PACK_MAP[packId];
      if (!def) return false;
      const o = customOpts || {};
      const numChoices = o.choices || def.choices;
      const picks = o.picks || def.picks;
      const options = [];

      if (packId === 'arcana') {
        const pool = rngShuffle(D.TAROTS.slice());
        const regularSpectrals = (D.SPECTRALS || []).filter((s) => !s.rareSpectral);
        let soulRolled = false;
        for (let i = 0; i < Math.min(numChoices, pool.length); i++) {
          if (!soulRolled && D.SPECTRAL_MAP && D.SPECTRAL_MAP.soul && rand() < 0.03) {
            soulRolled = true;
            discover('spectrals', 'soul');
            options.push({ kind: 'spectral', id: 'soul', picked: false });
          } else if (game.vouchers.has('omen_globe') && regularSpectrals.length > 0 && rand() < 0.2) {
            const sp = rngPick(regularSpectrals);
            discover('spectrals', sp.id);
            options.push({ kind: 'spectral', id: sp.id, picked: false });
          } else {
            discover('tarots', pool[i].id);
            options.push({ kind: 'tarot', id: pool[i].id, picked: false });
          }
        }
      } else if (packId === 'celestial') {
        const used = new Set();
        for (let i = 0; i < numChoices; i++) {
          const pl = i === 0 && game.vouchers.has('telescope') ? rollPlanetDef(true) : rollPlanetDef(false);
          if (pl && !used.has(pl.id)) {
            used.add(pl.id);
            options.push({ kind: 'planet', id: pl.id, handId: pl.handId, picked: false });
          } else {
            const fallback = (D.ALL_PLANETS || D.PLANETS).find((p) => !used.has(p.id) && (!p.secret || game.unlockedSecretHands.has(p.handId)));
            if (fallback) {
              used.add(fallback.id);
              options.push({ kind: 'planet', id: fallback.id, handId: fallback.handId, picked: false });
            }
          }
        }
      } else if (packId === 'standard') {
        const enhs = D.ENHANCEMENT_LIST;
        for (let i = 0; i < numChoices; i++) {
          const enh = rand() < 0.65 ? rngPick(enhs) : null;
          const ed = rollEdition(false);
          const seal = rand() < 0.25 ? rngPick(D.SEAL_LIST) : null;
          options.push({
            kind: 'card',
            card: {
              id: game.cardSeq++,
              rank: 2 + Math.floor(rand() * 13),
              suit: rngPick(D.SUITS),
              enhancement: enh,
              edition: ed,
              seal,
              extraChips: 0
            },
            picked: false
          });
        }
      } else if (packId === 'buffoon') {
        const ex = new Set();
        for (let i = 0; i < numChoices; i++) {
          const jDef = rollShopJokerDef(ex, null);
          if (jDef) {
            discover('jokers', jDef.id);
            options.push({ kind: 'joker', id: jDef.id, edition: rollEdition(true), stickers: rollJokerStickers(), picked: false });
          }
        }
      } else if (packId === 'spectral') {
        const regularSpectrals = D.SPECTRALS.filter((s) => !s.rareSpectral);
        const pool = rngShuffle(regularSpectrals.slice());
        let soulRolled = false;
        for (let i = 0; i < Math.min(numChoices, pool.length); i++) {
          if (!soulRolled && D.SPECTRAL_MAP && D.SPECTRAL_MAP.soul && rand() < 0.05) {
            soulRolled = true;
            discover('spectrals', 'soul');
            options.push({ kind: 'spectral', id: 'soul', picked: false });
          } else {
            discover('spectrals', pool[i].id);
            options.push({ kind: 'spectral', id: pool[i].id, picked: false });
          }
        }
      }

      const tempHand = def.needsHand
        ? rngShuffle(game.masterDeck.slice()).slice(0, Math.min(8, game.masterDeck.length)).map((mc) => makeRuntimeCard(mc))
        : [];
      if (tempHand.length > 0 && (game.sortMode === 'rank' || game.sortMode === 'suit')) {
        sortCards(tempHand, game.sortMode);
      }

      game.packState = {
        packId,
        name: o.name || def.name,
        picksLeft: picks,
        needsHand: def.needsHand,
        options,
        hand: tempHand,
        selectedHandIds: new Set(),
        hint: def.needsHand ? '先选下方手牌目标（可拖拽理牌），再点击上方卡牌使用' : '点击上方任意卡牌领取',
        returnState: returnState || 'shop',
        openAnimT: isReduced() ? 0 : 0.34
      };
      setState('pack');
      layoutHand();
      if (PJ.AUDIO && PJ.AUDIO.packOpen) PJ.AUDIO.packOpen();
      if (game.vfx && PJ.VFX && L) {
        const tc = L.tableCenter();
        const isP = !!(L.isPortrait && L.isPortrait());
        PJ.VFX.starDust(game.vfx, tc.x, isP ? 500 : 252);
      }
      persistRun();
      return true;
    }

    function buyShopPack(idx) {
      if (game.state !== 'shop') return false;
      const pk = game.shopPacks[idx];
      if (!pk || pk.sold || game.money < pk.cost) return false;
      game.money -= pk.cost;
      pk.sold = true;
      if (PJ.AUDIO) PJ.AUDIO.buy();
      if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'money', 0.7);
      const def = D.PACK_MAP && D.PACK_MAP[pk.id];
      const tDef = D.PACK_TIERS && pk.tier ? D.PACK_TIERS[pk.tier] : null;
      if (def && tDef && tDef.id !== 'normal') {
        return openPack(pk.id, 'shop', {
          choices: def.choices + (tDef.choicesAdd || 0),
          picks: tDef.picks || def.picks,
          name: (tDef.prefix || '') + def.name
        });
      }
      return openPack(pk.id, 'shop');
    }

    function pickPackOption(idx) {
      if (game.state !== 'pack' || !game.packState) return false;
      const ps = game.packState;
      const opt = ps.options[idx];
      if (!opt || opt.picked || ps.picksLeft <= 0) return false;

      const or = L ? L.packOptionRect(idx, ps.options.length) : { cx: 592, cy: 240 };

      if (opt.kind === 'card') {
        addCardToMaster(opt.card, null);
        opt.picked = true;
        ps.picksLeft--;
        if (PJ.AUDIO) PJ.AUDIO.buy();
        if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, or.cx, or.cy);
        spawnPopup(or.cx, or.cy - 24, '已加入牌组!', '#4ade80', { bg: '#15803d', border: '#ffd166', big: true });
      } else if (opt.kind === 'joker') {
        const cap = getMaxJokers() + (opt.edition === 'negative' ? 1 : 0);
        if (game.jokers.length >= cap) {
          ps.hint = '小丑槽位已满，请先卖出顶部小丑或跳过开包';
          if (PJ.AUDIO) PJ.AUDIO.select(false);
          return false;
        }
        const newIdx = game.jokers.length;
        const slot = L ? L.jokerSlotPos(newIdx, Math.max(5, newIdx + 1)) : { x: 264, y: 26, cx: 301, cy: 76 };
        game.jokers.push(makeJokerInstance(opt.id, opt.edition, slot.x, opt.stickers || []));
        syncJokerPositions(false);
        game.handLimit = getBaseHandLimit();
        opt.picked = true;
        ps.picksLeft--;
        if (PJ.AUDIO) PJ.AUDIO.buy();
        if (game.vfx && PJ.VFX) PJ.VFX.starDust(game.vfx, slot.cx, slot.cy);
      } else {
        // Tarot / Planet / Spectral
        if (!canUseConsumableItem(opt, ps.hand, ps.selectedHandIds)) {
          const def = getConsumableDef(opt);
          if (def && def.targetType === 'cards') {
            ps.hint = '请先在下方选中 ' + (def.minSel === def.maxSel ? def.minSel : def.minSel + '-' + def.maxSel) + ' 张手牌，再点击「' + def.name + '」';
          } else if (def && def.targetType === 'joker') {
            ps.hint = '需要至少 1 张无版本小丑牌才能使用「' + def.name + '」';
          } else if (def && def.targetType === 'soul') {
            ps.hint = '小丑槽位已满，请先卖出顶部小丑再召唤传奇';
          } else if (def && def.targetType === 'fool') {
            ps.hint = game.lastUsedConsumable ? '消耗品槽位已满，请先腾出 1 格再使用愚者' : '本局尚未用过塔罗或星球牌，无法触发愚者';
          }
          if (PJ.AUDIO) PJ.AUDIO.select(false);
          return false;
        }
        applyConsumableEffect(opt, ps.hand, ps.selectedHandIds, { x: or.cx, y: or.cy });
        opt.picked = true;
        ps.picksLeft--;
      }

      if (ps.picksLeft <= 0) {
        const ret = ps.returnState;
        game.packState = null;
        setState(ret);
      }
      persistRun();
      return true;
    }

    function skipPack() {
      if (game.state !== 'pack' || !game.packState) return;
      const ret = game.packState.returnState;
      game.packState = null;
      if (PJ.AUDIO) PJ.AUDIO.select(false);
      setState(ret);
      persistRun();
    }

    function rerollShop() {
      if (game.state !== 'shop' || game.money < game.rerollCost) return;
      game.money -= game.rerollCost;
      game.rerollCost++;
      // Flash Card scaling (+2 mult per shop reroll)
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        const def = D.JOKER_MAP[jk.id];
        if (!jk.debuffed && !jk.bossDisabled && def && def.onShopReroll) {
          if (!jk.state) jk.state = { mult: 0 };
          jk.state.mult = (jk.state.mult || 0) + def.onShopReroll;
          jk.scale = 1.2;
          jk.flash = 0.7;
          const slot = L ? L.jokerSlotPos(i, Math.max(5, game.jokers.length)) : { cx: 300, y: 26, h: 100 };
          spawnPopup(slot.cx, slot.y + slot.h + 4, '闪卡 +' + jk.state.mult + '倍', '#fda4af', { bg: '#4c0519', border: '#fb7185', vy: 18 });
        }
      }
      if (PJ.AUDIO) PJ.AUDIO.select(true);
      if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'money', 0.6);
      populateShop(false);
      persistRun();
    }

    function leaveShop() {
      if (game.state !== 'shop') return;
      // Perkeo Legendary (now Blueprint & Brainstorm copyable!): duplicate 1 random consumable with Negative per copy
      if (game.consumables.length > 0) {
        const perkeoSlots = getEffectiveJokerSlots((def) => !!def.onLeaveShopDuplicate);
        perkeoSlots.forEach((entry) => {
          const src = rngPick(game.consumables);
          if (src && addConsumable(src.kind, src.id, { negative: true })) {
            const slot = L ? L.jokerSlotPos(entry.slotIndex, Math.max(5, game.jokers.length)) : { cx: 300, y: 26, h: 100 };
            entry.joker.scale = 1.26;
            entry.joker.flash = 0.85;
            if (PJ.AUDIO && PJ.AUDIO.foil) PJ.AUDIO.foil();
            spawnPopup(slot.cx, slot.y + slot.h + 6, entry.isCopy ? '复制负片!' : '佩尔科负片复制!', '#2dd4bf', {
              bg: '#0f2e2b',
              border: '#2dd4bf',
              big: true,
              vy: 18
            });
          }
        });
      }
      setState('blindSelect');
      persistRun();
    }

    function selectOwnedJoker(idx) {
      if (game.phase === 'busy') return;
      game.selectedConsumableIdx = -1;
      if (idx < 0 || idx >= game.jokers.length) {
        game.selectedJokerIdx = -1;
        return;
      }
      game.selectedJokerIdx = game.selectedJokerIdx === idx ? -1 : idx;
      if (game.selectedJokerIdx >= 0) {
        const jk = game.jokers[game.selectedJokerIdx];
        if (jk) jk.scale = 1.08;
      }
      if (PJ.AUDIO) PJ.AUDIO.select(game.selectedJokerIdx !== -1);
    }

    function reorderOwnedJoker(fromIdx, toIdx) {
      if (game.phase === 'busy') return false;
      if (fromIdx < 0 || fromIdx >= game.jokers.length || toIdx < 0 || toIdx >= game.jokers.length || fromIdx === toIdx) {
        return false;
      }
      const selectedRef = game.selectedJokerIdx >= 0 ? game.jokers[game.selectedJokerIdx] : null;
      const moved = game.jokers.splice(fromIdx, 1)[0];
      game.jokers.splice(toIdx, 0, moved);
      if (selectedRef) {
        game.selectedJokerIdx = game.jokers.indexOf(selectedRef);
      }
      syncJokerPositions(false);
      if (PJ.AUDIO) PJ.AUDIO.select(true);
      persistRun();
      return true;
    }

    function moveOwnedJoker(dir) {
      const idx = game.selectedJokerIdx;
      if (idx < 0 || idx >= game.jokers.length) return;
      const ni = idx + dir;
      if (ni < 0 || ni >= game.jokers.length) return;
      reorderOwnedJoker(idx, ni);
    }

    function sellOwnedJoker() {
      const idx = game.selectedJokerIdx;
      if (idx < 0 || idx >= game.jokers.length) return false;
      const jk = game.jokers[idx];
      if (jk.stickers && jk.stickers.includes('eternal')) {
        const slot = L ? L.jokerSlotPos(idx, Math.max(5, game.jokers.length)) : { cx: 300, y: 26, h: 100 };
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        spawnPopup(slot.cx, slot.y + slot.h + 4, '永恒小丑无法卖出', '#d8b4fe', { bg: '#2e1065', border: '#a855f7' });
        return false;
      }
      const val = getJokerSellValue(jk);
      const slot = L ? L.jokerSlotPos(idx, Math.max(5, game.jokers.length)) : { cx: 300, cy: 76 };
      game.money += val;
      game.jokers.splice(idx, 1);
      game.selectedJokerIdx = -1;
      game.handLimit = getBaseHandLimit();
      syncJokerPositions(false);
      if (PJ.AUDIO) PJ.AUDIO.buy();
      if (game.vfx && PJ.VFX) PJ.VFX.burstPoof(game.vfx, slot.cx, slot.cy, '#ffd166');
      coinBurst(slot.cx, slot.cy, Math.min(8, Math.max(3, val + 2)));
      persistRun();
      return true;
    }

    function cycleSpeed() {
      const idx = SPEEDS.indexOf(game.speed);
      game.speed = SPEEDS[(idx + 1) % SPEEDS.length];
      saveSpeed(game.speed);
      pulseKey('speed');
      if (PJ.AUDIO) PJ.AUDIO.select(true);
      return game.speed;
    }

    function updateCardPhysics(c, gdt, ease, rotEase) {
      c.x += (c.tx - c.x) * ease;
      c.y += (c.ty - c.y) * ease;
      c.rot += ((c.targetRot || 0) - (c.rot || 0)) * rotEase;

      const stiffness = 180;
      const damping = 16;
      const dtClamped = Math.min(0.033, gdt);
      const force = (1 - (c.scale || 1)) * stiffness;
      c.vScale = ((c.vScale || 0) + force * dtClamped) * Math.max(0, 1 - damping * dtClamped);
      c.scale = (c.scale || 1) + c.vScale * dtClamped;
      if (Math.abs(1 - c.scale) < 0.002 && Math.abs(c.vScale) < 0.01) {
        c.scale = 1;
        c.vScale = 0;
      }

      if (c.flipT < 1) c.flipT = Math.min(1, c.flipT + gdt * 5.2);
      if (c.flash > 0) c.flash = Math.max(0, c.flash - gdt * 3.8);
      if (c.shake > 0) c.shake = Math.max(0, c.shake - gdt);
    }

    function update(dt, realDt) {
      const rdt = realDt !== undefined ? realDt : dt;
      game.realTime += rdt;

      Object.keys(game.keyPulse).forEach((k) => {
        if (game.keyPulse[k] > 0) game.keyPulse[k] = Math.max(0, game.keyPulse[k] - rdt);
      });

      if (game.showMenu) {
        if (game.vfx && PJ.VFX) PJ.VFX.update(game.vfx, game, 0, rdt);
        return;
      }

      const gdt = dt * game.speed;
      const frozen = game.vfx && PJ.VFX ? PJ.VFX.update(game.vfx, game, gdt, rdt) : false;
      if (frozen) return;

      game.time += gdt;
      if (game.bossBanner) {
        game.bossBanner.t += rdt;
        if (game.bossBanner.t >= game.bossBanner.dur) game.bossBanner = null;
      }
      if (game.state === 'cashout') {
        game.cashoutRevealT += rdt;
        const step = Math.floor(game.cashoutRevealT / 0.16);
        if (step > game.cashoutSoundStep && game.cashoutSoundStep < 5) {
          game.cashoutSoundStep = step;
          if (PJ.AUDIO && PJ.AUDIO.cashRow) PJ.AUDIO.cashRow(step);
        }
      }
      if (game.shopRerollT > 0) game.shopRerollT = Math.max(0, game.shopRerollT - rdt);
      if (game.packState && game.packState.openAnimT > 0) {
        game.packState.openAnimT = Math.max(0, game.packState.openAnimT - rdt);
      }

      if (game.queue.length > 0) {
        const head = game.queue[0];
        head.wait -= gdt;
        if (head.wait <= 0) {
          game.queue.shift();
          head.fn();
        }
      }

      const ease = Math.min(1, gdt * 13);
      const rotEase = Math.min(1, gdt * 12);
      for (let i = 0; i < game.hand.length; i++) updateCardPhysics(game.hand[i], gdt, ease, rotEase);
      for (let i = 0; i < game.playedCards.length; i++) updateCardPhysics(game.playedCards[i], gdt, ease, rotEase);
      if (game.packState && game.packState.hand) {
        for (let i = 0; i < game.packState.hand.length; i++) {
          updateCardPhysics(game.packState.hand[i], rdt, Math.min(1, rdt * 14), Math.min(1, rdt * 12));
        }
      }

      syncJokerPositions(false);
      const jEase = Math.min(1, rdt * 16);
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        jk.x += (jk.tx - jk.x) * jEase;
        jk.rot = (jk.rot || 0) * Math.max(0, 1 - rdt * 12);
        const force = (1 - (jk.scale || 1)) * 180;
        const step = Math.min(0.033, rdt);
        jk.vScale = ((jk.vScale || 0) + force * step) * Math.max(0, 1 - 16 * step);
        jk.scale = (jk.scale || 1) + jk.vScale * step;
        if (jk.flash > 0) jk.flash = Math.max(0, jk.flash - rdt * 4);
        if (jk.shake > 0) jk.shake = Math.max(0, jk.shake - gdt);
      }

      if (game.roundRoll) {
        game.roundRoll.t += gdt;
        const p = Math.min(1, game.roundRoll.t / game.roundRoll.dur);
        const eased = 1 - Math.pow(1 - p, 2);
        game.displayRoundScore = Math.round(game.roundRoll.from + (game.roundRoll.to - game.roundRoll.from) * eased);
        if (p >= 1) game.roundRoll = null;
      }

      if (PJ.FX) PJ.FX.update(game, gdt, rdt);
      for (let i = game.popups.length - 1; i >= 0; i--) {
        const p = game.popups[i];
        p.y += p.vy * gdt;
        p.vy *= Math.max(0, 1 - gdt * 1.8);
        p.scale += (1 - p.scale) * Math.min(1, rdt * 22);
        p.life -= gdt;
        if (p.life <= 0) game.popups.splice(i, 1);
      }
    }

    game.api = {
      startNewRun,
      openRunSetup,
      setRunConfig,
      toggleCollection,
      setCollectionTab,
      setCollectionPage,
      resumeSavedRun,
      hasSavedRun,
      getSavedSummary,
      clearSavedRun,
      persistRun,
      returnToTitle,
      toggleMenu,
      toggleDeckOverlay,
      toggleSetting,
      cycleLayoutMode,
      onLayoutChanged,
      pulseKey,
      getBlindInfo,
      rawBoss,
      activeBoss,
      hasActiveChicot,
      getStakeDef,
      getChallengeDef,
      getEffectiveJokerSlots,
      getMaxJokers,
      getMaxConsumables,
      getMaxInterest,
      getJokerSellValue,
      getConsumableDef,
      startBlind,
      skipBlind,
      toggleCard,
      clearSelection,
      sortHand,
      reorderHandCard,
      canPlaySelected,
      canDiscardSelected,
      playSelected,
      skipScoring,
      discardSelected,
      claimCashout,
      enterEndless,
      buyShopItem,
      buyShopJoker,
      buyShopPlanet,
      buyShopVoucher,
      buyShopPack,
      openPack,
      pickPackOption,
      skipPack,
      rerollShop,
      leaveShop,
      selectOwnedJoker,
      moveOwnedJoker,
      reorderOwnedJoker,
      sellOwnedJoker,
      selectConsumable,
      canUseSelectedConsumable,
      useSelectedConsumable,
      sellSelectedConsumable,
      addConsumable,
      addCardToMaster,
      cycleSpeed,
      update
    };

    return game;
  }

  PJ.GAME = { createGame };
})();
