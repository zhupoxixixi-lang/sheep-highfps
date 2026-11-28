(function () {
  'use strict';

  const { CONFIG, SheepCanvasEngine } = window.SheepHighFPS;

  const canvas = document.getElementById('sheep-canvas');
  const sparkCanvas = document.getElementById('sparkline');
  const sparkCtx = sparkCanvas.getContext('2d');
  const workbench = document.getElementById('workbench');

  // Auto-collapse workbench on mobile / narrow screens so game fits in 1 portrait viewport
  if (workbench && window.matchMedia && window.matchMedia('(max-width: 960px)').matches) {
    workbench.open = false;
  }

  // Prevent accidental iOS Safari double-tap zoom on rapid canvas taps without blocking UI button clicks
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
  const hudRem = document.getElementById('hud-rem');
  const hudClick = document.getElementById('hud-click');
  const levelDesc = document.getElementById('level-desc');
  const hintBanner = document.getElementById('hint-banner');
  const algoStatus = document.getElementById('algo-status');

  const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
  const btnXray = document.getElementById('btn-xray');
  const btnRestart = document.getElementById('btn-restart');
  const propRemove3 = document.getElementById('prop-remove3');
  const propUndo = document.getElementById('prop-undo');
  const propShuffle = document.getElementById('prop-shuffle');
  const badgeRemove3 = document.getElementById('badge-remove3');
  const badgeUndo = document.getElementById('badge-undo');
  const badgeShuffle = document.getElementById('badge-shuffle');
  const btnHint = document.getElementById('btn-hint');
  const btnAutoplay = document.getElementById('btn-autoplay');
  const badgeAutoplay = document.getElementById('badge-autoplay');

  const optXray = document.getElementById('opt-xray');
  const optOccBadge = document.getElementById('opt-occ-badge');
  const optUnlimited = document.getElementById('opt-unlimited');
  const optSfx = document.getElementById('opt-sfx');
  const optSlots = document.getElementById('opt-slots');
  const optFpsCap = document.getElementById('opt-fps-cap');

  const optTriples = document.getElementById('opt-triples');
  const optTypes = document.getElementById('opt-types');
  const optBlinds = document.getElementById('opt-blinds');
  const optGenAlgo = document.getElementById('opt-gen-algo');
  const valTriples = document.getElementById('val-triples');
  const valTypes = document.getElementById('val-types');
  const valBlinds = document.getElementById('val-blinds');
  const btnApplyCustom = document.getElementById('btn-apply-custom');

  let lastHudUpdate = 0;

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

    const accent = getComputedStyle(hudRem).color || '#2b7a2f';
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

  function setActiveLevelTab(levelId) {
    for (const btn of tabBtns) {
      const active = btn.dataset.level === levelId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  function readCustomConfig() {
    return {
      triples: Number(optTriples.value),
      numTypes: Number(optTypes.value),
      blindPerSide: Number(optBlinds.value),
      generator: optGenAlgo.value,
      layout: 'pyramid',
      description: `${Number(optTriples.value) * 3} 张牌 · ${optTypes.value} 种花色 · 两侧盲堆各 ${optBlinds.value} 张（${optGenAlgo.value === 'solvable' ? '算法必有解' : '经典随机'}）`,
    };
  }

  function switchLevel(levelId) {
    setActiveLevelTab(levelId);
    const customCfg = levelId === 'custom' ? readCustomConfig() : null;
    engine.resetLevel(levelId, customCfg);
    hintBanner.textContent = '已发新牌！点击亮起的牌入槽，同花色满 3 张自动消除。';
  }

  const engine = new SheepCanvasEngine(canvas, {
    onRequestLevel: (levelId) => switchLevel(levelId),
    onHint: (rec) => {
      if (!rec) return;
      const info = CONFIG.TILE_TYPES.find((t) => t.id === rec.tile?.type);
      const name = info ? info.name : '';
      if (rec.isDanger) {
        hintBanner.textContent = `AI 警告：${rec.reason}（建议使用「移出 3 张」或「洗牌」）。`;
      } else {
        hintBanner.textContent = `AI 建议点击金色脉冲标出的【${name}】牌：${rec.reason}（预计解锁 ${rec.directUnlocks} 张下层牌）。`;
      }
    },
    onStateChange: (st) => {
      hudRem.textContent = `${st.remaining} / ${st.total}`;
      hudClick.textContent = String(st.clickableCount);
      levelDesc.textContent = st.levelConfig.description;
      setActiveLevelTab(st.levelId);

      const inf = st.unlimitedProps;
      badgeRemove3.textContent = inf ? '∞' : String(st.props.removeThree);
      badgeUndo.textContent = inf ? '∞' : String(st.props.undo);
      badgeShuffle.textContent = inf ? '∞' : String(st.props.shuffle);

      propRemove3.disabled = st.slotCount === 0 || (!inf && st.props.removeThree <= 0);
      propUndo.disabled = !st.hasHistory || (!inf && st.props.undo <= 0);
      propShuffle.disabled = st.status !== 'PLAYING' || (!inf && st.props.shuffle <= 0);

      btnAutoplay.setAttribute('aria-pressed', String(st.autoPlay));
      badgeAutoplay.textContent = st.autoPlay ? '开' : '关';

      algoStatus.textContent = st.hasSolutionProof
        ? `当前关卡：${st.levelConfig.label}（已由逆向算法证明存在零道具解）`
        : `当前关卡：${st.levelConfig.label}（经典随机分布，不保证零道具可解）`;
    },
    onFrame: (info) => {
      const now = performance.now();
      if (now - lastHudUpdate < 120) return;
      lastHudUpdate = now;
      hudFps.textContent = `${Math.round(info.fps)} FPS`;
      hudFt.textContent = `${info.frameTimeMs.toFixed(1)} ms`;
      drawSparkline(info.frameTimes);
    },
  });

  window.SheepEngine = engine;

  function syncSettings() {
    btnXray.setAttribute('aria-pressed', String(optXray.checked));
    engine.updateSettings({
      xrayMode: optXray.checked,
      showOcclusionCount: optOccBadge.checked,
      unlimitedProps: optUnlimited.checked,
      sfxEnabled: optSfx.checked,
      maxSlots: Number(optSlots.value),
      fpsCap: Number(optFpsCap.value),
    });
  }

  function syncCustomOutputs() {
    const tr = Number(optTriples.value);
    valTriples.textContent = `${tr} 组 (${tr * 3} 张)`;
    valTypes.textContent = `${optTypes.value} 种`;
    valBlinds.textContent = `${optBlinds.value} 张`;
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => switchLevel(btn.dataset.level));
  }

  btnXray.addEventListener('click', () => {
    optXray.checked = !optXray.checked;
    syncSettings();
  });

  btnRestart.addEventListener('click', () => {
    switchLevel(engine.game.levelId);
  });

  propRemove3.addEventListener('click', () => engine.useRemoveThree());
  propUndo.addEventListener('click', () => engine.useUndo());
  propShuffle.addEventListener('click', () => engine.useShuffle());
  btnHint.addEventListener('click', () => engine.triggerHint());
  btnAutoplay.addEventListener('click', () => {
    engine.updateSettings({ autoPlay: !engine.settings.autoPlay });
  });

  for (const el of [optXray, optOccBadge, optUnlimited, optSfx, optSlots, optFpsCap]) {
    el.addEventListener('change', syncSettings);
  }

  for (const slider of [optTriples, optTypes, optBlinds]) {
    updateRangeProgressFallback(slider);
    slider.addEventListener('input', () => {
      updateRangeProgressFallback(slider);
      syncCustomOutputs();
    });
  }

  btnApplyCustom.addEventListener('click', () => switchLevel('custom'));

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
    if (e.code === 'KeyX') {
      optXray.checked = !optXray.checked;
      syncSettings();
    } else if (e.code === 'KeyH') {
      engine.triggerHint();
    } else if (e.code === 'KeyR') {
      switchLevel(engine.game.levelId);
    } else if (e.code === 'KeyZ') {
      engine.useUndo();
    }
  });

  syncCustomOutputs();
  syncSettings();
})();
