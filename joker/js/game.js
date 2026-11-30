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
      highContrastSuits: true
    };
    try {
      const raw = localStorage.getItem('pj_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.crt === 'boolean') defaults.crt = parsed.crt;
        if (typeof parsed.reducedMotion === 'boolean') defaults.reducedMotion = parsed.reducedMotion;
        if (typeof parsed.highContrastSuits === 'boolean') defaults.highContrastSuits = parsed.highContrastSuits;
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

  function createGame() {
    const D = PJ.DATA;
    const L = PJ.LAYOUT;
    const vfx = PJ.VFX ? PJ.VFX.createVFX() : null;

    const game = {
      state: 'title', // title | blindSelect | play | cashout | shop | gameover | victory
      phase: 'select', // select | busy
      speed: loadSpeed(),
      settings: loadSettings(),
      endless: false,
      ante: 1,
      blindIdx: 0, // 0: small, 1: big, 2: boss
      anteBossId: 'heart_wall',
      money: 4,
      jokers: [], // [{ id, shake, scale, vScale, rot, flash, x, tx }]
      levels: {},
      deck: [],
      hand: [],
      playedCards: [],
      handLimit: 8,
      handsLeft: 4,
      discardsLeft: 3,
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
      showHandTable: false,
      showMenu: false,
      showDeckOverlay: false,
      sortMode: 'rank',
      shopJokers: [],
      shopPlanet: null,
      shopRerollT: 0,
      rerollCost: 5,
      cashoutInfo: null,
      cashoutRevealT: 0,
      queue: [],
      popups: [], // [{ x, y, vy, text, color, bg, border, life, maxLife, scale, big }]
      fx: [],
      vfx,
      roundRoll: null, // { from, to, t, dur }
      pendingOutcome: null, // used for Space skip
      keyPulse: {}, // { play, discard, speed, audio, menu }
      cardSeq: 1,
      time: 0,
      realTime: 0
    };

    function isReduced() {
      return !!(game.settings && game.settings.reducedMotion);
    }

    function setState(next) {
      if (game.state !== next) {
        game.state = next;
        game.showDeckOverlay = false;
        if (next !== 'play') {
          if (PJ.FX) PJ.FX.stopTag(game, 'onfire');
          if (game.vfx) game.vfx.onFire = false;
        }
        if (game.vfx && PJ.VFX) {
          PJ.VFX.triggerTransition(game.vfx);
        }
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

    function resetLevels() {
      game.levels = {};
      D.HAND_ORDER.forEach((id) => {
        game.levels[id] = 1;
      });
    }

    function pickBoss(prevId) {
      const pool = D.BOSSES.filter((b) => b.id !== prevId);
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      return chosen.id;
    }

    function getBlindInfo(idx) {
      const base = D.getAnteBase(game.ante);
      const boss = D.BOSS_MAP[game.anteBossId];
      if (idx === 0) {
        return { idx: 0, kind: 'small', name: '小盲注', target: base, reward: 3, boss: null };
      }
      if (idx === 1) {
        return { idx: 1, kind: 'big', name: '大盲注', target: Math.round(base * 1.5), reward: 4, boss: null };
      }
      return {
        idx: 2,
        kind: boss.id,
        name: 'Boss: ' + boss.name,
        target: Math.round(base * boss.mult),
        reward: 5,
        boss
      };
    }

    function activeBoss() {
      return game.blindIdx === 2 ? D.BOSS_MAP[game.anteBossId] : null;
    }

    function syncJokerPositions(immediate) {
      if (!L) return;
      for (let i = 0; i < game.jokers.length; i++) {
        const slot = L.jokerSlotPos(i);
        const jk = game.jokers[i];
        jk.tx = slot.x;
        if (immediate || jk.x === undefined) jk.x = slot.x;
      }
    }

    function syncUpcomingBlindPreview() {
      const nextInfo = getBlindInfo(game.blindIdx);
      const nextBoss = nextInfo.boss;
      game.targetScore = nextInfo.target;
      game.roundScore = 0;
      game.displayRoundScore = 0;
      game.displayChips = 0;
      game.displayMult = 0;
      game.displayTotal = null;
      game.displayHandName = '--';
      game.displayHandLevel = 0;
      game.handsLeft = nextBoss && nextBoss.hands !== undefined ? nextBoss.hands : 4;
      game.discardsLeft = nextBoss && nextBoss.discards !== undefined ? nextBoss.discards : 3;
    }

    function startNewRun() {
      game.endless = false;
      game.ante = 1;
      game.blindIdx = 0;
      game.anteBossId = pickBoss(null);
      game.money = 4;
      game.jokers = [];
      resetLevels();
      game.deck = [];
      game.hand = [];
      game.playedCards = [];
      game.bestHand = 0;
      game.handsPlayedTotal = 0;
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.selectedJokerIdx = -1;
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
      syncUpcomingBlindPreview();
      setState('blindSelect');
    }

    function returnToTitle() {
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.selectedJokerIdx = -1;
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
      setState('title');
      if (PJ.AUDIO) PJ.AUDIO.select(false);
    }

    function toggleMenu() {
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

    function toggleDeckOverlay() {
      if (game.state !== 'play') return;
      game.showDeckOverlay = !game.showDeckOverlay;
      if (PJ.AUDIO) PJ.AUDIO.select(game.showDeckOverlay);
    }

    function buildDeck() {
      const dp = L ? L.deckPos() : { x: 856, y: 350 };
      const cards = [];
      for (let s = 0; s < D.SUITS.length; s++) {
        for (let r = 2; r <= 14; r++) {
          cards.push({
            id: game.cardSeq++,
            rank: r,
            suit: D.SUITS[s],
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
          });
        }
      }
      return shuffle(cards);
    }

    function layoutHand() {
      const n = game.hand.length;
      if (n === 0 || !L) return;
      for (let i = 0; i < n; i++) {
        const c = game.hand[i];
        const pos = L.handCardLayout(i, n, game.selectedIds.has(c.id));
        c.tx = pos.tx;
        c.ty = pos.ty;
        c.targetRot = pos.rot;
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

    function sortHand(mode) {
      if (mode) game.sortMode = mode;
      const suitOrder = { S: 0, H: 1, C: 2, D: 3 };
      if (game.sortMode === 'rank') {
        game.hand.sort((a, b) => (b.rank !== a.rank ? b.rank - a.rank : suitOrder[a.suit] - suitOrder[b.suit]));
      } else {
        game.hand.sort((a, b) => (a.suit !== b.suit ? suitOrder[a.suit] - suitOrder[b.suit] : b.rank - a.rank));
      }
      layoutHand();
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
      const evalRes = PJ.POKER.evaluateHand(sel);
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
      sortHand(game.sortMode);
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

    function startBlind(idx) {
      if (idx !== game.blindIdx) return;
      const info = getBlindInfo(idx);
      const boss = info.boss;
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
      game.handsLeft = boss && boss.hands !== undefined ? boss.hands : 4;
      game.discardsLeft = boss && boss.discards !== undefined ? boss.discards : 3;
      game.handLimit = 8 + (boss && boss.handDelta ? boss.handDelta : 0);
      game.deck = buildDeck();
      game.hand = [];
      game.playedCards = [];
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.selectedJokerIdx = -1;
      game.queue = [];
      game.popups = [];
      game.fx = [];
      game.roundRoll = null;

      if (boss && L) {
        const tc = L.tableCenter();
        fx('hex-sigil', tc.x, tc.y + 38, {
          scale: 1.5,
          rate: 1.5,
          layer: 'under',
          blend: 'lighter',
          alpha: 0.88
        });
        if (game.vfx && PJ.VFX) {
          PJ.VFX.shake(game.vfx, 5, 0.3, isReduced());
          PJ.VFX.flash(game.vfx, '#e63946', 0.16, 0.22, isReduced());
        }
      }

      enqueueDeal(game.handLimit, () => {
        game.phase = 'select';
        updatePreview();
      });
    }

    function toggleCard(cardId) {
      if (game.state !== 'play' || game.phase !== 'select') return;
      const card = game.hand.find((c) => c.id === cardId);
      if (game.selectedIds.has(cardId)) {
        game.selectedIds.delete(cardId);
        if (card) {
          card.scale = 0.96;
          card.vScale = 1.6;
        }
        if (PJ.AUDIO) PJ.AUDIO.select(false);
      } else if (game.selectedIds.size < 5) {
        game.selectedIds.add(cardId);
        if (card) {
          card.scale = 1.1;
          card.vScale = 1.8;
        }
        if (PJ.AUDIO) PJ.AUDIO.select(true);
      }
      layoutHand();
      updatePreview();
    }

    function clearSelection() {
      if (game.state !== 'play' || game.phase !== 'select') return;
      if (game.selectedIds.size > 0) {
        game.selectedIds.clear();
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        layoutHand();
        updatePreview();
      }
    }

    function spawnPopup(x, y, text, color, opts) {
      const o = opts || {};
      game.popups.push({
        x,
        y,
        vy: o.vy !== undefined ? o.vy : -30,
        text,
        color,
        bg: o.bg || null,
        border: o.border || '#090c12',
        big: !!o.big,
        scale: 0.4,
        life: o.life || 0.82,
        maxLife: o.life || 0.82
      });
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

    function igniteOnFire() {
      if (game.vfx && game.vfx.onFire) return;
      if (game.vfx) game.vfx.onFire = true;
      if (!L) return;

      // Looping flames behind left sidebar chips & mult boxes
      const chA = L.chipsBoxAnchor();
      const muA = L.multBoxAnchor();
      fx('flame-pillar', chA.x, chA.y + 22, {
        scale: 0.46,
        rate: 1.25,
        from: 20,
        to: 96,
        layer: 'sidebar',
        blend: 'lighter',
        loop: true,
        tag: 'onfire',
        alpha: 0.85
      });
      fx('flame-pillar', muA.x, muA.y + 22, {
        scale: 0.5,
        rate: 1.35,
        from: 42,
        to: 112,
        layer: 'sidebar',
        blend: 'lighter',
        loop: true,
        tag: 'onfire',
        alpha: 0.9
      });

      // Flanking flames behind played cards
      if (game.playedCards.length > 0) {
        const xs = game.playedCards.map((c) => c.tx);
        const left = Math.min(...xs) - 18;
        const right = Math.max(...xs) + L.CARD_W + 18;
        const baseY = L.PLAYED_STAGE.y + L.PLAYED_STAGE.h - 4;
        const pillar = {
          scale: 0.68,
          rate: 1.35,
          from: 18,
          to: 98,
          layer: 'cards-under',
          blend: 'lighter',
          loop: true,
          tag: 'onfire',
          alpha: 0.88
        };
        fx('flame-pillar', left, baseY, pillar);
        fx('flame-pillar', right, baseY, { ...pillar, from: 38, to: 114, flipX: true });
      }
    }

    function finishRoundOutcome() {
      if (PJ.FX) PJ.FX.stopTag(game, 'onfire');
      if (game.vfx) game.vfx.onFire = false;

      game.playedCards = [];
      game.displayTotal = null;
      game.roundRoll = null;
      game.displayRoundScore = game.roundScore;
      const info = getBlindInfo(game.blindIdx);

      if (game.roundScore >= game.targetScore) {
        if (PJ.AUDIO) PJ.AUDIO.win();
        const tc = L ? L.tableCenter() : { x: 592, y: 268 };
        fx('firework-burst', tc.x - 190, 180, { scale: 0.78, rate: 1.35, layer: 'over', blend: 'lighter' });
        fx('firework-burst', tc.x + 190, 172, { scale: 0.78, rate: 1.35, delay: 0.22, layer: 'over', blend: 'lighter' });
        fx('firework-burst', tc.x, 128, { scale: 0.72, rate: 1.35, delay: 0.44, layer: 'over', blend: 'lighter' });
        if (game.vfx && PJ.VFX) {
          PJ.VFX.shake(game.vfx, 5.5, 0.3, isReduced());
          PJ.VFX.flash(game.vfx, '#ffd166', 0.2, 0.2, isReduced());
        }

        const interest = Math.min(5, Math.floor(game.money / 5));
        const handsBonus = game.handsLeft;
        const totalEarn = info.reward + handsBonus + interest;
        game.cashoutInfo = {
          blindName: info.name,
          blindKind: info.kind,
          reward: info.reward,
          handsBonus,
          interest,
          total: totalEarn
        };
        game.cashoutRevealT = 0;
        setState('cashout');
        game.phase = 'select';
        game.pendingOutcome = null;
        return;
      }

      if (game.handsLeft <= 0 || (game.hand.length === 0 && game.deck.length === 0)) {
        if (PJ.AUDIO) PJ.AUDIO.lose();
        setState('gameover');
        game.phase = 'select';
        game.pendingOutcome = null;
        return;
      }

      const need = Math.min(game.handLimit - game.hand.length, game.deck.length);
      if (need > 0) {
        enqueueDeal(need, () => {
          if (game.hand.length === 0 && game.deck.length === 0) {
            if (PJ.AUDIO) PJ.AUDIO.lose();
            setState('gameover');
          }
          game.phase = 'select';
          updatePreview();
        });
      } else {
        game.phase = 'select';
        updatePreview();
      }
      game.pendingOutcome = null;
    }

    function playSelected() {
      if (!canPlaySelected()) return;
      pulseKey('play');
      game.showDeckOverlay = false;
      game.phase = 'busy';
      game.handsLeft--;
      game.handsPlayedTotal++;
      if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'hands', 0.9);

      const sel = game.hand.filter((c) => game.selectedIds.has(c.id));
      game.hand = game.hand.filter((c) => !game.selectedIds.has(c.id));
      game.selectedIds.clear();
      game.previewScoringIds.clear();
      game.playedCards = sel;
      layoutHand();
      layoutPlayed();

      const res = PJ.POKER.computeScore(sel, game.jokers, {
        levels: game.levels,
        boss: activeBoss(),
        discardsLeft: game.discardsLeft,
        money: game.money,
        deckCount: game.deck.length
      });

      if (res.total > game.bestHand) game.bestHand = res.total;
      const prevScore = game.roundScore;
      const nextScore = prevScore + res.total;
      game.pendingOutcome = { res, nextScore };

      game.queue = [];
      game.queue.push({ wait: 0.24, fn() {} });

      let soundStep = 0;
      for (let i = 0; i < res.events.length; i++) {
        const ev = res.events[i];
        const waitDur = ev.kind === 'base' ? 0.22 : ev.kind === 'card' ? 0.33 : 0.38;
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

            // Mid-hand early ignition if current running chips*mult already clears blind!
            if (prevScore + Math.floor(ev.chipsAfter * ev.multAfter) >= game.targetScore) {
              igniteOnFire();
            }

            if (ev.kind === 'base') {
              if (game.vfx && PJ.VFX) {
                PJ.VFX.bump(game.vfx, 'chips', 0.6);
                PJ.VFX.bump(game.vfx, 'mult', 0.6);
              }
            } else if (ev.kind === 'card') {
              const card = game.playedCards.find((c) => c.id === ev.cardId);
              if (card) {
                const cx = card.tx + cw / 2;
                const cy = card.ty + ch / 2;
                card.shake = 0.24;
                if (ev.text !== '已削弱') {
                  card.scale = 1.2;
                  card.vScale = 0;
                  card.rot = (stepIndex % 2 === 0 ? 1 : -1) * 0.13;
                  card.flash = 0.72;
                  spawnPopup(cx, card.ty - 14, ev.text, '#ffffff', {
                    bg: '#1d5bbf',
                    border: '#7dd3fc',
                    vy: -34
                  });
                  fx('hit-spark', cx, cy + 8, {
                    scale: 0.72,
                    rate: 1.35,
                    layer: 'cards-over',
                    blend: 'lighter'
                  });
                  if (game.vfx && PJ.VFX) {
                    PJ.VFX.burstChips(game.vfx, cx, cy, 1 + soundStep * 0.12);
                    PJ.VFX.bump(game.vfx, 'chips', 1.0);
                  }
                } else {
                  spawnPopup(cx, card.ty - 12, ev.text, '#cbd5e1', {
                    bg: '#334155',
                    border: '#ef4444',
                    vy: -22
                  });
                }
              }
              if (PJ.AUDIO) PJ.AUDIO.chip(soundStep++);
            } else if (ev.kind === 'joker') {
              const jk = game.jokers[ev.jokerIndex];
              const slot = L ? L.jokerSlotPos(ev.jokerIndex) : { cx: 300, cy: 76, y: 26, h: 100 };
              if (jk) {
                jk.shake = 0.28;
                jk.scale = ev.isXMult ? 1.28 : 1.2;
                jk.vScale = 0;
                jk.rot = (stepIndex % 2 === 0 ? 1 : -1) * (ev.isXMult ? 0.16 : 0.11);
                jk.flash = 0.85;
              }
              const isChipBonus = ev.color === '#3a86ff';
              spawnPopup(
                slot.cx,
                slot.y + slot.h + 6,
                ev.text,
                '#ffffff',
                {
                  bg: ev.isXMult ? '#b91c1c' : isChipBonus ? '#1d5bbf' : '#c92a42',
                  border: ev.isXMult ? '#ffd166' : isChipBonus ? '#7dd3fc' : '#fda4af',
                  vy: 20,
                  big: !!ev.isXMult
                }
              );

              if (ev.isXMult) {
                fx('crit-hit', slot.cx, slot.cy, {
                  scale: 0.72,
                  rate: 1.3,
                  layer: 'cards-over',
                  blend: 'lighter'
                });
                if (game.vfx && PJ.VFX) {
                  PJ.VFX.burstMult(game.vfx, slot.cx, slot.cy, true);
                  PJ.VFX.bump(game.vfx, 'mult', 1.35);
                  PJ.VFX.shake(game.vfx, 5.5, 0.22, isReduced());
                  PJ.VFX.hitstop(game.vfx, 0.032, isReduced());
                  PJ.VFX.flash(game.vfx, '#ff4d6d', 0.16, 0.15, isReduced());
                }
              } else {
                fx('collect-burst', slot.cx, slot.cy + 14, {
                  scale: 0.68,
                  rate: 1.45,
                  layer: 'cards-over',
                  blend: 'lighter'
                });
                if (game.vfx && PJ.VFX) {
                  if (isChipBonus) {
                    PJ.VFX.burstChips(game.vfx, slot.cx, slot.cy, 1.3);
                    PJ.VFX.bump(game.vfx, 'chips', 1.05);
                  } else {
                    PJ.VFX.burstMult(game.vfx, slot.cx, slot.cy, false);
                    PJ.VFX.bump(game.vfx, 'mult', 1.1);
                  }
                }
              }

              if (ev.cardId) {
                const card = game.playedCards.find((c) => c.id === ev.cardId);
                if (card) {
                  card.shake = 0.2;
                  card.scale = 1.14;
                  card.flash = 0.55;
                }
              }

              if (PJ.AUDIO) {
                if (ev.isXMult) PJ.AUDIO.xmult();
                else PJ.AUDIO.mult(soundStep++);
              }
            }
          }
        });
      }

      game.queue.push({
        wait: 0.48,
        fn() {
          game.displayTotal = res.total;
          if (PJ.AUDIO) PJ.AUDIO.mult(soundStep + 2);
          if (game.vfx && PJ.VFX) {
            PJ.VFX.bump(game.vfx, 'total', 1.35);
            PJ.VFX.bump(game.vfx, 'scoreBar', 1.2);
          }
          if (nextScore >= game.targetScore) {
            igniteOnFire();
            if (game.vfx && PJ.VFX) {
              PJ.VFX.shake(game.vfx, 4.5, 0.25, isReduced());
              PJ.VFX.flash(game.vfx, '#ffd166', 0.15, 0.18, isReduced());
            }
          }
        }
      });

      game.queue.push({
        wait: 0.58,
        fn() {
          game.roundRoll = { from: prevScore, to: nextScore, t: 0, dur: 0.52 };
          game.roundScore = nextScore;
        }
      });

      game.queue.push({
        wait: 0.26,
        fn() {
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
      const { res, nextScore } = game.pendingOutcome;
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
      if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'discards', 0.9);
      if (PJ.AUDIO) PJ.AUDIO.discard();

      const selIds = new Set(game.selectedIds);
      const cw = L ? L.CARD_W : 68;
      const ch = L ? L.CARD_H : 96;
      const suitCols = PJ.ART ? PJ.ART.suitColors(game.settings.highContrastSuits) : {};
      game.hand.forEach((c) => {
        if (selIds.has(c.id)) {
          const cx = c.x + cw / 2;
          const cy = c.y + ch / 2;
          fx('poof', cx, cy + 16, { scale: 0.68, rate: 1.6, layer: 'cards-over' });
          if (game.vfx && PJ.VFX) {
            PJ.VFX.discardShreds(game.vfx, cx, cy, suitCols[c.suit]);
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
      });
    }

    function rollShopJoker(excludeIds) {
      const owned = new Set(game.jokers.map((j) => j.id));
      const candidates = D.JOKERS.filter((j) => !owned.has(j.id) && !excludeIds.has(j.id));
      if (candidates.length === 0) return null;

      const byRarity = { common: [], uncommon: [], rare: [] };
      candidates.forEach((j) => byRarity[j.rarity].push(j));

      const roll = Math.random() * 100;
      let targetRarity = roll < 70 ? 'common' : roll < 95 ? 'uncommon' : 'rare';
      if (byRarity[targetRarity].length === 0) {
        if (byRarity.common.length > 0) targetRarity = 'common';
        else if (byRarity.uncommon.length > 0) targetRarity = 'uncommon';
        else targetRarity = 'rare';
      }
      const pool = byRarity[targetRarity];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      excludeIds.add(pick.id);
      return { id: pick.id, cost: pick.cost, sold: false };
    }

    function populateShop() {
      const ex = new Set();
      const j1 = rollShopJoker(ex);
      const j2 = rollShopJoker(ex);
      game.shopJokers = [j1, j2].filter(Boolean);
      const pl = D.PLANETS[Math.floor(Math.random() * D.PLANETS.length)];
      game.shopPlanet = { ...pl, sold: false };
      game.shopRerollT = 0.24;
    }

    function enterShop() {
      syncUpcomingBlindPreview();
      setState('shop');
      game.phase = 'select';
      game.rerollCost = 5;
      game.selectedJokerIdx = -1;
      populateShop();
    }

    function coinBurst(fromX, fromY, count) {
      const ma = L ? L.moneyAnchor() : { x: 112, y: 390 };
      fx('coin-spin', ma.x - 68, ma.y + 8, { scale: 0.65, rate: 1.5, layer: 'sidebar' });
      fx('coin-spin', ma.x + 68, ma.y + 8, { scale: 0.65, rate: 1.5, delay: 0.1, layer: 'sidebar' });
      if (game.vfx && PJ.VFX) {
        PJ.VFX.flyCoins(game.vfx, fromX !== undefined ? fromX : ma.x, fromY !== undefined ? fromY : ma.y, ma.x, ma.y, count || 7);
        PJ.VFX.bump(game.vfx, 'money', 1.1);
      }
    }

    function claimCashout() {
      if (game.state !== 'cashout' || !game.cashoutInfo) return;
      if (PJ.AUDIO) PJ.AUDIO.buy();
      const earn = game.cashoutInfo.total;
      game.money += earn;
      const cp = L ? L.CASHOUT_PANEL : { x: 332, y: 164, w: 520, h: 332 };
      coinBurst(cp.x + cp.w / 2, cp.y + cp.h - 54, Math.min(12, Math.max(5, earn)));
      game.cashoutInfo = null;
      game.blindIdx++;
      if (game.blindIdx >= 3) {
        if (game.ante === 8 && !game.endless) {
          setState('victory');
          return;
        }
        game.ante++;
        game.blindIdx = 0;
        game.anteBossId = pickBoss(game.anteBossId);
      }
      enterShop();
    }

    function enterEndless() {
      if (game.state !== 'victory') return;
      game.endless = true;
      game.ante++;
      game.blindIdx = 0;
      game.anteBossId = pickBoss(game.anteBossId);
      enterShop();
    }

    function buyShopJoker(idx) {
      if (game.state !== 'shop') return;
      const item = game.shopJokers[idx];
      if (!item || item.sold) return;
      if (game.money < item.cost || game.jokers.length >= 5) return;
      game.money -= item.cost;
      item.sold = true;
      const newIdx = game.jokers.length;
      const targetSlot = L ? L.jokerSlotPos(newIdx) : { x: 264, y: 26, cx: 301, cy: 76 };
      const shopSlot = L ? L.shopJokerRect(idx) : { cardX: 320, cardY: 220 };
      game.jokers.push({
        id: item.id,
        shake: 0.2,
        scale: 1.24,
        vScale: 0,
        rot: 0,
        flash: 0.7,
        x: targetSlot.x,
        tx: targetSlot.x
      });
      if (PJ.AUDIO) PJ.AUDIO.buy();
      fx('collect-burst', targetSlot.cx, targetSlot.cy + 14, {
        scale: 0.75,
        rate: 1.4,
        layer: 'over',
        blend: 'lighter'
      });
      if (game.vfx && PJ.VFX) {
        PJ.VFX.addFlyCard(game.vfx, item.id, shopSlot.cardX, shopSlot.cardY, targetSlot.x, targetSlot.y);
        PJ.VFX.bump(game.vfx, 'money', 0.7);
      }
    }

    function buyShopPlanet() {
      if (game.state !== 'shop') return;
      const pl = game.shopPlanet;
      if (!pl || pl.sold || game.money < pl.cost) return;
      game.money -= pl.cost;
      pl.sold = true;
      game.levels[pl.handId] = (game.levels[pl.handId] || 1) + 1;
      if (PJ.AUDIO) PJ.AUDIO.buy();
      const pr = L ? L.shopPlanetRect() : { cardCx: 818, cardCy: 268 };
      fx('power-star', pr.cardCx, pr.cardCy + 20, {
        scale: 1.05,
        rate: 1.35,
        layer: 'over',
        blend: 'lighter'
      });
      if (game.vfx && PJ.VFX) {
        PJ.VFX.starDust(game.vfx, pr.cardCx, pr.cardCy);
        PJ.VFX.bump(game.vfx, 'money', 0.7);
      }
      spawnPopup(pr.cardCx, pr.cardCy - 36, D.HANDS[pl.handId].name + ' Lv.' + game.levels[pl.handId], '#ffd166', {
        bg: '#0c2d57',
        border: '#38bdf8',
        big: true
      });
    }

    function rerollShop() {
      if (game.state !== 'shop' || game.money < game.rerollCost) return;
      game.money -= game.rerollCost;
      game.rerollCost++;
      if (PJ.AUDIO) PJ.AUDIO.select(true);
      if (game.vfx && PJ.VFX) PJ.VFX.bump(game.vfx, 'money', 0.6);
      populateShop();
    }

    function leaveShop() {
      if (game.state !== 'shop') return;
      game.selectedJokerIdx = -1;
      setState('blindSelect');
    }

    function selectOwnedJoker(idx) {
      if (game.phase === 'busy') return;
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

    function moveOwnedJoker(dir) {
      const idx = game.selectedJokerIdx;
      if (idx < 0 || idx >= game.jokers.length) return;
      const ni = idx + dir;
      if (ni < 0 || ni >= game.jokers.length) return;
      const tmp = game.jokers[idx];
      game.jokers[idx] = game.jokers[ni];
      game.jokers[ni] = tmp;
      game.selectedJokerIdx = ni;
      syncJokerPositions(false);
      if (PJ.AUDIO) PJ.AUDIO.select(true);
    }

    function sellOwnedJoker() {
      const idx = game.selectedJokerIdx;
      if (idx < 0 || idx >= game.jokers.length) return;
      const def = D.JOKER_MAP[game.jokers[idx].id];
      const val = Math.max(1, Math.floor(def.cost / 2));
      const slot = L ? L.jokerSlotPos(idx) : { cx: 300, cy: 76 };
      game.money += val;
      game.jokers.splice(idx, 1);
      game.selectedJokerIdx = -1;
      syncJokerPositions(false);
      if (PJ.AUDIO) PJ.AUDIO.buy();
      fx('poof', slot.cx, slot.cy + 16, { scale: 0.68, rate: 1.6, layer: 'over' });
      coinBurst(slot.cx, slot.cy, Math.min(8, Math.max(3, val + 2)));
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

      // Damped spring toward scale = 1.0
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

      // Key pulse feedback decays on realTime
      Object.keys(game.keyPulse).forEach((k) => {
        if (game.keyPulse[k] > 0) game.keyPulse[k] = Math.max(0, game.keyPulse[k] - rdt);
      });

      if (game.showMenu) {
        // Still allow swirl background updates if toggled in menu
        if (game.vfx && PJ.VFX) PJ.VFX.update(game.vfx, game, 0, rdt);
        return;
      }

      const gdt = dt * game.speed;
      const frozen = game.vfx && PJ.VFX ? PJ.VFX.update(game.vfx, game, gdt, rdt) : false;
      if (frozen) return;

      game.time += gdt;
      if (game.state === 'cashout') {
        game.cashoutRevealT += rdt;
      }
      if (game.shopRerollT > 0) {
        game.shopRerollT = Math.max(0, game.shopRerollT - rdt);
      }

      // Action queue processing
      if (game.queue.length > 0) {
        const head = game.queue[0];
        head.wait -= gdt;
        if (head.wait <= 0) {
          game.queue.shift();
          head.fn();
        }
      }

      // Card & Joker physics
      const ease = Math.min(1, gdt * 13);
      const rotEase = Math.min(1, gdt * 12);
      for (let i = 0; i < game.hand.length; i++) {
        updateCardPhysics(game.hand[i], gdt, ease, rotEase);
      }
      for (let i = 0; i < game.playedCards.length; i++) {
        updateCardPhysics(game.playedCards[i], gdt, ease, rotEase);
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

      // Round score roll animation
      if (game.roundRoll) {
        game.roundRoll.t += gdt;
        const p = Math.min(1, game.roundRoll.t / game.roundRoll.dur);
        const eased = 1 - Math.pow(1 - p, 2);
        game.displayRoundScore = Math.round(
          game.roundRoll.from + (game.roundRoll.to - game.roundRoll.from) * eased
        );
        if (p >= 1) game.roundRoll = null;
      }

      // Sprite FX & Popups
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
      returnToTitle,
      toggleMenu,
      toggleDeckOverlay,
      toggleSetting,
      pulseKey,
      getBlindInfo,
      activeBoss,
      startBlind,
      toggleCard,
      clearSelection,
      sortHand,
      canPlaySelected,
      canDiscardSelected,
      playSelected,
      skipScoring,
      discardSelected,
      claimCashout,
      enterEndless,
      buyShopJoker,
      buyShopPlanet,
      rerollShop,
      leaveShop,
      selectOwnedJoker,
      moveOwnedJoker,
      sellOwnedJoker,
      cycleSpeed,
      update
    };

    return game;
  }

  PJ.GAME = { createGame };
})();
