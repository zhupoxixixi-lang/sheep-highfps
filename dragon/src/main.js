(function () {
  'use strict';

  const { DragonCanvasEngine, CONFIG } = window.DragonHighFPS;
  const UI = globalThis.ArcadeUI || null;

  const $ = (id) => document.getElementById(id);
  const canvas = $('dragon-canvas');

  // 画布上快速连点不触发 iOS 双击缩放
  let lastCanvasTouchEndTs = 0;
  canvas.addEventListener(
    'touchend',
    (e) => {
      const now = Date.now();
      if (now - lastCanvasTouchEndTs <= 300) e.preventDefault();
      lastCanvasTouchEndTs = now;
    },
    { passive: false }
  );
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const hudFps = $('hud-fps');
  const hudFt = $('hud-ft');
  const sparkCanvas = $('sparkline');
  const sparkCtx = sparkCanvas.getContext('2d');
  const hintBanner = $('hint-banner');

  const tabBtns = Array.from(document.querySelectorAll('.ui-segmented__item'));
  const btnSound = $('btn-sound');
  const btnRestart = $('btn-restart');

  const skillDash = $('skill-dash');
  const skillShield = $('skill-shield');
  const skillMagnet = $('skill-magnet');
  const badgeDash = $('badge-dash');
  const badgeShield = $('badge-shield');
  const badgeMagnet = $('badge-magnet');
  const btnGuide = $('btn-guide');

  const optSfx = $('opt-sfx');
  const optTheme = $('opt-theme');
  const optBadges = $('opt-badges');
  const optJoystick = $('opt-joystick');
  const optUnlimited = $('opt-unlimited');
  const optNoDowngrade = $('opt-nodowngrade');
  const optAutoplay = $('opt-autoplay');
  const optXray = $('opt-xray');
  const optFpsCap = $('opt-fps-cap');
  const optJumpTier = $('opt-jump-tier');
  const btnJumpTier = $('btn-jump-tier');

  const optDensity = $('opt-density');
  const optPredator = $('opt-predator');
  const optSpeed = $('opt-speed');
  const optDirector = $('opt-director');
  const valDensity = $('val-density');
  const valPredator = $('val-predator');
  const valSpeed = $('val-speed');
  const btnApplyCustom = $('btn-apply-custom');

  const overlay = $('result-overlay');
  const resultTitle = $('result-title');
  const resultText = $('result-text');
  const resultLevel = $('result-level');
  const resultScore = $('result-score');
  const resultTime = $('result-time');
  const btnContinue = $('btn-continue');
  const btnAgain = $('btn-again');

  let lastHudUpdate = 0;
  let lastAnnouncedLevel = 1;
  let devMode = false;
  let overlayStatus = 'PLAYING';
  let sparkColor = '#17766e';

  // 音效开关持久化（S9）
  const SFX_KEY = 'dragon.sfx';
  try {
    if (localStorage.getItem(SFX_KEY) === '0') optSfx.checked = false;
  } catch {
    // 隐私模式等情况下读不到，保持默认
  }

  function readCanvasTokens() {
    if (!UI) return;
    const t = UI.readTokens(['--c-accent']);
    sparkColor = t['--c-accent'] || sparkColor;
  }

  function drawSparkline(frameTimes) {
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    sparkCtx.clearRect(0, 0, w, h);
    if (!frameTimes.length) return;
    const maxMs = 24;
    const y60 = h - (16.67 / maxMs) * (h - 4) - 2;
    sparkCtx.strokeStyle = 'rgba(128, 128, 128, 0.45)';
    sparkCtx.lineWidth = 1;
    sparkCtx.setLineDash([2, 2]);
    sparkCtx.beginPath();
    sparkCtx.moveTo(0, y60);
    sparkCtx.lineTo(w, y60);
    sparkCtx.stroke();
    sparkCtx.setLineDash([]);
    sparkCtx.strokeStyle = sparkColor;
    sparkCtx.lineWidth = 2;
    sparkCtx.beginPath();
    const step = w / Math.max(1, frameTimes.length - 1);
    for (let i = 0; i < frameTimes.length; i++) {
      const y = h - (Math.min(maxMs, frameTimes[i]) / maxMs) * (h - 4) - 2;
      if (i === 0) sparkCtx.moveTo(i * step, y);
      else sparkCtx.lineTo(i * step, y);
    }
    sparkCtx.stroke();
  }

  function setActiveModeTab(modeId) {
    for (const btn of tabBtns) {
      const active = btn.dataset.mode === modeId;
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
      description: `${density} 只 · 天敌 ${predPct}% · 游速 ${speed.toFixed(2)}×`,
    };
  }

  function switchMode(modeId) {
    setActiveModeTab(modeId);
    const customCfg = modeId === 'custom' ? readCustomConfig() : null;
    lastAnnouncedLevel = 1;
    engine.resetMode(modeId, customCfg);
    const cfg = engine.game.modeConfig;
    hintBanner.textContent = `${cfg.label}：${cfg.description}`;
  }

  function formatTime(sec) {
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function syncOverlay(st) {
    if (st.status === overlayStatus) return;
    overlayStatus = st.status;
    if (st.status === 'PLAYING') {
      overlay.hidden = true;
      return;
    }
    const win = st.status === 'WON';
    const maxTier = CONFIG.TIERS[st.maxLevelReached - 1];
    resultTitle.textContent = win ? '进化到 Lv.10 金龙' : '被天敌吃掉了';
    resultText.textContent = win
      ? `共吃掉 ${st.eatenCount} 只生物，荷塘扩大到 ${st.targetWorldSize} 米。可以继续在大荷塘里游。`
      : `最高到过 Lv.${st.maxLevelReached} ${maxTier.name}。小提示：同级的生物带白圈，天敌带红色虚线圈。`;
    resultLevel.textContent = `Lv.${st.maxLevelReached}`;
    resultScore.textContent = String(st.score);
    resultTime.textContent = formatTime(st.elapsedSec);
    btnContinue.hidden = !win;
    overlay.hidden = false;
    // 结算出现时松开所有输入，避免继续游动
    engine.releaseAllInput();
  }

  const engine = new DragonCanvasEngine(canvas, {
    onStart: () => {
      const g = engine.game;
      const guardSec = g.modeConfig.openingGuardSec || 0;
      if (g.elapsedSec === 0 && guardSec > 0) {
        hintBanner.textContent = `开局 ${guardSec} 秒内第一次被天敌碰到只会弹开（白色虚线圈）。`;
      }
    },
    onGuide: (rec) => {
      if (!rec) return;
      hintBanner.textContent = `领航：${rec.reason}（看金色箭头）`;
    },
    onStateChange: (st) => {
      setActiveModeTab(st.modeId);

      const inf = st.unlimitedSkills;
      badgeDash.textContent = inf ? '∞' : String(st.skills.dash);
      badgeShield.textContent = inf ? '∞' : String(st.skills.shield);
      badgeMagnet.textContent = inf ? '∞' : String(st.skills.magnet);

      const playing = st.status === 'PLAYING';
      skillDash.disabled = !playing || (!inf && st.skills.dash <= 0);
      skillShield.disabled = !playing || (!inf && st.skills.shield <= 0);
      skillMagnet.disabled = !playing || (!inf && st.skills.magnet <= 0);
      btnGuide.disabled = !playing; // S14：结束状态下领航不可用
      syncSkillPressed(st.dashActive, st.shieldActive, st.magnetActive);

      if (optAutoplay.checked !== st.autoPlay) optAutoplay.checked = st.autoPlay;

      if (st.level !== lastAnnouncedLevel) {
        if (st.level === CONFIG.MAX_LEVEL && st.status === 'WON') {
          hintBanner.textContent = '进化到最高阶 Lv.10 金龙，可以继续畅游。';
        } else if (st.level > lastAnnouncedLevel && st.status === 'PLAYING') {
          hintBanner.textContent = `进化为 Lv.${st.level} ${st.tierName}，荷塘变大了。`;
        } else if (st.level < lastAnnouncedLevel) {
          hintBanner.textContent = `被咬了一口，退回 Lv.${st.level} ${st.tierName}。`;
        }
        lastAnnouncedLevel = st.level;
      }

      syncOverlay(st);
    },
    onFrame: (info) => {
      const now = performance.now();
      if (now - lastHudUpdate < 120) return;
      lastHudUpdate = now;

      const pl = engine.game.player;
      syncSkillPressed(pl.dashTimer > 0, pl.shieldTimer > 0, pl.magnetTimer > 0);

      // 冲刺冷却遮罩（L3 / V23），沿用 120ms 节流
      const cd = engine.getDashCooldownFrac();
      if (cd > 0) {
        skillDash.classList.add('is-cooling');
        skillDash.style.setProperty('--cd', cd.toFixed(3));
      } else if (skillDash.classList.contains('is-cooling')) {
        skillDash.classList.remove('is-cooling');
        skillDash.style.removeProperty('--cd');
      }

      if (!devMode) return; // V6：非开发者模式不更新遥测、不画 sparkline
      hudFps.textContent = `${Math.round(info.fps)} FPS`;
      hudFt.textContent = `${info.frameTimeMs.toFixed(1)} ms`;
      drawSparkline(info.frameTimes);
    },
  });

  window.DragonEngine = engine;

  // S10：技能高亮随计时结束及时熄灭（在 120ms 节流的 onFrame 里也刷新一次）
  function syncSkillPressed(dash, shield, magnet) {
    const set = (el, on) => {
      const v = on ? 'true' : 'false';
      if (el.getAttribute('aria-pressed') !== v) el.setAttribute('aria-pressed', v);
    };
    set(skillDash, dash);
    set(skillShield, shield);
    set(skillMagnet, magnet);
  }

  function syncSettings() {
    engine.updateSettings({
      xrayMode: devMode && optXray.checked,
      showLevelBadges: optBadges.checked,
      virtualJoystick: optJoystick.checked,
      unlimitedSkills: optUnlimited.checked,
      noDowngrade: optNoDowngrade.checked,
      sfxEnabled: optSfx.checked,
      fpsCap: Number(optFpsCap.value),
    });
    btnSound.setAttribute('aria-pressed', String(optSfx.checked));
    try {
      localStorage.setItem(SFX_KEY, optSfx.checked ? '1' : '0');
    } catch {
      // 忽略存储失败
    }
  }

  function syncCustomOutputs() {
    valDensity.textContent = `${optDensity.value} 只`;
    valPredator.textContent = `${optPredator.value}%`;
    valSpeed.textContent = `${Number(optSpeed.value).toFixed(2)}×`;
  }

  // === 抽屉、开发者模式、焦点（L9） ===
  if (UI) {
    UI.initDrawer({
      dialog: '#settings',
      trigger: '#btn-settings',
      onOpen: () => engine.setPaused(true),
      onClose: () => engine.setPaused(false),
    });
    UI.initDevMode({
      toggle: '#opt-devmode',
      onChange: (on) => {
        devMode = on;
        if (!on) optXray.checked = false;
        syncSettings();
      },
    });
    UI.blurOnChange(document);
    readCanvasTokens();
    UI.onThemeChange(readCanvasTokens);

    // 外观（S9）：与其他页面共用 arcade.theme
    optTheme.value = UI.getThemePreference();
    optTheme.addEventListener('change', () => UI.setThemePreference(optTheme.value));
  } else {
    // S8：ui.js 没加载成功（例如 file:// 打开）时，至少让设置抽屉能开关
    const dlg = $('settings');
    const btnSettings = $('btn-settings');
    optTheme.closest('.ui-field').hidden = true;
    btnSettings.addEventListener('click', () => {
      engine.setPaused(true);
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    });
    dlg.addEventListener('close', () => engine.setPaused(false));
    for (const el of dlg.querySelectorAll('[data-ui-close]')) {
      el.addEventListener('click', () => (dlg.close ? dlg.close() : dlg.removeAttribute('open')));
    }
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
  }

  btnSound.addEventListener('click', () => {
    optSfx.checked = !optSfx.checked;
    syncSettings();
  });
  btnRestart.addEventListener('click', () => switchMode(engine.game.modeId));
  skillDash.addEventListener('click', () => engine.useDash());
  skillShield.addEventListener('click', () => engine.useShield());
  skillMagnet.addEventListener('click', () => engine.useMagnet());
  btnGuide.addEventListener('click', () => engine.triggerGuide());

  optAutoplay.addEventListener('change', () => {
    engine.updateSettings({ autoPlay: optAutoplay.checked });
  });

  btnJumpTier.addEventListener('click', () => {
    engine.jumpToLevel(Number(optJumpTier.value));
    hintBanner.textContent = `已切换到 Lv.${optJumpTier.value}（练习局，不计成绩）。`;
  });

  for (const el of [optXray, optBadges, optJoystick, optUnlimited, optNoDowngrade, optSfx, optFpsCap]) {
    el.addEventListener('change', syncSettings);
  }
  for (const slider of [optDensity, optPredator, optSpeed]) {
    slider.addEventListener('input', syncCustomOutputs);
  }
  btnApplyCustom.addEventListener('click', () => {
    switchMode('custom');
    const dlg = $('settings');
    if (dlg && dlg.open) dlg.close();
  });

  btnContinue.addEventListener('click', () => {
    engine.game.continueEndless();
    engine.emitState();
  });
  btnAgain.addEventListener('click', () => switchMode(engine.game.modeId));

  // === 快捷键 ===
  function ignoreKey(e) {
    if (UI) return UI.shouldIgnoreHotkey(e);
    const t = e.target;
    return Boolean(t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName));
  }

  window.addEventListener('keydown', (e) => {
    if (ignoreKey(e)) return;
    switch (e.code) {
      case 'Space':
        e.preventDefault(); // 焦点在按钮上时空格不再“点击”按钮
        if (e.repeat) return; // L3：按住空格不连发
        engine.useDash();
        break;
      case 'KeyE':
        e.preventDefault();
        if (!e.repeat) engine.useShield();
        break;
      case 'KeyQ':
        e.preventDefault();
        if (!e.repeat) engine.useMagnet();
        break;
      case 'KeyH':
        e.preventDefault();
        if (!e.repeat) engine.triggerGuide();
        break;
      case 'KeyX':
        if (!devMode) return;
        e.preventDefault();
        if (e.repeat) return;
        optXray.checked = !optXray.checked;
        syncSettings();
        break;
      case 'KeyR':
        e.preventDefault();
        if (!e.repeat) switchMode(engine.game.modeId);
        break;
      default:
        break;
    }
  });

  syncCustomOutputs();
  syncSettings();
})();
