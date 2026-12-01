(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const CFG_KEY = 'pj_audio_cfg';
  const LEVEL_LABELS = ['关闭', '轻', '中', '高'];
  const SFX_GAINS = [0, 0.55, 1.0, 1.45];
  const BGM_GAINS = [0, 0.16, 0.28, 0.42];

  let ctx = null;
  let bgmMaster = null;
  let bgmFilter = null;
  let noiseBuf = null;
  let bgmTimer = null;
  let nextStepTime = 0;
  let bgmStep = 0;
  let pageHidden = false;
  let currentScene = 'title';
  let lastPlayMs = 0;
  let lastCoinMs = 0;
  let lastDragMs = 0;

  function defaultStorage() {
    try {
      if (typeof localStorage !== 'undefined') return localStorage;
    } catch (e) {}
    return null;
  }

  function loadAudioConfig(storage) {
    const store = storage || defaultStorage();
    const cfg = {
      muted: false,
      bgmLevel: 1,
      sfxLevel: 2
    };
    if (!store) return cfg;
    try {
      const legacyMute = store.getItem('pj_mute');
      if (legacyMute === '1') cfg.muted = true;
      const raw = store.getItem(CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.muted === 'boolean') cfg.muted = parsed.muted;
        if (typeof parsed.bgmLevel === 'number' && parsed.bgmLevel >= 0 && parsed.bgmLevel <= 3) {
          cfg.bgmLevel = Math.round(parsed.bgmLevel);
        }
        if (typeof parsed.sfxLevel === 'number' && parsed.sfxLevel >= 0 && parsed.sfxLevel <= 3) {
          cfg.sfxLevel = Math.round(parsed.sfxLevel);
        }
      }
    } catch (e) {}
    return cfg;
  }

  let config = loadAudioConfig();

  function saveAudioConfig(storage) {
    const store = storage || defaultStorage();
    if (!store) return;
    try {
      store.setItem(CFG_KEY, JSON.stringify(config));
      store.setItem('pj_mute', config.muted ? '1' : '0');
    } catch (e) {}
  }

  function sfxScale() {
    if (config.muted || config.sfxLevel <= 0) return 0;
    return SFX_GAINS[config.sfxLevel] || 1;
  }

  function bgmScale() {
    if (config.muted || config.bgmLevel <= 0 || pageHidden) return 0;
    return BGM_GAINS[config.bgmLevel] || 0;
  }

  function sceneCutoff(scene) {
    if (scene === 'boss') return 1080;
    if (scene === 'shop' || scene === 'pack') return 1780;
    if (scene === 'cashout' || scene === 'victory') return 1950;
    return 1420;
  }

  function ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (e) {
        ctx = null;
        return null;
      }
      bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = 'lowpass';
      bgmFilter.frequency.setValueAtTime(sceneCutoff(currentScene), ctx.currentTime);
      bgmFilter.Q.setValueAtTime(0.8, ctx.currentTime);

      bgmMaster = ctx.createGain();
      bgmMaster.gain.setValueAtTime(bgmScale(), ctx.currentTime);

      bgmFilter.connect(bgmMaster);
      bgmMaster.connect(ctx.destination);
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function ensureNoiseBuffer(c) {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
    const len = Math.floor(c.sampleRate * 0.25);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuf = buf;
    return buf;
  }

  function syncBgmGain() {
    if (!ctx || !bgmMaster) return;
    const target = bgmScale();
    const now = ctx.currentTime;
    try {
      bgmMaster.gain.cancelScheduledValues(now);
      bgmMaster.gain.setValueAtTime(bgmMaster.gain.value, now);
      bgmMaster.gain.linearRampToValueAtTime(target, now + 0.08);
    } catch (e) {}

    if (target > 0) {
      startBgmScheduler();
    } else {
      stopBgmScheduler();
    }
  }

  // Chill 4-chord jazz/lounge progression (Dm9 -> G13 -> Cmaj9 -> A7sus4)
  const CHORDS = [
    { bass: 146.83, notes: [261.63, 329.63, 349.23, 440.0], lead: [523.25, 587.33, 659.25] },
    { bass: 196.00, notes: [246.94, 329.63, 349.23, 440.0], lead: [493.88, 587.33, 659.25] },
    { bass: 130.81, notes: [246.94, 293.66, 329.63, 392.0], lead: [523.25, 659.25, 783.99] },
    { bass: 110.00, notes: [220.00, 293.66, 329.63, 392.0], lead: [440.00, 523.25, 587.33] }
  ];
  const BOSS_CHORDS = [
    { bass: 110.00, notes: [220.00, 261.63, 329.63, 392.0], lead: [440.00, 523.25, 659.25] },
    { bass: 116.54, notes: [233.08, 293.66, 349.23, 440.0], lead: [466.16, 587.33, 698.46] },
    { bass: 123.47, notes: [220.00, 293.66, 349.23, 415.3], lead: [493.88, 587.33, 659.25] },
    { bass: 110.00, notes: [207.65, 261.63, 329.63, 415.3], lead: [415.30, 493.88, 659.25] }
  ];
  const STEP_DUR = 0.36; // ~83 BPM eighth-note swing pulse

  function scheduleBgmVoice(freq, t0, dur, vol, type, detune) {
    if (!ctx || !bgmFilter) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    if (detune) osc.detune.setValueAtTime(detune, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g);
    g.connect(bgmFilter);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function scheduleBgmStep(stepIdx, t0) {
    const chords = currentScene === 'boss' ? BOSS_CHORDS : CHORDS;
    const bar = Math.floor(stepIdx / 8) % chords.length;
    const beat = stepIdx % 8;
    const ch = chords[bar];

    // Warm bass pulse on beat 0 and syncopated beat 5
    if (beat === 0 || beat === 5) {
      const bassFreq = beat === 5 ? ch.bass * 1.5 : ch.bass;
      scheduleBgmVoice(bassFreq, t0, STEP_DUR * (beat === 0 ? 3.8 : 2.1), 0.16, 'triangle', 0);
    }

    // Rhodes-style electric piano pad on downbeat (beat 0) and gentle comp on beat 4
    if (beat === 0 || beat === 4) {
      const dur = beat === 0 ? STEP_DUR * 4.2 : STEP_DUR * 2.8;
      const vol = beat === 0 ? 0.042 : 0.026;
      for (let i = 0; i < ch.notes.length; i++) {
        scheduleBgmVoice(ch.notes[i], t0 + i * 0.014, dur, vol, 'sine', i % 2 === 0 ? -4 : 4);
      }
    }

    // Delicate offbeat melody sparkle (slightly brighter in shop/pack)
    const sparkleBeat = currentScene === 'shop' || currentScene === 'pack' ? beat === 2 || beat === 6 : beat === 3 || beat === 6;
    if (sparkleBeat) {
      const idx = (stepIdx + bar) % ch.lead.length;
      const freq = ch.lead[idx];
      scheduleBgmVoice(freq, t0, STEP_DUR * 1.6, 0.024, 'triangle', 2);
    }
  }

  function pumpBgm() {
    if (!ctx || bgmScale() <= 0) {
      stopBgmScheduler();
      return;
    }
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (nextStepTime < now - 0.1) {
      nextStepTime = now + 0.04;
    }
    const horizon = now + 0.28;
    let guard = 0;
    while (nextStepTime < horizon && guard < 8) {
      scheduleBgmStep(bgmStep++, nextStepTime);
      nextStepTime += STEP_DUR;
      guard++;
    }
  }

  function startBgmScheduler() {
    if (bgmTimer || typeof setInterval !== 'function' || typeof window === 'undefined') return;
    if (!ctx || bgmScale() <= 0) return;
    nextStepTime = ctx.currentTime + 0.05;
    bgmTimer = setInterval(pumpBgm, 120);
  }

  function stopBgmScheduler() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function tone(freq, dur, vol, type, delay, force) {
    const scale = sfxScale();
    if (scale <= 0) return;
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
    const v = Math.min(0.25, (vol || 0.06) * scale);
    gain.gain.setValueAtTime(Math.max(0.001, v), t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  function noiseBurst(dur, vol, filterFreq, q, delay) {
    const scale = sfxScale();
    if (scale <= 0) return;
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const src = c.createBufferSource();
    src.buffer = ensureNoiseBuffer(c);
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(filterFreq || 2400, t0);
    filt.Q.setValueAtTime(q || 1.2, t0);
    const gain = c.createGain();
    const v = Math.min(0.22, (vol || 0.05) * scale);
    gain.gain.setValueAtTime(Math.max(0.001, v), t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  PJ.AUDIO = {
    LEVEL_LABELS,
    unlock() {
      const c = ensureCtx();
      if (c && bgmScale() > 0) {
        syncBgmGain();
      }
    },
    getConfig() {
      return {
        muted: config.muted,
        bgmLevel: config.bgmLevel,
        sfxLevel: config.sfxLevel,
        bgmOn: !config.muted && config.bgmLevel > 0,
        sfxOn: !config.muted && config.sfxLevel > 0,
        bgmLabel: LEVEL_LABELS[config.bgmLevel],
        sfxLabel: LEVEL_LABELS[config.sfxLevel],
        scene: currentScene
      };
    },
    setConfig(partial, storage) {
      if (!partial || typeof partial !== 'object') return this.getConfig();
      if (typeof partial.muted === 'boolean') config.muted = partial.muted;
      if (typeof partial.bgmLevel === 'number') {
        config.bgmLevel = Math.max(0, Math.min(3, Math.round(partial.bgmLevel)));
      }
      if (typeof partial.sfxLevel === 'number') {
        config.sfxLevel = Math.max(0, Math.min(3, Math.round(partial.sfxLevel)));
      }
      saveAudioConfig(storage);
      syncBgmGain();
      return this.getConfig();
    },
    reloadConfig(storage) {
      config = loadAudioConfig(storage);
      syncBgmGain();
      return this.getConfig();
    },
    isMuted() {
      return config.muted || (config.bgmLevel === 0 && config.sfxLevel === 0);
    },
    toggleMute(storage) {
      if (config.muted) {
        config.muted = false;
        if (config.bgmLevel === 0 && config.sfxLevel === 0) {
          config.bgmLevel = 1;
          config.sfxLevel = 2;
        }
      } else {
        config.muted = true;
      }
      saveAudioConfig(storage);
      if (!config.muted) ensureCtx();
      syncBgmGain();
      return this.isMuted();
    },
    cycleBgmLevel(storage) {
      config.bgmLevel = (config.bgmLevel + 1) % 4;
      if (config.bgmLevel > 0) config.muted = false;
      saveAudioConfig(storage);
      if (config.bgmLevel > 0) ensureCtx();
      syncBgmGain();
      return config.bgmLevel;
    },
    cycleSfxLevel(storage) {
      config.sfxLevel = (config.sfxLevel + 1) % 4;
      if (config.sfxLevel > 0) config.muted = false;
      saveAudioConfig(storage);
      syncBgmGain();
      if (config.sfxLevel > 0) this.select(true);
      return config.sfxLevel;
    },
    setScene(sceneKey) {
      if (!sceneKey || sceneKey === currentScene) return;
      currentScene = sceneKey;
      if (ctx && bgmFilter) {
        try {
          bgmFilter.frequency.setTargetAtTime(sceneCutoff(sceneKey), ctx.currentTime, 0.25);
        } catch (e) {}
      }
    },
    setPageHidden(hidden) {
      pageHidden = !!hidden;
      syncBgmGain();
    },
    select(on) {
      tone(on ? 540 : 390, 0.045, 0.038, 'square');
    },
    deal() {
      tone(310, 0.035, 0.03, 'triangle');
    },
    dragTick() {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastDragMs < 40) return;
      lastDragMs = now;
      tone(680, 0.022, 0.025, 'triangle', 0, true);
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
    xmult(step) {
      const semi = Math.min(12, Math.max(0, step || 0));
      const mult = Math.pow(2, semi / 12);
      tone(Math.round(587 * mult), 0.07, 0.062, 'sawtooth', 0, true);
      tone(Math.round(880 * mult), 0.10, 0.062, 'square', 0.052, true);
      tone(Math.round(1175 * mult), 0.12, 0.052, 'square', 0.104, true);
    },
    nope() {
      tone(340, 0.075, 0.055, 'sawtooth', 0, true);
      tone(220, 0.14, 0.055, 'triangle', 0.07, true);
    },
    bossIntro() {
      tone(146.8, 0.18, 0.065, 'sawtooth', 0, true);
      tone(138.6, 0.24, 0.07, 'sawtooth', 0.14, true);
      tone(220.0, 0.22, 0.045, 'triangle', 0.14, true);
    },
    cashRow(idx) {
      const f = Math.min(1560, 660 + (idx || 0) * 110);
      tone(f, 0.05, 0.042, 'square', 0, true);
      tone(Math.round(f * 1.25), 0.07, 0.036, 'triangle', 0.035, true);
    },
    plasma() {
      tone(440, 0.09, 0.05, 'sine', 0, true);
      tone(659, 0.11, 0.05, 'triangle', 0.04, true);
      tone(988, 0.15, 0.052, 'sine', 0.09, true);
    },
    buy() {
      tone(523, 0.06, 0.05, 'square', 0, true);
      tone(784, 0.09, 0.05, 'square', 0.06, true);
    },
    packOpen() {
      noiseBurst(0.11, 0.065, 2900, 1.4, 0);
      tone(523, 0.07, 0.04, 'triangle', 0.04, true);
      tone(659, 0.08, 0.042, 'triangle', 0.09, true);
      tone(784, 0.11, 0.045, 'triangle', 0.14, true);
      tone(1046, 0.15, 0.042, 'sine', 0.2, true);
    },
    shatter() {
      noiseBurst(0.14, 0.075, 4200, 2.0, 0);
      tone(1980, 0.045, 0.04, 'triangle', 0, true);
      tone(1520, 0.055, 0.035, 'square', 0.03, true);
      tone(1140, 0.065, 0.03, 'triangle', 0.065, true);
      tone(860, 0.08, 0.028, 'sine', 0.1, true);
    },
    foil() {
      tone(880, 0.065, 0.042, 'sine', 0, true);
      tone(1109, 0.08, 0.044, 'triangle', 0.05, true);
      tone(1319, 0.13, 0.045, 'sine', 0.1, true);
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
