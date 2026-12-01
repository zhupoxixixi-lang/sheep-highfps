(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const SEED_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function normalizeSeed(raw) {
    if (raw === null || raw === undefined) return '';
    return String(raw)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8);
  }

  function formatSeed(raw) {
    const clean = normalizeSeed(raw);
    if (clean.length > 4) {
      return clean.slice(0, 4) + '-' + clean.slice(4);
    }
    return clean;
  }

  function randomSeedCode() {
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += SEED_CHARS[Math.floor(Math.random() * SEED_CHARS.length)];
    }
    return out;
  }

  // FNV-1a 32-bit hash -> non-zero uint32 seed state
  function hashSeed(seedStr) {
    const s = normalizeSeed(seedStr) || 'PIXELJKR';
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return (h >>> 0) || 0x9e3779b9;
  }

  function createRng(seedOrState) {
    let state =
      typeof seedOrState === 'number' && Number.isFinite(seedOrState)
        ? (seedOrState >>> 0) || 0x9e3779b9
        : hashSeed(seedOrState);

    function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    function int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    }

    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }

    function pick(arr) {
      if (!arr || arr.length === 0) return null;
      return arr[Math.floor(next() * arr.length)];
    }

    function getState() {
      return state >>> 0;
    }

    function setState(val) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        state = (val >>> 0) || 0x9e3779b9;
      }
    }

    return {
      next,
      int,
      shuffle,
      pick,
      getState,
      setState
    };
  }

  PJ.RNG = {
    SEED_CHARS,
    normalizeSeed,
    formatSeed,
    randomSeedCode,
    hashSeed,
    createRng
  };
})();
