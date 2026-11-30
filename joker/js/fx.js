(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  // 5-layer sprite-sheet FX player for pixelfx sheets:
  // layers: 'under' | 'sidebar' | 'cards-under' | 'cards-over' | 'over'
  // Supports additive blend ('lighter'), looping effects with tag-based stop, fade-out, rotation, and flip.
  const VALID_LAYERS = new Set(['under', 'sidebar', 'cards-under', 'cards-over', 'over']);
  const images = {};

  function load() {
    if (typeof Image === 'undefined' || !PJ.FX_DATA) return;
    Object.keys(PJ.FX_DATA).forEach((name) => {
      if (images[name]) return;
      const img = new Image();
      img.decoding = 'async';
      img.src = PJ.FX_DATA[name].src;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
      images[name] = img;
    });
  }

  // opts: { scale, scaleX, scaleY, rate, layer, from, to, delay, alpha, blend, loop, tag, rotation, flipX, fadeOut }
  function spawn(game, name, x, y, opts) {
    const def = PJ.FX_DATA && PJ.FX_DATA[name];
    if (!def || !game || !game.fx) return null;
    const o = opts || {};
    const layer = VALID_LAYERS.has(o.layer) ? o.layer : 'over';
    const from = Math.max(0, o.from || 0);
    const to = o.to !== undefined ? Math.min(o.to, def.frames - 1) : def.frames - 1;
    const baseScale = o.scale !== undefined ? o.scale : 0.75;

    // Prevent runaway FX pileup at high speeds (x4/x8)
    if (game.fx.length >= 64) {
      const idx = game.fx.findIndex((f) => !f.loop);
      if (idx >= 0) game.fx.splice(idx, 1);
    }

    const item = {
      name,
      x,
      y,
      t: -(o.delay || 0),
      scaleX: o.scaleX !== undefined ? o.scaleX : baseScale,
      scaleY: o.scaleY !== undefined ? o.scaleY : baseScale,
      rate: o.rate || 1,
      layer,
      from,
      to: Math.max(from, to),
      alpha: o.alpha !== undefined ? o.alpha : 1,
      blend: o.blend || null,
      loop: !!o.loop,
      tag: o.tag || null,
      rotation: o.rotation || 0,
      flipX: !!o.flipX,
      fadeOut: o.fadeOut !== undefined ? o.fadeOut : 0.15,
      stopping: false,
      stopT: 0,
      stopDur: 0.25
    };
    game.fx.push(item);
    return item;
  }

  function stopTag(game, tag, immediate) {
    if (!game || !game.fx || !tag) return;
    for (let i = game.fx.length - 1; i >= 0; i--) {
      const f = game.fx[i];
      if (f.tag !== tag) continue;
      if (immediate) {
        game.fx.splice(i, 1);
      } else if (!f.stopping) {
        f.stopping = true;
        f.stopT = 0;
      }
    }
  }

  function update(game, gdt, realDt) {
    if (!game || !game.fx) return;
    const rdt = realDt !== undefined ? realDt : gdt;
    for (let i = game.fx.length - 1; i >= 0; i--) {
      const f = game.fx[i];
      // Looping atmospheric FX (e.g. onfire flames) advance smoothly on real time so x8 doesn't strobe
      const stepDt = f.loop ? rdt : gdt;
      f.t += stepDt * f.rate;

      if (f.stopping) {
        f.stopT += rdt;
        if (f.stopT >= f.stopDur) {
          game.fx.splice(i, 1);
          continue;
        }
      }

      if (f.t < 0) continue;
      const def = PJ.FX_DATA[f.name];
      if (!def) {
        game.fx.splice(i, 1);
        continue;
      }

      const span = Math.max(1, f.to - f.from + 1);
      const rawIdx = Math.floor(f.t * def.fps);
      if (f.loop) {
        f.frameIdx = f.from + (rawIdx % span);
      } else {
        const idx = f.from + rawIdx;
        if (idx > f.to) {
          game.fx.splice(i, 1);
        } else {
          f.frameIdx = idx;
        }
      }
    }
  }

  function draw(ctx, game, layer) {
    if (!game || !game.fx || game.fx.length === 0) return;
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;

    for (let i = 0; i < game.fx.length; i++) {
      const f = game.fx[i];
      if (f.layer !== layer || f.t < 0) continue;
      const img = images[f.name];
      if (!img || !img.complete || img.naturalWidth === 0) continue;
      const def = PJ.FX_DATA[f.name];
      const idx = f.frameIdx !== undefined ? f.frameIdx : Math.min(f.to, f.from + Math.floor(f.t * def.fps));
      const sx = (idx % def.cols) * def.fw;
      const sy = Math.floor(idx / def.cols) * def.fh;
      const dw = def.fw * f.scaleX;
      const dh = def.fh * f.scaleY;

      let alpha = f.alpha;
      if (f.stopping) {
        alpha *= Math.max(0, 1 - f.stopT / f.stopDur);
      } else if (!f.loop && f.fadeOut > 0) {
        const totalDur = Math.max(0.05, (f.to - f.from + 1) / (def.fps * f.rate));
        const rem = totalDur - f.t;
        if (rem < f.fadeOut) {
          alpha *= Math.max(0, rem / f.fadeOut);
        }
      }
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);
      if (f.blend) ctx.globalCompositeOperation = f.blend;

      if (f.rotation || f.flipX) {
        ctx.translate(f.x, f.y);
        if (f.rotation) ctx.rotate(f.rotation);
        if (f.flipX) ctx.scale(-1, 1);
        ctx.drawImage(img, sx, sy, def.fw, def.fh, -def.px * f.scaleX, -def.py * f.scaleY, dw, dh);
      } else {
        const dx = f.x - def.px * f.scaleX;
        const dy = f.y - def.py * f.scaleY;
        ctx.drawImage(img, sx, sy, def.fw, def.fh, dx, dy, dw, dh);
      }
      ctx.restore();
    }

    ctx.imageSmoothingEnabled = prevSmooth;
  }

  PJ.FX = {
    VALID_LAYERS,
    load,
    spawn,
    stopTag,
    update,
    draw
  };
})();
