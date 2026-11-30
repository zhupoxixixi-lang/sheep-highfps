(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const canvas = document.getElementById('screen');
  const screenCtx = canvas.getContext('2d');
  const game = PJ.GAME.createGame();
  const renderer = PJ.RENDER.createRenderer();

  let layoutInfo = { scale: 1, ox: 0, oy: 0 };

  function syncCanvasSize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 0 ? rect.width : window.innerWidth;
    const cssH = rect.height > 0 ? rect.height : window.innerHeight;
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  window.addEventListener('resize', syncCanvasSize);
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(syncCanvasSize).observe(canvas);
  }
  syncCanvasSize();

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = (clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
    const sy = (clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
    return {
      x: (sx - layoutInfo.ox) / layoutInfo.scale,
      y: (sy - layoutInfo.oy) / layoutInfo.scale
    };
  }

  canvas.addEventListener('mousemove', (e) => {
    const pt = toLogical(e.clientX, e.clientY);
    renderer.ui.mx = pt.x;
    renderer.ui.my = pt.y;
  });

  canvas.addEventListener('mouseleave', () => {
    renderer.ui.mx = -1;
    renderer.ui.my = -1;
    renderer.ui.mouseDown = false;
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('mousedown', (e) => {
    PJ.AUDIO.unlock();
    if (e.button === 2) {
      e.preventDefault();
      game.api.clearSelection();
      return;
    }
    if (e.button !== 0) return;

    const pt = toLogical(e.clientX, e.clientY);
    renderer.ui.mx = pt.x;
    renderer.ui.my = pt.y;
    renderer.ui.mouseDown = true;

    const hits = renderer.ui.hits;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (pt.x >= h.x && pt.x < h.x + h.w && pt.y >= h.y && pt.y < h.y + h.h) {
        if (h.enabled && typeof h.onClick === 'function') {
          h.onClick();
        }
        break;
      }
    }
  });

  window.addEventListener('mouseup', () => {
    renderer.ui.mouseDown = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    PJ.AUDIO.unlock();
    const key = e.key.toLowerCase();

    if (e.key === 'Escape') {
      game.api.toggleMenu();
      return;
    }
    if (key === 'f') {
      game.api.cycleSpeed();
      return;
    }
    if (key === 'm') {
      PJ.AUDIO.toggleMute();
      game.api.pulseKey('audio');
      return;
    }
    if (game.showMenu || game.showHandTable || game.showDeckOverlay) {
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      game.api.skipScoring();
      return;
    }
    if (key === 'enter') {
      if (game.state === 'title') {
        game.api.startNewRun();
      } else if (game.state === 'play') {
        game.api.playSelected();
      } else if (game.state === 'cashout') {
        game.api.claimCashout();
      }
      return;
    }
    if (key === 'd') {
      if (game.state === 'play') {
        game.api.discardSelected();
      }
      return;
    }
    if (key >= '1' && key <= '8') {
      const idx = Number(key) - 1;
      if (game.state === 'play' && idx < game.hand.length) {
        game.api.toggleCard(game.hand[idx].id);
      } else if (game.state === 'pack' && game.packState && game.packState.needsHand && idx < game.packState.hand.length) {
        game.api.toggleCard(game.packState.hand[idx].id);
      }
    }
  });

  // Sync system reduced-motion preference changes when user hasn't manually overridden
  try {
    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onMotionChange = (ev) => {
        if (!localStorage.getItem('pj_settings')) {
          game.settings.reducedMotion = !!ev.matches;
          if (game.vfx) game.vfx.swirlDirty = true;
        }
      };
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onMotionChange);
    }
  } catch (e) {}

  let lastTs = performance.now();
  let pausedByHidden = false;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pausedByHidden = true;
    } else {
      pausedByHidden = false;
      lastTs = performance.now();
    }
  });

  function loop(ts) {
    if (!pausedByHidden) {
      syncCanvasSize();
      const realDt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      game.api.update(realDt, realDt);
      layoutInfo = renderer.render(game, screenCtx, canvas.width, canvas.height);

      const nextCursor = renderer.ui.cursor || 'default';
      if (canvas.style.cursor !== nextCursor) {
        canvas.style.cursor = nextCursor;
      }
    }
    requestAnimationFrame(loop);
  }

  // Expose for debugging/testing
  PJ.INSTANCE = { game, renderer };
  requestAnimationFrame(loop);
})();
