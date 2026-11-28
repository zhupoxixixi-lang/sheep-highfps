(function () {
  'use strict';

  const { CONFIG, HighFpsDinoRunner } = window.DinoHighFPS;

  const canvas = document.getElementById('game-canvas');
  const gameContainer = document.getElementById('game-container');
  const sparkCanvas = document.getElementById('sparkline');
  const sparkCtx = sparkCanvas.getContext('2d');

  const hudFps = document.getElementById('hud-fps');
  const hudFt = document.getElementById('hud-ft');
  const hudSpeed = document.getElementById('hud-speed');
  const hudMode = document.getElementById('hud-mode');
  const statusPill = document.getElementById('status-pill');
  const a11yLive = document.getElementById('a11y-live');
  const gamepadStatus = document.getElementById('gamepad-status');

  const btnHitbox = document.getElementById('btn-hitbox');
  const btnGod = document.getElementById('btn-god');
  const btnPause = document.getElementById('btn-pause');
  const touchJump = document.getElementById('touch-jump');
  const touchDuck = document.getElementById('touch-duck');

  const optPhysicsMode = document.getElementById('opt-physics-mode');
  const optFpsCap = document.getElementById('opt-fps-cap');
  const optSubpixel = document.getElementById('opt-subpixel');
  const optParticles = document.getElementById('opt-particles');
  const optBaseSpeed = document.getElementById('opt-base-speed');
  const optMaxSpeed = document.getElementById('opt-max-speed');
  const optGravity = document.getElementById('opt-gravity');
  const valBaseSpeed = document.getElementById('val-base-speed');
  const valMaxSpeed = document.getElementById('val-max-speed');
  const valGravity = document.getElementById('val-gravity');
  const optHitboxes = document.getElementById('opt-hitboxes');
  const optSlowMode = document.getElementById('opt-slow-mode');
  const optAudioCues = document.getElementById('opt-audio-cues');
  const optSfx = document.getElementById('opt-sfx');
  const optTheme = document.getElementById('opt-theme');
  const btnPresetNormal = document.getElementById('btn-preset-normal');
  const btnPresetTurbo = document.getElementById('btn-preset-turbo');

  let lastHudUpdate = 0;

  function drawSparkline(frameTimes) {
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    sparkCtx.clearRect(0, 0, w, h);
    if (!frameTimes.length) return;

    // Auto-scale around 60Hz (16.67ms) so 144Hz/240Hz (~4-7ms) traces remain vivid
    const maxMs = 24;
    const y60 = h - (16.67 / maxMs) * (h - 4) - 2;
    sparkCtx.strokeStyle = 'rgba(128, 128, 128, 0.4)';
    sparkCtx.lineWidth = 1;
    sparkCtx.setLineDash([2, 2]);
    sparkCtx.beginPath();
    sparkCtx.moveTo(0, y60);
    sparkCtx.lineTo(w, y60);
    sparkCtx.stroke();
    sparkCtx.setLineDash([]);

    // Resolve computed rgb(...) from hudMode instead of raw light-dark() token string
    const accent = getComputedStyle(hudMode).color || '#0f6b5e';
    sparkCtx.strokeStyle = accent;
    sparkCtx.lineWidth = 1.75;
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

    // Soft area fill under the frame-time curve
    sparkCtx.lineTo(w, h);
    sparkCtx.lineTo(0, h);
    sparkCtx.closePath();
    sparkCtx.save();
    sparkCtx.globalAlpha = 0.16;
    sparkCtx.fillStyle = accent;
    sparkCtx.fill();
    sparkCtx.restore();
  }

  function updateStatusText(status) {
    if (status === 'PLAYING') {
      statusPill.textContent = '奔跑中 · Space/↑ 跳跃 · ↓ 急坠/下蹲 · B 查看双阶段碰撞盒';
    } else if (status === 'PAUSED') {
      statusPill.textContent = '已暂停 · 按 P 或 Space 继续';
    } else if (status === 'CRASHED') {
      statusPill.textContent = '游戏结束 · 按 Space / Enter 或点击画布立即重开';
    } else {
      statusPill.textContent = '按 空格 / ↑ 开始跳跃 · ↓ 空中急坠或低头跑';
    }
    btnPause.setAttribute('aria-pressed', String(status === 'PAUSED'));
  }

  const runner = new HighFpsDinoRunner(canvas, {
    onStatusChange: updateStatusText,
    onAnnounce: (msg) => {
      a11yLive.textContent = '';
      a11yLive.textContent = msg;
    },
    onGamepadChange: (connected) => {
      gamepadStatus.hidden = !connected;
    },
    onFrame: (info) => {
      const now = performance.now();
      if (now - lastHudUpdate < 120) return;
      lastHudUpdate = now;

      hudFps.textContent = `${Math.round(info.fps)} FPS`;
      hudFt.textContent = `${info.frameTimeMs.toFixed(1)} ms`;
      hudSpeed.textContent = info.speed.toFixed(2);
      hudMode.textContent = info.legacyBugMode ? '原版 Bug 模拟' : '真高刷';
      drawSparkline(info.frameTimes);
    },
  });

  // Expose instance on window just like Chrome's Runner.instance_ for console tinkering!
  window.DinoRunner = runner;

  function syncSettingsFromUI() {
    valBaseSpeed.textContent = Number(optBaseSpeed.value).toFixed(1);
    valMaxSpeed.textContent = Number(optMaxSpeed.value).toFixed(1);
    valGravity.textContent = Number(optGravity.value).toFixed(2);

    btnHitbox.setAttribute('aria-pressed', String(optHitboxes.checked));
    btnGod.setAttribute('aria-pressed', String(runner.settings.godMode));

    runner.updateSettings({
      legacyBugMode: optPhysicsMode.value === 'chrome-legacy',
      fpsCap: Number(optFpsCap.value),
      subpixelSmooth: optSubpixel.checked,
      particlesEnabled: optParticles.checked,
      showHitboxes: optHitboxes.checked,
      slowMode: optSlowMode.checked,
      audioCues: optAudioCues.checked,
      sfxEnabled: optSfx.checked,
      themeMode: optTheme.value,
      baseSpeed: Number(optBaseSpeed.value),
      maxSpeed: Number(optMaxSpeed.value),
      gravity: Number(optGravity.value),
    });
  }

  function updateRangeProgressFallback(slider) {
    if (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('accent-color', 'auto')) return;
    const min = Number(slider.min);
    const max = Number(slider.max);
    const val = Number(slider.value);
    const pct = ((val - min) / (max - min)) * 100;
    slider.style.setProperty('--progress', `${pct}%`);
  }

  for (const el of [
    optPhysicsMode,
    optFpsCap,
    optSubpixel,
    optParticles,
    optHitboxes,
    optSlowMode,
    optAudioCues,
    optSfx,
    optTheme,
  ]) {
    el.addEventListener('change', syncSettingsFromUI);
  }

  for (const slider of [optBaseSpeed, optMaxSpeed, optGravity]) {
    updateRangeProgressFallback(slider);
    slider.addEventListener('input', () => {
      updateRangeProgressFallback(slider);
      syncSettingsFromUI();
    });
  }

  btnHitbox.addEventListener('click', () => {
    optHitboxes.checked = !optHitboxes.checked;
    syncSettingsFromUI();
    btnHitbox.blur();
  });

  btnGod.addEventListener('click', () => {
    runner.updateSettings({ godMode: !runner.settings.godMode });
    btnGod.setAttribute('aria-pressed', String(runner.settings.godMode));
    btnGod.blur();
  });

  btnPause.addEventListener('click', () => {
    runner.togglePause();
    btnPause.blur();
  });

  btnPresetNormal.addEventListener('click', () => {
    optSlowMode.checked = false;
    optBaseSpeed.value = String(CONFIG.NORMAL_MODE.speed);
    optMaxSpeed.value = String(CONFIG.NORMAL_MODE.maxSpeed);
    optGravity.value = String(CONFIG.TREX_CONFIG.gravity);
    for (const s of [optBaseSpeed, optMaxSpeed, optGravity]) updateRangeProgressFallback(s);
    syncSettingsFromUI();
    btnPresetNormal.blur();
  });

  btnPresetTurbo.addEventListener('click', () => {
    optSlowMode.checked = false;
    optBaseSpeed.value = '10';
    optMaxSpeed.value = '22';
    optGravity.value = '0.85';
    for (const s of [optBaseSpeed, optMaxSpeed, optGravity]) updateRangeProgressFallback(s);
    syncSettingsFromUI();
    btnPresetTurbo.blur();
  });

  // Canvas & touch controls
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 1) return;
    gameContainer.focus({ preventScroll: true });
    runner.handleCanvasClick(e.offsetX, e.offsetY);
  });

  canvas.addEventListener('pointerup', () => {
    runner.triggerJumpRelease();
  });

  touchJump.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    runner.triggerJumpPress();
  });
  touchJump.addEventListener('pointerup', (e) => {
    e.preventDefault();
    runner.triggerJumpRelease();
  });
  touchDuck.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    runner.triggerDuckPress();
  });
  touchDuck.addEventListener('pointerup', (e) => {
    e.preventDefault();
    runner.triggerDuckRelease();
  });
  touchDuck.addEventListener('pointercancel', () => runner.triggerDuckRelease());

  // Global keyboard controls (ignoring text/select controls when actively focused)
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' && e.target.type !== 'checkbox') {
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Space') {
        return;
      }
    }

    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (!e.repeat) runner.triggerJumpPress();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      runner.triggerDuckPress();
    } else if (e.code === 'Enter' || e.code === 'KeyR') {
      if (runner.status === 'CRASHED' || e.code === 'KeyR') {
        e.preventDefault();
        runner.restart();
      }
    } else if (e.code === 'KeyB') {
      optHitboxes.checked = !optHitboxes.checked;
      syncSettingsFromUI();
    } else if (e.code === 'KeyG') {
      runner.updateSettings({ godMode: !runner.settings.godMode });
      btnGod.setAttribute('aria-pressed', String(runner.settings.godMode));
    } else if (e.code === 'KeyP') {
      runner.togglePause();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      runner.triggerJumpRelease();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      runner.triggerDuckRelease();
    }
  });

  syncSettingsFromUI();
})();
