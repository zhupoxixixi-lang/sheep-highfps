(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  let ctx = null;
  let muted = false;
  let lastPlayMs = 0;
  let lastCoinMs = 0;

  try {
    muted = localStorage.getItem('pj_mute') === '1';
  } catch (e) {
    muted = false;
  }

  function ensureCtx() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          ctx = new AC();
        } catch (e) {
          ctx = null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, vol, type, delay, force) {
    const c = ensureCtx();
    if (!c) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!delay && !force && now - lastPlayMs < 24) return;
    if (!delay) lastPlayMs = now;

    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(vol || 0.06, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  PJ.AUDIO = {
    unlock() {
      ensureCtx();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      try {
        localStorage.setItem('pj_mute', muted ? '1' : '0');
      } catch (e) {}
      return muted;
    },
    select(on) {
      tone(on ? 540 : 390, 0.045, 0.038, 'square');
    },
    deal() {
      tone(310, 0.035, 0.03, 'triangle');
    },
    coin() {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastCoinMs < 48) return;
      lastCoinMs = now;
      tone(988, 0.045, 0.035, 'square', 0, true);
      tone(1319, 0.065, 0.03, 'square', 0.035, true);
    },
    chip(step) {
      const freq = Math.min(1260, 340 + (step || 0) * 50);
      tone(freq, 0.055, 0.048, 'square');
    },
    mult(step) {
      const freq = Math.min(1480, 460 + (step || 0) * 65);
      tone(freq, 0.075, 0.055, 'square', 0, true);
    },
    xmult() {
      tone(587, 0.07, 0.065, 'sawtooth', 0, true);
      tone(880, 0.11, 0.065, 'square', 0.055, true);
      tone(1175, 0.13, 0.055, 'square', 0.11, true);
    },
    buy() {
      tone(523, 0.06, 0.05, 'square', 0, true);
      tone(784, 0.09, 0.05, 'square', 0.06, true);
    },
    win() {
      tone(523, 0.08, 0.05, 'square', 0, true);
      tone(659, 0.08, 0.05, 'square', 0.09, true);
      tone(784, 0.08, 0.05, 'square', 0.18, true);
      tone(1046, 0.16, 0.06, 'square', 0.27, true);
    },
    lose() {
      tone(330, 0.12, 0.05, 'square', 0, true);
      tone(262, 0.14, 0.05, 'square', 0.13, true);
      tone(196, 0.22, 0.06, 'square', 0.27, true);
    },
    discard() {
      tone(240, 0.07, 0.04, 'triangle', 0, true);
    }
  };
})();
