(function () {
  'use strict';

  const { CONFIG, SheepCanvasEngine } = window.SheepHighFPS;
  // 共享 UI 层（ES module，先于本脚本执行）。file:// 下 module 加载失败时降级为基础行为。
  const UI = globalThis.ArcadeUI || null;

  const $ = (id) => document.getElementById(id);

  const canvas = $('sheep-canvas');
  const sparkCanvas = $('sparkline');
  const sparkCtx = sparkCanvas.getContext('2d');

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

  const hudFps = $('hud-fps');
  const hudFt = $('hud-ft');
  const hudRem = $('hud-rem');
  const hudClick = $('hud-click');
  const levelDesc = $('level-desc');
  const hintBanner = $('hint-banner');
  const algoStatus = $('algo-status');

  const endOverlay = $('end-overlay');
  const endTitle = $('end-title');
  const endText = $('end-text');
  const endActions = $('end-actions');

  const tabBtns = Array.from(document.querySelectorAll('.ui-segmented__item[data-level]'));
  const btnSound = $('btn-sound');
  const btnRestart = $('btn-restart');
  const btnSettings = $('btn-settings');
  const propRemove3 = $('prop-remove3');
  const propUndo = $('prop-undo');
  const propShuffle = $('prop-shuffle');
  const badgeRemove3 = $('badge-remove3');
  const badgeUndo = $('badge-undo');
  const badgeShuffle = $('badge-shuffle');
  const btnHint = $('btn-hint');

  const optSlots = $('opt-slots');
  const optTheme = $('opt-theme');
  const optUnlimited = $('opt-unlimited');
  const optAutoplay = $('opt-autoplay');
  const optXray = $('opt-xray');
  const optOccBadge = $('opt-occ-badge');
  const optFpsCap = $('opt-fps-cap');

  const optTriples = $('opt-triples');
  const optTypes = $('opt-types');
  const optBlinds = $('opt-blinds');
  const optGenAlgo = $('opt-gen-algo');
  const valTriples = $('val-triples');
  const valTypes = $('val-types');
  const valBlinds = $('val-blinds');
  const btnApplyCustom = $('btn-apply-custom');

  const DEFAULT_HINT = '点亮起的牌放进卡槽，凑齐 3 张相同的就消除。';
  const SFX_KEY = 'sheep.sfx';

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* 隐私模式下忽略 */
    }
  }

  function toast(text) {
    if (UI) UI.showToast(text);
    else hintBanner.textContent = text;
  }

  // ---- 开发者模式（V6）：遥测默认隐藏，隐藏时不画 sparkline、不写遥测 DOM ----
  let devMode = false;
  let sparkAccent = '#357a31';
  function readSparkAccent() {
    if (UI) sparkAccent = UI.readTokens(['--c-accent'])['--c-accent'] || sparkAccent;
  }
  readSparkAccent();
  if (UI) UI.onThemeChange(readSparkAccent);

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

  function setActiveLevelTab(levelId) {
    for (const btn of tabBtns) {
      btn.setAttribute('aria-selected', String(btn.dataset.level === levelId));
    }
  }

  function readCustomConfig() {
    const tiles = Number(optTriples.value) * 3;
    const solvable = optGenAlgo.value === 'solvable';
    return {
      triples: Number(optTriples.value),
      numTypes: Number(optTypes.value),
      blindPerSide: Number(optBlinds.value),
      generator: optGenAlgo.value,
      layout: 'pyramid',
      description: `${tiles} 张牌 · ${optTypes.value} 种图案 · ${solvable ? '保证可解' : '完全随机'}`,
    };
  }

  function switchLevel(levelId) {
    const customCfg = levelId === 'custom' ? readCustomConfig() : null;
    engine.resetLevel(levelId, customCfg);
    hintBanner.textContent = DEFAULT_HINT;
  }

  function canUseRemove(st) {
    return st.slotCount > 0 && (st.unlimitedProps || st.props.removeThree > 0);
  }
  function canUseUndo(st) {
    return st.hasHistory && (st.unlimitedProps || st.props.undo > 0);
  }

  // ---- 结算弹层（L13 / B4）：DOM 卡片，文字自动换行，不会溢出；失败时给出救场按钮 ----
  function renderEndOverlay(st) {
    if (st.status === 'PLAYING') {
      endOverlay.hidden = true;
      return;
    }
    const buttons = [];
    if (st.status === 'WON') {
      endTitle.textContent = '通关成功';
      if (st.levelId === 'level1') {
        endText.textContent = '热身完成，去挑战下一关吧。';
        buttons.push({ label: '挑战', run: () => switchLevel('level2-classic') });
        buttons.push({ label: '挑战 · 保证可解', run: () => switchLevel('level2-solvable') });
      } else {
        endText.textContent = `共 ${st.moves} 步，消除 ${st.matchesCleared} 组。`;
        buttons.push({ label: '再来一局', run: () => switchLevel(st.levelId) });
      }
    } else {
      const rescue = [];
      if (canUseRemove(st)) rescue.push({ label: '移出 3 张', run: () => engine.useRemoveThree() });
      if (canUseUndo(st)) rescue.push({ label: '撤回', run: () => engine.useUndo() });
      endTitle.textContent = '卡槽满了';
      endText.textContent = `场上还剩 ${st.remaining} 张牌。${rescue.length ? '可以用道具救一下。' : ''}`;
      buttons.push(...rescue);
      buttons.push({ label: '再来一局', run: () => switchLevel(st.levelId) });
      if (st.levelId === 'level2-classic') {
        buttons.push({ label: '换保证可解版', run: () => switchLevel('level2-solvable') });
      }
    }

    endActions.replaceChildren(
      ...buttons.map((b, i) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = i === 0 ? 'ui-btn ui-btn--primary' : 'ui-btn';
        el.textContent = b.label;
        el.addEventListener('click', b.run);
        return el;
      })
    );
    endOverlay.hidden = false;
  }

  const engine = new SheepCanvasEngine(canvas, {
    onHint: (rec) => {
      if (!rec) return;
      const info = rec.tile ? CONFIG.TILE_TYPES.find((t) => t.id === rec.tile.type) : null;
      if (rec.isDanger) {
        hintBanner.textContent = `小心：${rec.reason}，试试道具。`;
      } else {
        hintBanner.textContent = `试试【${info ? info.name : ''}】：${rec.reason}。`;
      }
    },
    onStateChange: (st) => {
      hudRem.textContent = String(st.remaining);
      hudClick.textContent = `可点 ${st.clickableCount}`;
      levelDesc.textContent = st.levelConfig.description;
      setActiveLevelTab(st.levelId);

      const inf = st.unlimitedProps;
      badgeRemove3.textContent = inf ? '∞' : String(st.props.removeThree);
      badgeUndo.textContent = inf ? '∞' : String(st.props.undo);
      badgeShuffle.textContent = inf ? '∞' : String(st.props.shuffle);

      propRemove3.disabled = !canUseRemove(st);
      propUndo.disabled = !canUseUndo(st);
      propShuffle.disabled = st.status !== 'PLAYING' || (!inf && st.props.shuffle <= 0);
      btnHint.disabled = st.status !== 'PLAYING';

      optAutoplay.checked = st.autoPlay;
      optSlots.value = String(st.pendingMaxSlots ?? st.maxSlots);

      algoStatus.textContent = st.hasSolutionProof
        ? `当前关卡：${st.levelConfig.label}（逆向构造，已证明零道具可解${st.onSolutionPath ? '，当前仍在解序上' : ''}）。`
        : `当前关卡：${st.levelConfig.label}（随机分布或已洗牌，不保证零道具可解）。`;

      renderEndOverlay(st);
    },
    onFrame: (info) => {
      if (!devMode) return;
      const now = performance.now();
      if (now - lastHudUpdate < 120) return;
      lastHudUpdate = now;
      hudFps.textContent = `${Math.round(info.fps)} FPS`;
      hudFt.textContent = `${info.frameTimeMs.toFixed(1)} ms`;
      drawSparkline(info.frameTimes);
    },
  });

  window.SheepEngine = engine;

  // ---- 设置 ----
  function setSound(on) {
    btnSound.setAttribute('aria-pressed', String(on));
    btnSound.setAttribute('aria-label', on ? '音效：开' : '音效：关');
    engine.updateSettings({ sfxEnabled: on });
    storageSet(SFX_KEY, on ? '1' : '0');
  }

  function toggleXray() {
    optXray.checked = !optXray.checked;
    engine.updateSettings({ xrayMode: optXray.checked });
  }

  function syncCustomOutputs() {
    valTriples.textContent = `${Number(optTriples.value) * 3} 张`;
    valTypes.textContent = `${optTypes.value} 种`;
    valBlinds.textContent = `每侧 ${optBlinds.value} 张`;
  }

  if (UI) {
    UI.initDrawer({ dialog: '#settings', trigger: btnSettings });
    UI.initDevMode({
      toggle: '#opt-devmode',
      onChange: (on) => {
        devMode = on;
        if (!on && optXray.checked) {
          optXray.checked = false;
          engine.updateSettings({ xrayMode: false });
        }
      },
    });
    // L9：设置控件改完值后交还焦点，快捷键不再被吞
    UI.blurOnChange(document);
    optTheme.value = UI.getThemePreference();
    optTheme.addEventListener('change', () => UI.setThemePreference(optTheme.value));
  } else {
    const dlg = $('settings');
    btnSettings.addEventListener('click', () => dlg.showModal());
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-ui-close]')) dlg.close();
    });
    optTheme.closest('.ui-field').hidden = true;
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => switchLevel(btn.dataset.level));
  }

  btnSound.addEventListener('click', () => setSound(btnSound.getAttribute('aria-pressed') !== 'true'));
  btnRestart.addEventListener('click', () => switchLevel(engine.game.levelId));

  propRemove3.addEventListener('click', () => engine.useRemoveThree());
  propUndo.addEventListener('click', () => engine.useUndo());
  propShuffle.addEventListener('click', () => engine.useShuffle());
  btnHint.addEventListener('click', () => engine.triggerHint());

  // L4：卡槽容量对进行中的对局改为“下一局生效”
  optSlots.addEventListener('change', () => {
    if (engine.setMaxSlots(Number(optSlots.value)) === 'next') {
      toast(`卡槽改为 ${optSlots.value} 格，下一局生效`);
    }
  });
  optUnlimited.addEventListener('change', () => engine.updateSettings({ unlimitedProps: optUnlimited.checked }));
  optAutoplay.addEventListener('change', () => engine.updateSettings({ autoPlay: optAutoplay.checked }));
  optXray.addEventListener('change', () => engine.updateSettings({ xrayMode: optXray.checked }));
  optOccBadge.addEventListener('change', () => engine.updateSettings({ showOcclusionCount: optOccBadge.checked }));
  optFpsCap.addEventListener('change', () => engine.updateSettings({ fpsCap: Number(optFpsCap.value) }));

  for (const slider of [optTriples, optTypes, optBlinds]) {
    slider.addEventListener('input', syncCustomOutputs);
  }
  btnApplyCustom.addEventListener('click', () => switchLevel('custom'));

  // ---- 快捷键（L9：只对真正的文本输入和打开的抽屉让路） ----
  window.addEventListener('keydown', (e) => {
    if (UI) {
      if (UI.shouldIgnoreHotkey(e)) return;
    } else if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) {
      return;
    }
    let action = null;
    if (e.code === 'KeyH') action = () => engine.triggerHint();
    else if (e.code === 'KeyR') action = () => switchLevel(engine.game.levelId);
    else if (e.code === 'KeyZ') action = () => engine.useUndo();
    else if (e.code === 'KeyX' && devMode) action = toggleXray;
    if (!action) return;
    e.preventDefault();
    if (e.repeat) return;
    action();
  });

  syncCustomOutputs();
  setSound(storageGet(SFX_KEY) !== '0');
  engine.updateSettings({
    xrayMode: optXray.checked,
    showOcclusionCount: optOccBadge.checked,
    unlimitedProps: optUnlimited.checked,
    fpsCap: Number(optFpsCap.value),
  });
})();
