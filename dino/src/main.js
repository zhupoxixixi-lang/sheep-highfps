(function () {
  'use strict';

  const { CONFIG, HighFpsDinoRunner } = window.DinoHighFPS;
  // Shared UI helpers (ES module loaded before this defer script). Falls back to
  // minimal local behaviour if the module could not load (e.g. opened via file://).
  const UI = globalThis.ArcadeUI || null;

  const $ = (id) => document.getElementById(id);
  const canvas = $('game-canvas');
  const gameContainer = $('game-container');
  const sparkCanvas = $('sparkline');
  const sparkCtx = sparkCanvas.getContext('2d');

  const hudFps = $('hud-fps');
  const hudFt = $('hud-ft');
  const hudSpeed = $('hud-speed');
  const hudMode = $('hud-mode');
  const a11yLive = $('a11y-live');
  const gamepadStatus = $('gamepad-status');

  const btnSound = $('btn-sound');
  const btnPause = $('btn-pause');
  const btnSettings = $('btn-settings');
  const touchJump = $('touch-jump');
  const touchDuck = $('touch-duck');

  const optSfx = $('opt-sfx');
  const optAppearance = $('opt-appearance');
  const optTheme = $('opt-theme');
  const optAudioCues = $('opt-audio-cues');
  const optGod = $('opt-god');
  const optSlowMode = $('opt-slow-mode');
  const optBaseSpeed = $('opt-base-speed');
  const optMaxSpeed = $('opt-max-speed');
  const optGravity = $('opt-gravity');
  const valBaseSpeed = $('val-base-speed');
  const valMaxSpeed = $('val-max-speed');
  const valGravity = $('val-gravity');
  const optFpsCap = $('opt-fps-cap');
  const optPhysicsMode = $('opt-physics-mode');
  const legacyCompare = $('legacy-compare');
  const btnCompare = $('btn-compare');
  const optHitboxes = $('opt-hitboxes');
  const optSubpixel = $('opt-subpixel');
  const optParticles = $('opt-particles');
  const btnPresetNormal = $('btn-preset-normal');
  const btnPresetTurbo = $('btn-preset-turbo');
  const btnResetHi = $('btn-reset-hi');
  const hiscoreLabel = $('hiscore-label');

  const mq = (q) => typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
  const isDark = () => (UI ? UI.isDarkTheme() : mq('(prefers-color-scheme: dark)'));
  const touchFirst = mq('(pointer: coarse)');

  const SFX_KEY = 'dino.sfx';
  function storageGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch { /* private mode */ }
  }
  // Sound on/off is remembered per game (S9)
  optSfx.checked = storageGet(SFX_KEY) !== '0';

  let devMode = false;
  let pausedByDrawer = false;
  let lastHudUpdate = 0;
  let sparkAccent = '#a85a22';
  let sparkGrid = 'rgba(128, 128, 128, 0.4)';

  function readSparkColors() {
    if (!UI) return;
    const t = UI.readTokens(['--c-accent', '--c-text-3']);
    sparkAccent = t['--c-accent'] || sparkAccent;
    sparkGrid = t['--c-text-3'] || sparkGrid;
  }

  function drawSparkline(frameTimes) {
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    sparkCtx.clearRect(0, 0, w, h);
    if (!frameTimes.length) return;

    const maxMs = 24;
    const y60 = h - (16.67 / maxMs) * (h - 4) - 2;
    sparkCtx.globalAlpha = 0.5;
    sparkCtx.strokeStyle = sparkGrid;
    sparkCtx.lineWidth = 1;
    sparkCtx.setLineDash([2, 2]);
    sparkCtx.beginPath();
    sparkCtx.moveTo(0, y60);
    sparkCtx.lineTo(w, y60);
    sparkCtx.stroke();
    sparkCtx.setLineDash([]);
    sparkCtx.globalAlpha = 1;

    sparkCtx.strokeStyle = sparkAccent;
    sparkCtx.lineWidth = 2;
    sparkCtx.beginPath();
    const step = w / Math.max(1, frameTimes.length - 1);
    for (let i = 0; i < frameTimes.length; i++) {
      const clamped = Math.min(maxMs, frameTimes[i]);
      const x = i * step;
      const y = h - (clamped / maxMs) * (h - 4) - 2;
      if (i === 0) sparkCtx.moveTo(x, y);
      else sparkCtx.lineTo(x, y);
    }
    sparkCtx.stroke();
  }

  function updateStatus(status) {
    const paused = status === 'PAUSED';
    btnPause.setAttribute('aria-pressed', String(paused));
    btnPause.setAttribute('aria-label', paused ? '继续' : '暂停');
    if (status === 'CRASHED' || status === 'WAITING') refreshHiLabel();
  }

  function refreshHiLabel() {
    hiscoreLabel.textContent = String(runner.highestScore);
    btnResetHi.disabled = runner.highestScore <= 0;
  }

  // Phones start with the narrower 600-wide world so the runner is ~1.5x larger (V18).
  // Decided once here; no hot switching on resize.
  const worldWidth = mq('(max-width: 640px)') ? CONFIG.WORLD.mobileWidth : CONFIG.WORLD.width;
  canvas.style.aspectRatio = `${worldWidth} / ${CONFIG.WORLD.height}`;

  const runner = new HighFpsDinoRunner(
    canvas,
    {
      onStatusChange: updateStatus,
      onAnnounce: (msg) => {
        a11yLive.textContent = '';
        a11yLive.textContent = msg;
      },
      onGamepadChange: (connected) => {
        gamepadStatus.hidden = !connected;
      },
      onFrame: (info) => {
        if (!devMode) return; // telemetry hidden → no DOM writes, no sparkline (V6)
        const now = performance.now();
        if (now - lastHudUpdate < 120) return;
        lastHudUpdate = now;
        hudFps.textContent = `${Math.round(info.fps)} FPS`;
        hudFt.textContent = `${info.frameTimeMs.toFixed(1)} ms`;
        hudSpeed.textContent = info.speed.toFixed(2);
        hudMode.textContent = info.legacyBugMode ? '旧版' : '修复版';
        drawSparkline(info.frameTimes);
      },
    },
    {
      worldWidth,
      darkMode: isDark(),
      inputHint: touchFirst ? 'touch' : 'keyboard',
    }
  );

  // Console access for tinkering
  window.DinoRunner = runner;

  /* ---------------- Settings ---------------- */

  function syncSettingsFromUI() {
    // Top speed can never be set below the starting speed (L17)
    optMaxSpeed.min = String(Math.max(6, Number(optBaseSpeed.value)));
    if (Number(optMaxSpeed.value) < Number(optBaseSpeed.value)) {
      optMaxSpeed.value = optBaseSpeed.value;
    }
    valBaseSpeed.textContent = Number(optBaseSpeed.value).toFixed(1);
    valMaxSpeed.textContent = Number(optMaxSpeed.value).toFixed(1);
    valGravity.textContent = Number(optGravity.value).toFixed(2);

    const legacy = optPhysicsMode.value === 'chrome-legacy';
    const fpsCap = Number(optFpsCap.value);
    // Legacy acceleration coupling is only visible above 60 FPS (L15)
    legacyCompare.hidden = !(legacy && fpsCap > 0 && fpsCap <= 60);

    runner.updateSettings({
      legacyBugMode: legacy,
      fpsCap,
      subpixelSmooth: optSubpixel.checked,
      particlesEnabled: optParticles.checked,
      showHitboxes: optHitboxes.checked,
      slowMode: optSlowMode.checked,
      godMode: optGod.checked,
      audioCues: optAudioCues.checked,
      sfxEnabled: optSfx.checked,
      themeMode: optTheme.value,
      baseSpeed: Number(optBaseSpeed.value),
      maxSpeed: Number(optMaxSpeed.value),
      gravity: Number(optGravity.value),
    });
    storageSet(SFX_KEY, optSfx.checked ? '1' : '0');
    btnSound.setAttribute('aria-pressed', String(optSfx.checked));
    btnSound.setAttribute('aria-label', optSfx.checked ? '音效：开' : '音效：关');
  }

  for (const el of [
    optSfx, optTheme, optAudioCues, optGod, optSlowMode, optFpsCap,
    optPhysicsMode, optHitboxes, optSubpixel, optParticles,
  ]) {
    el.addEventListener('change', syncSettingsFromUI);
  }
  for (const slider of [optBaseSpeed, optMaxSpeed, optGravity]) {
    slider.addEventListener('input', syncSettingsFromUI);
  }

  function toggleCheckbox(el) {
    el.checked = !el.checked;
    syncSettingsFromUI();
  }

  btnSound.addEventListener('click', () => toggleCheckbox(optSfx));

  btnPause.addEventListener('click', () => {
    runner.togglePause();
  });

  btnCompare.addEventListener('click', () => {
    // The fps select right above updates in place (a toast would sit under the modal drawer)
    optFpsCap.value = '0';
    syncSettingsFromUI();
  });

  btnPresetNormal.addEventListener('click', () => {
    optSlowMode.checked = false;
    optBaseSpeed.value = String(CONFIG.NORMAL_MODE.speed);
    optMaxSpeed.value = String(CONFIG.NORMAL_MODE.maxSpeed);
    optGravity.value = String(CONFIG.TREX_CONFIG.gravity);
    syncSettingsFromUI();
  });

  btnPresetTurbo.addEventListener('click', () => {
    optSlowMode.checked = false;
    optBaseSpeed.value = '10';
    optMaxSpeed.value = '22';
    optGravity.value = '0.85';
    syncSettingsFromUI();
  });

  let resetArmed = false;
  btnResetHi.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      btnResetHi.textContent = '确认清除';
      setTimeout(() => {
        resetArmed = false;
        btnResetHi.textContent = '清除';
      }, 3000);
      return;
    }
    resetArmed = false;
    btnResetHi.textContent = '清除';
    runner.resetHighScore();
    refreshHiLabel(); // label shows 0 in place; no toast (it would sit under the modal drawer)
  });

  /* ---------------- Shared UI wiring ---------------- */

  if (UI) {
    UI.initDrawer({
      dialog: '#settings',
      trigger: btnSettings,
      onOpen: () => {
        refreshHiLabel();
        pausedByDrawer = runner.status === 'PLAYING';
        runner.setPaused(true);
      },
      onClose: () => {
        // Resume only a run the drawer itself paused, after a short 3-2-1 (S3)
        if (pausedByDrawer && runner.status === 'PAUSED') runner.resumeWithCountdown();
        pausedByDrawer = false;
      },
    });
    UI.initDevMode({
      toggle: '#opt-devmode',
      onChange: (on) => {
        devMode = on;
        if (on) {
          readSparkColors();
        } else if (optHitboxes.checked || optFpsCap.value !== '60' || optPhysicsMode.value !== 'true-dt') {
          // Leaving developer mode restores its hidden options so normal runs count again (S2)
          optHitboxes.checked = false;
          optFpsCap.value = '60';
          optPhysicsMode.value = 'true-dt';
          syncSettingsFromUI();
        }
      },
    });
    optAppearance.value = UI.getThemePreference();
    optAppearance.addEventListener('change', () => UI.setThemePreference(optAppearance.value));
    UI.blurOnChange(document); // L9: settings controls hand focus back after change
    readSparkColors();
    UI.onThemeChange((dark) => {
      runner.setDarkMode(dark);
      readSparkColors();
    });
  } else {
    optAppearance.closest('.ui-field').hidden = true;
    const dialog = $('settings');
    btnSettings.addEventListener('click', () => {
      runner.setPaused(true);
      dialog.showModal?.();
    });
    dialog.querySelector('[data-ui-close]').addEventListener('click', () => dialog.close());
    if (typeof window.matchMedia === 'function') {
      window.matchMedia('(prefers-color-scheme: dark)')
        .addEventListener?.('change', (e) => runner.setDarkMode(e.matches));
    }
  }

  // iOS: unlock Web Audio on a real gesture (touchend / click / keydown)
  runner.sound.installUnlock(window);

  /* ---------------- Canvas & touch controls ---------------- */

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    gameContainer.focus({ preventScroll: true });
    runner.handleCanvasClick(e.offsetX, e.offsetY);
  });
  canvas.addEventListener('pointerup', () => runner.triggerJumpRelease());
  canvas.addEventListener('pointercancel', () => runner.triggerJumpRelease());

  /**
   * Touch buttons capture the pointer so dragging off the button still releases it,
   * and pointerup / pointercancel / lostpointercapture all go through release (L16).
   */
  function bindHoldButton(btn, press, release) {
    let held = false;
    const end = () => {
      if (!held) return;
      held = false;
      btn.classList.remove('is-held');
      release();
    };
    btn.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
      held = true;
      btn.classList.add('is-held');
      press();
    });
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    // Keyboard activation of the focused button is handled by the global hotkeys
    btn.addEventListener('click', (e) => e.preventDefault());
  }

  bindHoldButton(touchJump, () => runner.triggerJumpPress(), () => runner.triggerJumpRelease());
  bindHoldButton(touchDuck, () => runner.triggerDuckPress(), () => runner.triggerDuckRelease());

  /* ---------------- Keyboard ---------------- */

  const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
  const DUCK_KEYS = new Set(['ArrowDown', 'KeyS']);

  window.addEventListener('keydown', (e) => {
    if (UI ? UI.shouldIgnoreHotkey(e) : document.querySelector('dialog[open]')) return;

    if (JUMP_KEYS.has(e.code)) {
      e.preventDefault();
      if (!e.repeat) runner.triggerJumpPress();
    } else if (DUCK_KEYS.has(e.code)) {
      e.preventDefault();
      runner.triggerDuckPress();
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyR') {
      // Explicit restart: not subject to the post-crash cooldown
      if (runner.status === 'CRASHED' || e.code === 'KeyR') {
        e.preventDefault();
        if (!e.repeat) runner.restart();
      }
    } else if (e.code === 'KeyB') {
      if (!devMode) return; // collision boxes are a developer option (S2)
      toggleCheckbox(optHitboxes);
    } else if (e.code === 'KeyG') {
      toggleCheckbox(optGod);
      UI?.showToast(optGod.checked ? '无敌已开启 · 本局不计最高分' : '无敌已关闭');
    } else if (e.code === 'KeyP') {
      e.preventDefault();
      runner.togglePause();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (JUMP_KEYS.has(e.code)) runner.triggerJumpRelease();
    else if (DUCK_KEYS.has(e.code)) runner.triggerDuckRelease();
  });

  syncSettingsFromUI();
  refreshHiLabel();
})();
