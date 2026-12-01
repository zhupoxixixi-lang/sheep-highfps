(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const canvas = document.getElementById('screen');
  const safeProbe = document.getElementById('safe-probe');
  const seedDialog = document.getElementById('seed-dialog');
  const seedInput = document.getElementById('seed-input');
  const screenCtx = canvas.getContext('2d');
  const game = PJ.GAME.createGame();
  const renderer = PJ.RENDER.createRenderer();
  const L = PJ.LAYOUT;

  let seedConfirmCallback = null;
  if (seedDialog && seedInput) {
    seedDialog.addEventListener('close', () => {
      const action = seedDialog.returnValue;
      seedDialog.returnValue = '';
      if (action === 'confirm' && typeof seedConfirmCallback === 'function') {
        const cleaned = PJ.RNG ? PJ.RNG.normalizeSeed(seedInput.value) : seedInput.value.trim().toUpperCase().slice(0, 8);
        seedConfirmCallback(cleaned);
      } else if (action === 'clear' && typeof seedConfirmCallback === 'function') {
        seedConfirmCallback('');
      }
      seedConfirmCallback = null;
    });

    // Safari fallback for closedby="any" light-dismiss
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (ev) => {
        const r = seedDialog.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      let pressedOut = false;
      seedDialog.addEventListener('pointerdown', (ev) => { pressedOut = isOutside(ev); });
      seedDialog.addEventListener('pointerup', (ev) => { if (pressedOut && isOutside(ev)) seedDialog.close('cancel'); });
    }
  }

  PJ.UI = {
    openSeedDialog(currentSeed, onConfirm) {
      if (!seedDialog || !seedInput || typeof seedDialog.showModal !== 'function') return;
      seedConfirmCallback = onConfirm;
      seedInput.value = currentSeed ? (PJ.RNG ? PJ.RNG.formatSeed(currentSeed) : currentSeed) : '';
      seedDialog.returnValue = '';
      seedDialog.showModal();
      seedInput.select();
    },
    copySeed(seed, onCopied) {
      const text = PJ.RNG ? PJ.RNG.formatSeed(seed) : String(seed || '');
      if (!text) return;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(() => {
          if (typeof onCopied === 'function') onCopied(text);
        }).catch(() => {
          if (typeof onCopied === 'function') onCopied(text);
        });
      } else {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        } catch (e) {}
        if (typeof onCopied === 'function') onCopied(text);
      }
    }
  };

  let layoutInfo = { scale: 1, ox: 0, oy: 0 };
  let safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

  function syncOrientation() {
    if (!L || typeof L.setOrientation !== 'function') return;
    const pref = (game.settings && game.settings.layoutMode) || 'auto';
    let targetMode = 'landscape';
    if (pref === 'portrait') {
      targetMode = 'portrait';
    } else if (pref === 'landscape') {
      targetMode = 'landscape';
    } else {
      const availW = Math.max(1, canvas.width - safeInsets.left - safeInsets.right);
      const availH = Math.max(1, canvas.height - safeInsets.top - safeInsets.bottom);
      targetMode = availH > availW * 1.05 ? 'portrait' : 'landscape';
    }
    if (L.setOrientation(targetMode)) {
      if (renderer.ui && renderer.ui.drag) cancelDrag(true);
      if (game.api && typeof game.api.onLayoutChanged === 'function') {
        game.api.onLayoutChanged();
      }
    } else if (game.vfx && PJ.VFX && PJ.VFX.syncSwirlOrientation) {
      PJ.VFX.syncSwirlOrientation(game.vfx, L.isPortrait());
    }
  }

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
    if (safeProbe && typeof window.getComputedStyle === 'function') {
      const cs = window.getComputedStyle(safeProbe);
      safeInsets = {
        top: Math.round((parseFloat(cs.paddingTop) || 0) * dpr),
        right: Math.round((parseFloat(cs.paddingRight) || 0) * dpr),
        bottom: Math.round((parseFloat(cs.paddingBottom) || 0) * dpr),
        left: Math.round((parseFloat(cs.paddingLeft) || 0) * dpr)
      };
    }
    syncOrientation();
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

  function findHit(pt, isTouch) {
    const hits = renderer.ui.hits;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (pt.x >= h.x && pt.x < h.x + h.w && pt.y >= h.y && pt.y < h.y + h.h) {
        return h;
      }
    }
    if (!isTouch) return null;
    // Coarse-pointer comfort padding (±6 logical px) for small interactive controls
    const pad = 6;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (!h.enabled || h.isBackdrop) continue;
      if (pt.x >= h.x - pad && pt.x < h.x + h.w + pad && pt.y >= h.y - pad && pt.y < h.y + h.h + pad) {
        return h;
      }
    }
    return null;
  }

  function computeDropTarget(kind, fromIdx, px) {
    if (kind === 'joker') {
      const n = game.jokers.length;
      if (n < 2) return { toIndex: fromIdx, showMarker: false, markerX: 0, markerY: L.JOKER_BAR.y + 20, markerH: L.JOKER_H };
      const totalSlots = Math.max(5, n);
      const slots = [];
      for (let i = 0; i < n; i++) slots.push(L.jokerSlotPos(i, totalSlots));
      const clampedX = Math.max(L.JOKER_BAR.x, Math.min(L.JOKER_BAR.x + L.JOKER_BAR.w, px));
      let rawPos = 0;
      while (rawPos < n && clampedX > slots[rawPos].cx) rawPos++;
      if (rawPos === fromIdx || rawPos === fromIdx + 1) {
        return { toIndex: fromIdx, showMarker: false, markerX: 0, markerY: slots[0].y, markerH: L.JOKER_H };
      }
      const toIndex = rawPos < fromIdx ? rawPos : rawPos - 1;
      let markerX;
      if (rawPos === 0) markerX = slots[0].x - 6;
      else if (rawPos === n) markerX = slots[n - 1].x + slots[n - 1].w + 6;
      else markerX = (slots[rawPos - 1].x + slots[rawPos - 1].w + slots[rawPos].x) / 2;
      return { toIndex, showMarker: true, markerX, markerY: slots[0].y - 2, markerH: L.JOKER_H + 4 };
    }

    // Hand (play or pack)
    const isPackHand = game.state === 'pack' && game.packState;
    const cards = isPackHand ? game.packState.hand : game.hand;
    const n = cards ? cards.length : 0;
    const packCompact = !!(isPackHand && L.isPortrait && L.isPortrait() && game.packState.options && game.packState.options.length >= 4);
    const baseMarkerY = packCompact ? 714 : L.HAND_AREA.y - 8;
    if (n < 2) return { toIndex: fromIdx, showMarker: false, markerX: 0, markerY: baseMarkerY, markerH: L.CARD_H };
    const positions = [];
    for (let i = 0; i < n; i++) positions.push(L.handCardLayout(i, n, false, { packCompact }));
    const clampedX = Math.max(L.HAND_AREA.x - 12, Math.min(L.HAND_AREA.x + L.HAND_AREA.w + 12, px));
    let rawPos = 0;
    while (rawPos < n && clampedX > positions[rawPos].cx) rawPos++;
    if (rawPos === fromIdx || rawPos === fromIdx + 1) {
      return { toIndex: fromIdx, showMarker: false, markerX: 0, markerY: baseMarkerY, markerH: L.CARD_H };
    }
    const toIndex = rawPos < fromIdx ? rawPos : rawPos - 1;
    let markerX;
    if (rawPos === 0) markerX = positions[0].tx - 7;
    else if (rawPos === n) markerX = positions[n - 1].tx + L.CARD_W + 7;
    else markerX = (positions[rawPos - 1].cx + positions[rawPos].cx) / 2;
    return { toIndex, showMarker: true, markerX, markerY: baseMarkerY, markerH: L.CARD_H + 20 };
  }

  // Single-pointer state machine (click / drag / touch long-press preview)
  let activePointerId = null;
  let pending = null; // { pointerId, pointerType, startX, startY, hit, longPressTimer, longPressed }

  function clearLongPress() {
    if (pending && pending.longPressTimer) {
      clearTimeout(pending.longPressTimer);
      pending.longPressTimer = null;
    }
  }

  function cancelDrag(releaseCapture) {
    const drag = renderer.ui.drag;
    if (drag && releaseCapture) {
      try {
        if (canvas.hasPointerCapture && canvas.hasPointerCapture(drag.pointerId)) {
          canvas.releasePointerCapture(drag.pointerId);
        }
      } catch (e) {}
    }
    renderer.ui.drag = null;
    renderer.ui.mouseDown = false;
    clearLongPress();
    pending = null;
    activePointerId = null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    PJ.AUDIO.unlock();

    // Right click clears hand selection (desktop convenience)
    if (e.button === 2) {
      e.preventDefault();
      if (renderer.ui.drag) {
        cancelDrag(true);
        return;
      }
      game.api.clearSelection();
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Follow one pointer only — ignore accidental second touches
    if (activePointerId !== null && activePointerId !== e.pointerId) return;

    const isTouch = e.pointerType !== 'mouse';
    renderer.ui.isTouch = isTouch;
    renderer.ui.touchTooltip = null;

    const pt = toLogical(e.clientX, e.clientY);
    renderer.ui.mx = pt.x;
    renderer.ui.my = pt.y;
    renderer.ui.mouseDown = true;

    const hit = findHit(pt, isTouch);
    activePointerId = e.pointerId;
    pending = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      isTouch,
      startX: pt.x,
      startY: pt.y,
      hit,
      longPressTimer: null,
      longPressed: false
    };

    // Long-press preview tooltip on touch/pen (prevents accidental buy/play while inspecting)
    if (isTouch && hit && hit.tooltip) {
      const tipSnapshot = hit.tooltip;
      pending.longPressTimer = setTimeout(() => {
        if (!pending || pending.pointerId !== e.pointerId || renderer.ui.drag) return;
        pending.longPressed = true;
        renderer.ui.touchTooltip = { x: pending.startX, y: pending.startY, tooltip: tipSnapshot };
        if (PJ.AUDIO && PJ.AUDIO.dragTick) PJ.AUDIO.dragTick();
      }, 380);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = toLogical(e.clientX, e.clientY);

    // Passive mouse hover when no pointer is pressed
    if (activePointerId === null) {
      if (e.pointerType === 'mouse') {
        renderer.ui.isTouch = false;
        renderer.ui.mx = pt.x;
        renderer.ui.my = pt.y;
      }
      return;
    }

    // Ignore events from secondary pointers
    if (e.pointerId !== activePointerId) return;

    renderer.ui.mx = pt.x;
    renderer.ui.my = pt.y;

    if (renderer.ui.drag) {
      const drag = renderer.ui.drag;
      const vx = pt.x - (drag.lastPx !== undefined ? drag.lastPx : pt.x);
      drag.lastPx = pt.x;
      drag.tilt = Math.max(-0.24, Math.min(0.24, (drag.tilt || 0) * 0.55 + vx * 0.016));
      drag.x = pt.x - drag.offsetX;
      drag.y = pt.y - drag.offsetY;
      const prevDrop = drag.dropIndex;
      const target = computeDropTarget(drag.kind, drag.index, pt.x);
      drag.dropIndex = target.toIndex;
      drag.showMarker = target.showMarker;
      drag.markerX = target.markerX;
      drag.markerY = target.markerY;
      drag.markerH = target.markerH;
      if (drag.dropIndex !== prevDrop && PJ.AUDIO && PJ.AUDIO.dragTick) {
        PJ.AUDIO.dragTick();
      }
      return;
    }

    if (!pending) return;
    const dx = pt.x - pending.startX;
    const dy = pt.y - pending.startY;
    const dist = Math.hypot(dx, dy);
    const thresh = pending.isTouch ? 10 : 8;

    if (dist >= thresh) {
      clearLongPress();
      if (pending.longPressed) {
        renderer.ui.touchTooltip = null;
        return;
      }
      const h = pending.hit;
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay || game.showRunSetup || game.showCollection;
      if (h && h.enabled && h.dragKind && !modalOpen && game.phase !== 'busy') {
        const count =
          h.dragKind === 'joker'
            ? game.jokers.length
            : (game.state === 'pack' && game.packState ? game.packState.hand.length : game.hand.length);
        if (count >= 2) {
          // Close floating action bars cleanly on drag start
          game.selectedJokerIdx = -1;
          game.selectedConsumableIdx = -1;
          const offsetX = pending.startX - h.x;
          const offsetY = pending.startY - h.y;
          const target = computeDropTarget(h.dragKind, h.dragIndex, pt.x);
          renderer.ui.drag = {
            kind: h.dragKind,
            index: h.dragIndex,
            pointerId: e.pointerId,
            x: pt.x - offsetX,
            y: pt.y - offsetY,
            lastPx: pt.x,
            tilt: 0,
            offsetX,
            offsetY,
            dropIndex: target.toIndex,
            showMarker: target.showMarker,
            markerX: target.markerX,
            markerY: target.markerY,
            markerH: target.markerH
          };
          try {
            if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
          } catch (err) {}
          if (PJ.AUDIO && PJ.AUDIO.dragTick) PJ.AUDIO.dragTick();
        }
      }
    }
  });

  function handlePointerEnd(e, cancelled) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;

    const drag = renderer.ui.drag;
    const p = pending;
    clearLongPress();
    renderer.ui.mouseDown = false;
    renderer.ui.touchTooltip = null;

    if (drag) {
      try {
        if (canvas.hasPointerCapture && canvas.hasPointerCapture(drag.pointerId)) {
          canvas.releasePointerCapture(drag.pointerId);
        }
      } catch (err) {}
      if (!cancelled && drag.dropIndex !== drag.index) {
        if (drag.kind === 'joker') {
          game.api.reorderOwnedJoker(drag.index, drag.dropIndex);
        } else if (drag.kind === 'hand') {
          game.api.reorderHandCard(drag.index, drag.dropIndex);
        }
      }
      renderer.ui.drag = null;
      pending = null;
      activePointerId = null;
      return;
    }

    pending = null;
    activePointerId = null;

    if (cancelled || !p || p.longPressed) return;

    // Trigger normal click if pointer released close to start or still over same hit
    const pt = toLogical(e.clientX, e.clientY);
    const dist = Math.hypot(pt.x - p.startX, pt.y - p.startY);
    const maxClickDrift = p.isTouch ? 18 : 14;
    if (p.hit && p.hit.enabled && dist <= maxClickDrift) {
      if (p.isTouch && p.hit.tapPreview && p.hit.tooltip) {
        renderer.ui.touchTooltip = { x: pt.x, y: pt.y, tooltip: p.hit.tooltip, pinned: true };
        if (PJ.AUDIO && PJ.AUDIO.select) PJ.AUDIO.select(true);
      } else if (typeof p.hit.onClick === 'function') {
        p.hit.onClick();
      }
    }
    if (p.isTouch) {
      // Clear phantom hover on touch devices after tap completes
      renderer.ui.mx = -1;
      renderer.ui.my = -1;
    }
  }

  canvas.addEventListener('pointerup', (e) => handlePointerEnd(e, false));
  canvas.addEventListener('pointercancel', (e) => handlePointerEnd(e, true));
  canvas.addEventListener('lostpointercapture', (e) => {
    if (renderer.ui.drag && renderer.ui.drag.pointerId === e.pointerId) {
      cancelDrag(false);
    }
  });

  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !renderer.ui.drag) {
      renderer.ui.mx = -1;
      renderer.ui.my = -1;
      renderer.ui.mouseDown = false;
      canvas.style.cursor = 'default';
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (seedDialog && seedDialog.open) return;
    PJ.AUDIO.unlock();
    const key = e.key.toLowerCase();

    if (e.key === 'Escape') {
      if (renderer.ui.drag) {
        cancelDrag(true);
        if (PJ.AUDIO) PJ.AUDIO.select(false);
        return;
      }
      if (renderer.ui.touchTooltip) {
        renderer.ui.touchTooltip = null;
        return;
      }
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
    if (game.showMenu || game.showHandTable || game.showDeckOverlay || game.showRunSetup || game.showCollection) {
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      game.api.skipScoring();
      return;
    }
    if (key === 'enter') {
      if (game.state === 'title') {
        if (game.api.hasSavedRun()) game.api.resumeSavedRun();
        else game.api.openRunSetup(true);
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
    if (PJ.AUDIO && typeof PJ.AUDIO.setPageHidden === 'function') {
      PJ.AUDIO.setPageHidden(document.hidden);
    }
    if (document.hidden) {
      pausedByHidden = true;
      if (renderer.ui.drag) cancelDrag(true);
    } else {
      pausedByHidden = false;
      lastTs = performance.now();
    }
  });

  function frame(ts) {
    syncOrientation();
    if (!pausedByHidden) {
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      game.api.update(rawDt, rawDt);
    }

    layoutInfo = renderer.render(game, screenCtx, canvas.width, canvas.height, safeInsets);
    const nextCursor = renderer.ui.drag ? 'grabbing' : renderer.ui.cursor || 'default';
    if (canvas.style.cursor !== nextCursor) {
      canvas.style.cursor = nextCursor;
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
