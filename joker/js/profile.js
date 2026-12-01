(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const PROFILE_KEY = 'pj_profile_v1';
  const DISC_KINDS = ['jokers', 'tarots', 'spectrals', 'vouchers', 'bosses'];

  function defaultStorage() {
    try {
      if (typeof localStorage !== 'undefined') return localStorage;
    } catch (e) {}
    return null;
  }

  function makeEmptyProfile() {
    return {
      version: 1,
      discovered: {
        jokers: [],
        tarots: [],
        spectrals: [],
        vouchers: [],
        bosses: []
      },
      deckWins: {},
      stats: {
        runsPlayed: 0,
        runsWon: 0,
        bestHand: 0,
        highestAnte: 0,
        totalHandsPlayed: 0,
        handCounts: {}
      }
    };
  }

  function sanitizeProfile(raw) {
    const p = makeEmptyProfile();
    if (!raw || typeof raw !== 'object') return p;
    if (raw.discovered && typeof raw.discovered === 'object') {
      DISC_KINDS.forEach((k) => {
        if (Array.isArray(raw.discovered[k])) {
          p.discovered[k] = Array.from(new Set(raw.discovered[k].filter((x) => typeof x === 'string')));
        }
      });
    }
    if (raw.deckWins && typeof raw.deckWins === 'object') {
      Object.keys(raw.deckWins).forEach((deckId) => {
        const v = Number(raw.deckWins[deckId]);
        if (Number.isFinite(v) && v >= 0) p.deckWins[deckId] = Math.floor(v);
      });
    }
    if (raw.stats && typeof raw.stats === 'object') {
      p.stats.runsPlayed = Math.max(0, Number(raw.stats.runsPlayed) || 0);
      p.stats.runsWon = Math.max(0, Number(raw.stats.runsWon) || 0);
      p.stats.bestHand = Math.max(0, Number(raw.stats.bestHand) || 0);
      p.stats.highestAnte = Math.max(0, Number(raw.stats.highestAnte) || 0);
      p.stats.totalHandsPlayed = Math.max(0, Number(raw.stats.totalHandsPlayed) || 0);
      if (raw.stats.handCounts && typeof raw.stats.handCounts === 'object') {
        Object.keys(raw.stats.handCounts).forEach((hid) => {
          const cnt = Math.max(0, Math.floor(Number(raw.stats.handCounts[hid]) || 0));
          if (cnt > 0) p.stats.handCounts[hid] = cnt;
        });
      }
    }
    return p;
  }

  function load(storage) {
    const store = storage || defaultStorage();
    if (!store) return makeEmptyProfile();
    try {
      const raw = store.getItem(PROFILE_KEY);
      if (!raw) return makeEmptyProfile();
      return sanitizeProfile(JSON.parse(raw));
    } catch (e) {
      return makeEmptyProfile();
    }
  }

  function save(profile, storage) {
    const store = storage || defaultStorage();
    if (!store || !profile) return false;
    try {
      store.setItem(PROFILE_KEY, JSON.stringify(profile));
      return true;
    } catch (e) {
      return false;
    }
  }

  function reset(storage) {
    const store = storage || defaultStorage();
    if (!store) return;
    try {
      store.removeItem(PROFILE_KEY);
    } catch (e) {}
  }

  function recordDiscovery(kind, id, storage) {
    if (!id || !DISC_KINDS.includes(kind)) return false;
    const p = load(storage);
    if (p.discovered[kind].includes(id)) return false;
    p.discovered[kind].push(id);
    save(p, storage);
    return true;
  }

  function recordRunStart(seeded, storage) {
    if (seeded) return;
    const p = load(storage);
    p.stats.runsPlayed++;
    save(p, storage);
  }

  function recordHandPlayed(handType, score, ante, seeded, storage) {
    if (seeded) return;
    const p = load(storage);
    p.stats.totalHandsPlayed++;
    if (score > p.stats.bestHand) p.stats.bestHand = score;
    if (ante > p.stats.highestAnte) p.stats.highestAnte = ante;
    if (handType) {
      p.stats.handCounts[handType] = (p.stats.handCounts[handType] || 0) + 1;
    }
    save(p, storage);
  }

  function recordRunEnd(game, won, storage) {
    const D = PJ.DATA;
    if (!game || game.seeded) return { newMedal: false, stakeIdx: -1 };
    const p = load(storage);
    if (game.bestHand > p.stats.bestHand) p.stats.bestHand = game.bestHand;
    if (game.ante > p.stats.highestAnte) p.stats.highestAnte = game.ante;

    let newMedal = false;
    let stakeIdx = -1;
    if (won) {
      p.stats.runsWon++;
      const deckId = game.deckId || 'red';
      const stDef = D && D.STAKE_MAP && D.STAKE_MAP[game.stakeId || 'white'];
      stakeIdx = stDef ? stDef.tier : 0;
      const prev = p.deckWins[deckId] !== undefined ? p.deckWins[deckId] : -1;
      if (stakeIdx > prev) {
        p.deckWins[deckId] = stakeIdx;
        newMedal = true;
      }
    }
    save(p, storage);
    return { newMedal, stakeIdx };
  }

  function getDiscoveryProgress(storage) {
    const D = PJ.DATA || {};
    const p = load(storage);
    const counts = {
      jokers: { found: p.discovered.jokers.length, total: (D.JOKERS || []).length },
      tarots: { found: p.discovered.tarots.length, total: (D.TAROTS || []).length },
      spectrals: { found: p.discovered.spectrals.length, total: (D.SPECTRALS || []).length },
      vouchers: { found: p.discovered.vouchers.length, total: (D.VOUCHERS || []).length },
      bosses: { found: p.discovered.bosses.length, total: (D.BOSSES || []).length }
    };
    let foundAll = 0;
    let totalAll = 0;
    DISC_KINDS.forEach((k) => {
      foundAll += counts[k].found;
      totalAll += counts[k].total;
    });
    return {
      profile: p,
      counts,
      foundAll,
      totalAll,
      pct: totalAll > 0 ? Math.round((foundAll / totalAll) * 100) : 0
    };
  }

  function getMostPlayedHand(profile) {
    const D = PJ.DATA || {};
    const hc = (profile && profile.stats && profile.stats.handCounts) || {};
    let bestId = null;
    let bestCnt = 0;
    Object.keys(hc).forEach((hid) => {
      if (hc[hid] > bestCnt) {
        bestCnt = hc[hid];
        bestId = hid;
      }
    });
    if (!bestId) return { id: null, name: '暂无', count: 0 };
    const def = D.HANDS && D.HANDS[bestId];
    return { id: bestId, name: def ? def.name : bestId, count: bestCnt };
  }

  function computeBuildTitle(game) {
    const D = PJ.DATA || {};
    const jIds = new Set((game.jokers || []).map((j) => j.id));
    const hasLegendary = (game.jokers || []).some((j) => D.JOKER_MAP && D.JOKER_MAP[j.id] && D.JOKER_MAP[j.id].rarity === 'legendary');
    const steelCnt = (game.masterDeck || []).filter((c) => c.enhancement === 'steel').length;
    const glassCnt = (game.masterDeck || []).filter((c) => c.enhancement === 'glass').length;

    if (jIds.has('baron') && (jIds.has('mime') || steelCnt >= 4)) {
      return { title: '钢铁男爵', color: '#cbd5e1' };
    }
    if (jIds.has('photo') && jIds.has('hanging_chad')) {
      return { title: '照片悬挂宗师', color: '#ffd166' };
    }
    if (jIds.has('blueprint') && jIds.has('brainstorm')) {
      return { title: '双镜建筑师', color: '#38bdf8' };
    }
    if (hasLegendary) {
      return { title: '传奇缔造者', color: '#c084fc' };
    }
    if (game.deckId === 'plasma') {
      return { title: '等离子均衡师', color: '#e879f9' };
    }
    if (jIds.has('oops_all_6s') && (glassCnt >= 3 || (game.glassBrokenCount || 0) >= 2)) {
      return { title: '天命玻璃赌徒', color: '#4ade80' };
    }
    if (jIds.has('vampire') || jIds.has('constellation') || jIds.has('hologram')) {
      return { title: '叠层巨兽', color: '#fb7185' };
    }
    const hc = game.handPlayCounts || {};
    if ((hc.FLUSH_FIVE || 0) + (hc.FIVE_OF_A_KIND || 0) + (hc.FLUSH_HOUSE || 0) >= 2) {
      return { title: '禁忌牌型炼金师', color: '#f0abfc' };
    }
    if ((hc.FLUSH || 0) >= Math.max(4, (game.handsPlayedTotal || 0) * 0.45)) {
      return { title: '同花主宰', color: '#38bdf8' };
    }
    if ((game.money || 0) >= 60) {
      return { title: '筹码大亨', color: '#ffd166' };
    }
    return { title: '像素牌手', color: '#94a3b8' };
  }

  PJ.PROFILE = {
    PROFILE_KEY,
    load,
    save,
    reset,
    recordDiscovery,
    recordRunStart,
    recordHandPlayed,
    recordRunEnd,
    getDiscoveryProgress,
    getMostPlayedHand,
    computeBuildTitle
  };
})();
