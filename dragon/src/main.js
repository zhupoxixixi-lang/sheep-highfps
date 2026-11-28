(function () {
  'use strict';

  const { DragonCanvasEngine } = window.DragonHighFPS;

  const canvas = document.getElementById('dragon-canvas');
  const sparkCanvas = document.getElementById('sparkline');
  const sparkCtx = sparkCanvas.getContext('2d');
  const workbench = document.getElementById('workbench');

  if (workbench && window.matchMedia && window.matchMedia('(max-width: 960px)').matches) {
    workbench.open = false;
  }

  let lastCanvasTouchEndTs = 0;
  canvas.addEventListener(
    'touchend',
    (e) => {
      const now = Date.now();
      if (now - lastCanvasTouchEndTs <= 300) {
        e.preventDefault();
      }
      lastCanvasTouchEndTs = now;
    },
    { passive: false }
  );
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const hudFps = document.getElementById('hud-fps');
  const hudFt = document.getElementById('hud-ft');
  const hudTier = document.getElementById('hud-tier');
  const hudArena = document.getElementById('hud-arena');
  const modeDesc = document.getElementById('mode-desc');
  const hintBanner = document.getElementById('hint-banner');
  const algoStatus = document.getElementById('algo-status');

  const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
  const btnXray = document.getElementById('btn-xray');
  const btnRestart = document.getElementById('btn-restart');

  const skillDash = document.getElementById('skill-dash');
  const skillShield = document.getElementById('skill-shield');
  const skillMagnet = document.getElementById('skill-magnet');
  const badgeDash = document.getElementById('badge-dash');
  const badgeShield = document.getElementById('badge-shield');
  const badgeMagnet = document.getElementById('badge-magnet');
  const btnGuide = document.getElementById('btn-guide');
  const btnAutoplay = document.getElementById('btn-autoplay');
  const badgeAutoplay = document.getElementById('badge-autoplay');

  const optXray = document.getElementById('opt-xray');
  const optBadges = document.getElementById('opt-badges');
  const optJoystick = document.getElementById('opt-joystick');
  const optUnlimited = document.getElementById('opt-unlimited');
  const optNoDowngrade = document.getElementById('opt-nodowngrade');
  const optSfx = document.getElementById('opt-sfx');
  const optFpsCap = document.getElementById('opt-fps-cap');
  const optJumpTier = document.getElementById('opt-jump-tier');
  const btnJumpTier = document.getElementById('btn-jump-tier');

  const optDensity = document.getElementById('opt-density');
  const optPredator = document.getElementById('opt-predator');
  const optSpeed = document.getElementById('opt-speed');
  const optDirector = document.getElementById('opt-director');
  const valDensity = document.getElementById('val-density');
  const valPredator = document.getElementById('val-predator');
  const valSpeed = document.getElementById('val-speed');
  const btnApplyCustom = document.getElementById('btn-apply-custom');

  let lastHudUpdate = 0;
  let lastAnnouncedLevel = 1;

  function drawSparkline(frameTimes) {
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    sparkCtx.clearRect(0, 0, w, h);
    if (!frameTimes.length) return;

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

    const accent = getComputedStyle(hudTier).color || '#0f766e';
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

    sparkCtx.lineTo(w, h);
    sparkCtx.lineTo(0, h);
    sparkCtx.closePath();
    sparkCtx.save();
    sparkCtx.globalAlpha = 0.16;
    sparkCtx.fillStyle = accent;
    sparkCtx.fill();
    sparkCtx.restore();
  }

  function updateRangeProgressFallback(slider) {
    if (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('accent-color', 'auto')) return;
    const pct = ((Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min))) * 100;
    slider.style.setProperty('--progress', `${pct}%`);
  }

  function setActiveModeTab(modeId) {
    for (const btn of tabBtns) {
      const active = btn.dataset.mode === modeId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  function readCustomConfig() {
    const density = Number(optDensity.value);
    const predPct = Number(optPredator.value);
    const speed = Number(optSpeed.value);
    const director = optDirector.value;
    return {
      maxEntities: density,
      predatorRatio: predPct / 100,
      enemySpeedScale: speed,
      director,
      downgradeOnHit: true,
      description: `基础 ${density} 只 · 天敌 ${predPct}% · ${speed.toFixed(2)}× 游速（${director === 'fair' ? '公平扩塘生态' : '经典随机刷怪'}）`,
    };
  }

  function switchMode(modeId) {
    setActiveModeTab(modeId);
    const customCfg = modeId === 'custom' ? readCustomConfig() : null;
    lastAnnouncedLevel = 1;
    engine.resetMode(modeId, customCfg);
    hintBanner.textContent = '已开启新荷塘！每进化一阶，荷塘疆域都会自动向外扩张并拉阔镜头。';
  }

  const engine = new DragonCanvasEngine(canvas, {
    onRequestRestart: () => switchMode(engine.game.modeId),
    onGuide: (rec) => {
      if (!rec) return;
      hintBanner.textContent = `AI 领航：${rec.reason}（画板已标出金色方向箭头与目标环）。`;
    },
    onStateChange: (st) => {
      hudTier.textContent = `Lv.${st.level} ${st.tierShort}`;
      hudArena.textContent = `${st.targetWorldSize}m`;
      modeDesc.textContent = st.modeConfig.description;
      setActiveModeTab(st.modeId);

      const inf = st.unlimitedSkills;
      badgeDash.textContent = inf ? '∞' : String(st.skills.dash);
      badgeShield.textContent = inf ? '∞' : String(st.skills.shield);
      badgeMagnet.textContent = inf ? '∞' : String(st.skills.magnet);

      const playing = st.status === 'PLAYING';
      skillDash.disabled = !playing || (!inf && st.skills.dash <= 0);
      skillShield.disabled = !playing || (!inf && st.skills.shield <= 0);
      skillMagnet.disabled = !playing || (!inf && st.skills.magnet <= 0);

      skillDash.setAttribute('aria-pressed', String(st.dashActive));
      skillShield.setAttribute('aria-pressed', String(st.shieldActive));
      skillMagnet.setAttribute('aria-pressed', String(st.magnetActive));

      btnAutoplay.setAttribute('aria-pressed', String(st.autoPlay));
      badgeAutoplay.textContent = st.autoPlay ? '开' : '关';

      optJumpTier.value = String(st.level);

      if (st.level !== lastAnnouncedLevel) {
        if (st.level > lastAnnouncedLevel && st.status === 'PLAYING') {
          hintBanner.textContent = `恭喜进化为 Lv.${st.level}【${st.tierName}】！荷塘疆域已扩张至 ${st.targetWorldSize}×${st.targetWorldSize}。`;
        } else if (st.level === 10 && st.status === 'WON') {
          hintBanner.textContent = '召唤黄金神龙成功！万里龙湖（4800×4800）已完全解锁，可继续神龙畅游！';
        }
        lastAnnouncedLevel = st.level;
      }

      algoStatus.textContent =
        st.modeConfig.director === 'fair'
          ? `当前生态：${st.modeConfig.label}（疆域 ${st.targetWorldSize}×${st.targetWorldSize} · 公平生态导演）`
          : `当前生态：${st.modeConfig.label}（疆域 ${st.targetWorldSize}×${st.targetWorldSize} · 经典随机刷怪）`;
    },
    onFrame: (info) => {
      const now = performance.now();
      if (now - lastHudUpdate < 120) return;
      lastHudUpdate = now;
      hudFps.textContent = `${Math.round(info.fps)} FPS`;
      hudFt.textContent = `${info.frameTimeMs.toFixed(1)} ms`;
      hudArena.textContent = `${Math.round(engine.game.worldSize)}m`;
      drawSparkline(info.frameTimes);
    },
  });

  window.DragonEngine = engine;

  function syncSettings() {
    btnXray.setAttribute('aria-pressed', String(optXray.checked));
    engine.updateSettings({
      xrayMode: optXray.checked,
      showLevelBadges: optBadges.checked,
      virtualJoystick: optJoystick.checked,
      unlimitedSkills: optUnlimited.checked,
      noDowngrade: optNoDowngrade.checked,
      sfxEnabled: optSfx.checked,
      fpsCap: Number(optFpsCap.value),
    });
  }

  function syncCustomOutputs() {
    valDensity.textContent = `${optDensity.value} 只`;
    valPredator.textContent = `${optPredator.value}%`;
    valSpeed.textContent = `${Number(optSpeed.value).toFixed(2)}×`;
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      btn.blur();
      switchMode(btn.dataset.mode);
    });
  }

  btnXray.addEventListener('click', () => {
    optXray.checked = !optXray.checked;
    btnXray.blur();
    syncSettings();
  });

  btnRestart.addEventListener('click', () => {
    btnRestart.blur();
    switchMode(engine.game.modeId);
  });

  skillDash.addEventListener('click', () => {
    skillDash.blur();
    engine.useDash();
  });

  skillShield.addEventListener('click', () => {
    skillShield.blur();
    engine.useShield();
  });

  skillMagnet.addEventListener('click', () => {
    skillMagnet.blur();
    engine.useMagnet();
  });

  btnGuide.addEventListener('click', () => {
    btnGuide.blur();
    engine.triggerGuide();
  });

  btnAutoplay.addEventListener('click', () => {
    btnAutoplay.blur();
    engine.updateSettings({ autoPlay: !engine.settings.autoPlay });
  });

  btnJumpTier.addEventListener('click', () => {
    btnJumpTier.blur();
    engine.jumpToLevel(Number(optJumpTier.value));
    hintBanner.textContent = `已切换至 Lv.${optJumpTier.value} 形态，荷塘疆域正在同步扩张！`;
  });

  for (const el of [optXray, optBadges, optJoystick, optUnlimited, optNoDowngrade, optSfx, optFpsCap]) {
    el.addEventListener('change', syncSettings);
  }

  for (const slider of [optDensity, optPredator, optSpeed]) {
    updateRangeProgressFallback(slider);
    slider.addEventListener('input', () => {
      updateRangeProgressFallback(slider);
      syncCustomOutputs();
    });
  }

  btnApplyCustom.addEventListener('click', () => {
    btnApplyCustom.blur();
    switchMode('custom');
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      engine.useDash();
    } else if (e.code === 'KeyE') {
      engine.useShield();
    } else if (e.code === 'KeyQ') {
      engine.useMagnet();
    } else if (e.code === 'KeyX') {
      optXray.checked = !optXray.checked;
      syncSettings();
    } else if (e.code === 'KeyH') {
      engine.triggerGuide();
    } else if (e.code === 'KeyR') {
      switchMode(engine.game.modeId);
    }
  });

  syncCustomOutputs();
  syncSettings();
})();
