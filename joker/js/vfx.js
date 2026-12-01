(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const MAX_PARTICLES = 180;
  // WCAG 2.3.1: strictly <= 3 flashes per second (min 350ms interval between screen flashes)
  const MIN_FLASH_INTERVAL = 0.35;

  // 4x4 Bayer ordered dithering matrix normalized to [-0.5, 0.5]
  const BAYER4 = [
    [0,  8,  2, 10],
    [12, 4, 14,  6],
    [3, 11,  1,  9],
    [15, 7, 13,  5]
  ].map((row) => row.map((v) => v / 16 - 0.5));

  // Precomputed sine lookup table for fast pixel swirl felt background
  const SIN_N = 256;
  const SIN_LUT = new Float32Array(SIN_N);
  for (let i = 0; i < SIN_N; i++) {
    SIN_LUT[i] = Math.sin((i / SIN_N) * Math.PI * 2);
  }
  function fastSin(x) {
    const idx = Math.floor(x * (SIN_N / (Math.PI * 2))) & (SIN_N - 1);
    return SIN_LUT[idx];
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  const THEMES = {
    title:    ['#1d0d24', '#3b1530', '#100718'],
    play:     ['#0b2421', '#15423a', '#071715'],
    blindSelect: ['#0e2528', '#194044', '#08171a'],
    boss:     ['#280d18', '#4d1629', '#14060c'],
    shop:     ['#111c36', '#21335c', '#091022'],
    cashout:  ['#221c0d', '#423415', '#120e06'],
    victory:  ['#241b0b', '#4d3812', '#120d05'],
    gameover: ['#171419', '#2b1c22', '#0b090c']
  };

  function createVFX() {
    const base = THEMES.title.map(hexToRgb);
    const vfx = {
      particles: [],
      flyCards: [],
      shakeAmp: 0,
      shakeDur: 0,
      shakeT: 0,
      shakeX: 0,
      shakeY: 0,
      hitstopT: 0,
      hitstopCooldown: 0,
      flashColor: '#ffffff',
      flashAlpha: 0,
      flashDur: 0.16,
      flashT: 0,
      flashCooldown: 0,
      flashLog: [], // timestamps for testability & strict WCAG 2.3.1 enforcement
      clock: 0,
      // Elastic HUD bump impulses (0..1)
      bumps: {
        chips: 0,
        mult: 0,
        total: 0,
        money: 0,
        hands: 0,
        discards: 0,
        scoreBar: 0
      },
      // Scene transition fade/slide
      transitionT: 0,
      transitionDur: 0.22,
      // On-fire intensity (0..1)
      onFire: false,
      onFireLevel: 0,
      // Swirl felt background state
      swirlCanvas: null,
      swirlCtx: null,
      swirlImg: null,
      swirlTimer: 0,
      swirlPhase: 0.8,
      swirlDirty: true,
      curColors: [base[0].slice(), base[1].slice(), base[2].slice()],
      targetColors: [base[0].slice(), base[1].slice(), base[2].slice()],
      lastThemeKey: 'title'
    };

    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 192;
      c.height = 108;
      vfx.swirlCanvas = c;
      vfx.swirlCtx = c.getContext('2d');
      vfx.swirlImg = vfx.swirlCtx.createImageData(c.width, c.height);
    }

    return vfx;
  }

  function syncSwirlOrientation(vfx, isPortrait) {
    if (!vfx || !vfx.swirlCanvas || !vfx.swirlCtx) return;
    const tw = isPortrait ? 108 : 192;
    const th = isPortrait ? 192 : 108;
    if (vfx.swirlCanvas.width !== tw || vfx.swirlCanvas.height !== th) {
      vfx.swirlCanvas.width = tw;
      vfx.swirlCanvas.height = th;
      vfx.swirlImg = vfx.swirlCtx.createImageData(tw, th);
      vfx.swirlDirty = true;
    }
  }

  function resolveTheme(game) {
    if (!game) return { key: 'title', cols: THEMES.title };
    if (game.state === 'play' && game.blindIdx === 2) {
      const boss = game.api && game.api.activeBoss ? game.api.activeBoss() : null;
      const emb = boss && PJ.ART && PJ.ART.BLIND_EMBLEMS[boss.id];
      if (emb && emb.themeTint) {
        return { key: 'boss_' + boss.id, cols: emb.themeTint };
      }
      return { key: 'boss', cols: THEMES.boss };
    }
    const cols = THEMES[game.state] || THEMES.play;
    return { key: game.state, cols };
  }

  function pushParticle(vfx, p) {
    if (!vfx) return;
    if (vfx.particles.length >= MAX_PARTICLES) {
      vfx.particles.shift();
    }
    vfx.particles.push(p);
  }

  function burstChips(vfx, x, y, intensity) {
    const count = Math.min(18, Math.round(7 + (intensity || 1) * 4));
    const cols = ['#38bdf8', '#7dd3fc', '#e0f2fe', '#2563eb'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 48 + Math.random() * 95;
      pushParticle(vfx, {
        kind: 'pixel',
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        ax: 0,
        ay: 170,
        size: Math.random() < 0.4 ? 4 : 3,
        color: cols[i % cols.length],
        life: 0.36 + Math.random() * 0.24,
        maxLife: 0.6
      });
    }
  }

  function burstMult(vfx, x, y, isXMult) {
    const count = isXMult ? 22 : 11;
    const cols = isXMult
      ? ['#ff4d6d', '#ffd166', '#ffffff', '#ef233c']
      : ['#fb7185', '#fda4af', '#f43f5e', '#ffd166'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = (isXMult ? 70 : 50) + Math.random() * (isXMult ? 120 : 75);
      pushParticle(vfx, {
        kind: i % 3 === 0 ? 'star' : 'pixel',
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 18,
        ax: 0,
        ay: 140,
        size: isXMult ? 4 : 3,
        color: cols[i % cols.length],
        life: 0.42 + Math.random() * 0.28,
        maxLife: 0.7
      });
    }
    if (isXMult) {
      pushParticle(vfx, {
        kind: 'ring',
        x,
        y,
        r: 10,
        maxR: 62,
        color: '#ff4d6d',
        color2: '#ffd166',
        life: 0.34,
        maxLife: 0.34
      });
    }
  }

  function starDust(vfx, x, y) {
    const cols = ['#ffd166', '#38bdf8', '#e0f2fe', '#a855f7'];
    for (let i = 0; i < 20; i++) {
      const ang = (Math.PI * 2 * i) / 20;
      const spd = 45 + Math.random() * 90;
      pushParticle(vfx, {
        kind: i % 2 === 0 ? 'star' : 'pixel',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 12,
        ax: 0,
        ay: 60,
        size: 4,
        color: cols[i % cols.length],
        life: 0.5 + Math.random() * 0.3,
        maxLife: 0.8
      });
    }
    pushParticle(vfx, {
      kind: 'ring',
      x,
      y,
      r: 8,
      maxR: 54,
      color: '#38bdf8',
      color2: '#ffd166',
      life: 0.38,
      maxLife: 0.38
    });
  }

  function discardShreds(vfx, x, y, suitColor) {
    const cols = ['#faf5eb', '#d4cab8', suitColor || '#e63946'];
    for (let i = 0; i < 8; i++) {
      pushParticle(vfx, {
        kind: 'pixel',
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 36,
        vx: (Math.random() - 0.5) * 90,
        vy: -30 - Math.random() * 65,
        ax: 0,
        ay: 210,
        size: 3 + (i % 2),
        color: cols[i % cols.length],
        life: 0.32 + Math.random() * 0.22,
        maxLife: 0.54
      });
    }
  }

  function flyCoins(vfx, fromX, fromY, toX, toY, count) {
    const n = Math.min(14, Math.max(3, count || 6));
    for (let i = 0; i < n; i++) {
      const delay = i * 0.045;
      const midX = (fromX + toX) * 0.5 + (Math.random() - 0.5) * 90;
      const midY = Math.min(fromY, toY) - 45 - Math.random() * 55;
      pushParticle(vfx, {
        kind: 'coin',
        fromX: fromX + (Math.random() - 0.5) * 28,
        fromY: fromY + (Math.random() - 0.5) * 18,
        ctrlX: midX,
        ctrlY: midY,
        toX,
        toY,
        x: fromX,
        y: fromY,
        t: -delay,
        dur: 0.42 + Math.random() * 0.14,
        life: 0.8 + delay,
        maxLife: 0.8 + delay,
        size: 6
      });
    }
  }

  function addFlyCard(vfx, jokerId, fromX, fromY, toX, toY) {
    if (!vfx) return;
    vfx.flyCards.push({
      jokerId,
      fromX,
      fromY,
      toX,
      toY,
      t: 0,
      dur: 0.32
    });
  }

  function shake(vfx, amp, dur, reducedMotion) {
    if (!vfx || reducedMotion) return;
    if (amp >= vfx.shakeAmp || vfx.shakeT >= vfx.shakeDur) {
      vfx.shakeAmp = Math.min(10, amp);
      vfx.shakeDur = dur || 0.22;
      vfx.shakeT = 0;
    }
  }

  function hitstop(vfx, dur, reducedMotion) {
    if (!vfx || reducedMotion) return;
    if (vfx.hitstopCooldown > 0) return;
    vfx.hitstopT = Math.min(0.05, dur || 0.032);
    vfx.hitstopCooldown = 0.12;
  }

  function flash(vfx, color, alpha, dur, reducedMotion) {
    if (!vfx || reducedMotion) return false;
    // Strict WCAG 2.3.1 rate limit: never exceed 3 flashes per second (min 350ms gap)
    if (vfx.flashCooldown > 0) return false;
    const now = vfx.clock;
    vfx.flashLog = vfx.flashLog.filter((ts) => now - ts < 1.0);
    if (vfx.flashLog.length >= 3) return false;

    vfx.flashLog.push(now);
    vfx.flashColor = color || '#ffffff';
    vfx.flashAlpha = Math.min(0.32, alpha || 0.2);
    vfx.flashDur = dur || 0.16;
    vfx.flashT = 0;
    vfx.flashCooldown = MIN_FLASH_INTERVAL;
    return true;
  }

  function bump(vfx, key, power) {
    if (!vfx || !vfx.bumps || vfx.bumps[key] === undefined) return;
    vfx.bumps[key] = Math.min(1.4, Math.max(vfx.bumps[key], power || 1));
  }

  function triggerTransition(vfx) {
    if (!vfx) return;
    vfx.transitionT = vfx.transitionDur;
  }

  function renderSwirlFrame(vfx) {
    if (!vfx.swirlCanvas || !vfx.swirlImg) return;
    const w = vfx.swirlCanvas.width;
    const h = vfx.swirlCanvas.height;
    const data = vfx.swirlImg.data;
    const t = vfx.swirlPhase;
    const c0 = vfx.curColors[0];
    const c1 = vfx.curColors[1];
    const c2 = vfx.curColors[2];
    const fire = vfx.onFireLevel;

    // 5-band smooth velvet swirl with subtle 4x4 Bayer pixel dithering
    const cx = w * 0.56;
    const cy = h * 0.5;
    let p = 0;
    for (let y = 0; y < h; y++) {
      const dy = (y - cy) * 0.035;
      const bayerRow = BAYER4[y & 3];
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) * 0.028;
        const dist = Math.sqrt(dx * dx + dy * dy);
        // Domain-warped gentle vortex
        const wx = dx + 0.55 * fastSin(dy * 2.1 + t * 0.55) + 0.25 * fastSin(dist * 2.6 - t * 0.7);
        const wy = dy + 0.55 * fastSin(dx * 1.9 - t * 0.45);
        const wave =
          0.5 +
          0.32 * fastSin(wx * 2.2 + wy * 1.8 + t * 0.4) +
          0.18 * fastSin(dist * 3.1 - t * 0.6 + wx * 1.5);

        // Quantize to 5 velvet pixel bands with ordered Bayer dithering
        const dithered = wave + bayerRow[x & 3] * 0.16;
        const band = Math.max(0, Math.min(4, Math.floor(dithered * 5)));
        const k = band / 4; // 0..1

        let r, g, b;
        if (k < 0.5) {
          const u = k * 2;
          r = c2[0] + (c0[0] - c2[0]) * u;
          g = c2[1] + (c0[1] - c2[1]) * u;
          b = c2[2] + (c0[2] - c2[2]) * u;
        } else {
          const u = (k - 0.5) * 2;
          r = c0[0] + (c1[0] - c0[0]) * u;
          g = c0[1] + (c1[1] - c0[1]) * u;
          b = c0[2] + (c1[2] - c0[2]) * u;
        }

        // Warm outer edge ember glow when onFire
        if (fire > 0.01) {
          const edge = Math.min(1, Math.max(0, (dist - 0.85) * 0.75)) * fire;
          r += (245 - r) * edge * 0.42;
          g += (115 - g) * edge * 0.25;
          b *= 1 - edge * 0.3;
        }

        data[p++] = r | 0;
        data[p++] = g | 0;
        data[p++] = b | 0;
        data[p++] = 255;
      }
    }
    vfx.swirlCtx.putImageData(vfx.swirlImg, 0, 0);
    vfx.swirlDirty = false;
  }

  function update(vfx, game, gdt, realDt) {
    if (!vfx) return false;
    const reduced = !!(game && game.settings && game.settings.reducedMotion);
    vfx.clock += realDt;

    if (vfx.flashCooldown > 0) vfx.flashCooldown = Math.max(0, vfx.flashCooldown - realDt);
    if (vfx.hitstopCooldown > 0) vfx.hitstopCooldown = Math.max(0, vfx.hitstopCooldown - realDt);

    // Hitstop pauses gameplay update briefly while keeping camera shake alive
    let frozen = false;
    if (vfx.hitstopT > 0) {
      vfx.hitstopT = Math.max(0, vfx.hitstopT - realDt);
      frozen = true;
    }

    // Camera shake
    if (vfx.shakeT < vfx.shakeDur && vfx.shakeAmp > 0 && !reduced) {
      vfx.shakeT += realDt;
      const p = 1 - Math.min(1, vfx.shakeT / vfx.shakeDur);
      const amp = vfx.shakeAmp * p * p;
      vfx.shakeX = Math.round((Math.random() * 2 - 1) * amp);
      vfx.shakeY = Math.round((Math.random() * 2 - 1) * amp);
    } else {
      vfx.shakeX = 0;
      vfx.shakeY = 0;
      vfx.shakeAmp = 0;
    }

    // Screen flash decay
    if (vfx.flashAlpha > 0) {
      vfx.flashT += realDt;
      if (vfx.flashT >= vfx.flashDur) vfx.flashAlpha = 0;
    }

    // Scene transition decay
    if (vfx.transitionT > 0) {
      vfx.transitionT = Math.max(0, vfx.transitionT - realDt);
    }

    // HUD bumps exponential decay
    const bKeys = Object.keys(vfx.bumps);
    const decay = Math.min(1, realDt * 9);
    for (let i = 0; i < bKeys.length; i++) {
      const k = bKeys[i];
      if (vfx.bumps[k] > 0.002) vfx.bumps[k] *= 1 - decay;
      else vfx.bumps[k] = 0;
    }

    // On-fire intensity smoothing
    const targetFire = vfx.onFire ? 1 : 0;
    vfx.onFireLevel += (targetFire - vfx.onFireLevel) * Math.min(1, realDt * 4.5);

    // Smooth theme palette interpolation
    const theme = resolveTheme(game);
    if (theme.key !== vfx.lastThemeKey) {
      vfx.lastThemeKey = theme.key;
      vfx.targetColors = theme.cols.map(hexToRgb);
      vfx.swirlDirty = true;
    }
    let paletteMoving = false;
    const lerpK = Math.min(1, realDt * 3.5);
    for (let i = 0; i < 3; i++) {
      for (let c = 0; c < 3; c++) {
        const diff = vfx.targetColors[i][c] - vfx.curColors[i][c];
        if (Math.abs(diff) > 0.4) {
          vfx.curColors[i][c] += diff * lerpK;
          paletteMoving = true;
        } else {
          vfx.curColors[i][c] = vfx.targetColors[i][c];
        }
      }
    }

    // Update swirl buffer at 24fps (or only when theme/fire changes under reduced motion)
    if (!reduced) {
      vfx.swirlPhase += realDt * (vfx.onFire ? 1.15 : 0.48);
      vfx.swirlTimer += realDt;
      if (vfx.swirlTimer >= 1 / 24 || vfx.swirlDirty) {
        vfx.swirlTimer = 0;
        renderSwirlFrame(vfx);
      }
    } else if (vfx.swirlDirty || paletteMoving || Math.abs(targetFire - vfx.onFireLevel) > 0.02) {
      renderSwirlFrame(vfx);
    }

    // Ambient sparks on fire
    if (vfx.onFire && !reduced && Math.random() < realDt * 18) {
      const PS = PJ.LAYOUT && PJ.LAYOUT.PLAYED_STAGE;
      const leftX = PS ? PS.x + 8 : 248;
      const rightX = PS ? PS.x + PS.w - 8 : 936;
      const baseY = PS ? PS.y + PS.h - 20 : 280;
      const side = Math.random() < 0.5 ? leftX : rightX;
      pushParticle(vfx, {
        kind: 'pixel',
        x: side + (Math.random() - 0.5) * 32,
        y: baseY + Math.random() * 60,
        vx: (Math.random() - 0.5) * 28,
        vy: -55 - Math.random() * 60,
        ax: 0,
        ay: -15,
        size: Math.random() < 0.5 ? 3 : 2,
        color: Math.random() < 0.5 ? '#ffd166' : '#f97316',
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8
      });
    }

    // Update procedural particles
    const pdt = Math.min(0.05, realDt * Math.min(2.5, game ? Math.sqrt(game.speed) : 1));
    for (let i = vfx.particles.length - 1; i >= 0; i--) {
      const p = vfx.particles[i];
      if (p.kind === 'coin') {
        p.t += realDt;
        if (p.t < 0) continue;
        const u = Math.min(1, p.t / p.dur);
        const inv = 1 - u;
        p.x = inv * inv * p.fromX + 2 * inv * u * p.ctrlX + u * u * p.toX;
        p.y = inv * inv * p.fromY + 2 * inv * u * p.ctrlY + u * u * p.toY;
        if (u >= 1) {
          bump(vfx, 'money', 0.85);
          if (PJ.AUDIO && PJ.AUDIO.coin) PJ.AUDIO.coin();
          vfx.particles.splice(i, 1);
        }
        continue;
      }

      p.life -= pdt;
      if (p.life <= 0) {
        vfx.particles.splice(i, 1);
        continue;
      }

      if (p.kind === 'ring') {
        const u = 1 - p.life / p.maxLife;
        p.r = 8 + (p.maxR - 8) * (1 - Math.pow(1 - u, 3));
      } else {
        p.vx += (p.ax || 0) * pdt;
        p.vy += (p.ay || 0) * pdt;
        p.x += p.vx * pdt;
        p.y += p.vy * pdt;
      }
    }

    // Update flying shop cards
    for (let i = vfx.flyCards.length - 1; i >= 0; i--) {
      const fc = vfx.flyCards[i];
      fc.t += realDt;
      if (fc.t >= fc.dur) {
        vfx.flyCards.splice(i, 1);
      }
    }

    return frozen;
  }

  function drawFullViewportBackground(ctx, vfx, viewW, viewH) {
    if (vfx && vfx.swirlCanvas) {
      if (vfx.swirlDirty) renderSwirlFrame(vfx);
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(vfx.swirlCanvas, 0, 0, viewW, viewH);
      ctx.imageSmoothingEnabled = prev;
    } else {
      ctx.fillStyle = '#0e2824';
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // Soft full-viewport vignette for deep indie tabletop framing
    const grad = ctx.createRadialGradient(
      viewW * 0.54,
      viewH * 0.5,
      Math.min(viewW, viewH) * 0.25,
      viewW * 0.5,
      viewH * 0.5,
      Math.max(viewW, viewH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(5, 8, 14, 0.58)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  function drawParticles(ctx, vfx) {
    if (!vfx) return;
    for (let i = 0; i < vfx.particles.length; i++) {
      const p = vfx.particles[i];
      if (p.kind === 'coin') {
        if (p.t < 0) continue;
        const ix = Math.round(p.x);
        const iy = Math.round(p.y);
        ctx.fillStyle = '#090c12';
        ctx.fillRect(ix - 4, iy - 4, 8, 8);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(ix - 3, iy - 3, 6, 6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(ix - 2, iy - 2, 3, 3);
        continue;
      }

      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.kind === 'ring') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, Math.round(4 * alpha));
        ctx.beginPath();
        ctx.arc(Math.round(p.x), Math.round(p.y), Math.round(p.r), 0, Math.PI * 2);
        ctx.stroke();
        if (p.color2) {
          ctx.strokeStyle = p.color2;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(Math.round(p.x), Math.round(p.y), Math.round(p.r * 0.72), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (p.kind === 'star') {
        ctx.globalCompositeOperation = 'lighter';
        const ix = Math.round(p.x);
        const iy = Math.round(p.y);
        const s = p.size || 4;
        ctx.fillStyle = p.color;
        ctx.fillRect(ix - s, iy - 1, s * 2 + 1, 2);
        ctx.fillRect(ix - 1, iy - s, 2, s * 2 + 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ix - 1, iy - 1, 2, 2);
      } else {
        const s = p.size || 3;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      }
      ctx.restore();
    }
  }

  function drawFlyCards(ctx, vfx, time) {
    if (!vfx || !vfx.flyCards.length || !PJ.ART) return;
    const L = PJ.LAYOUT;
    for (let i = 0; i < vfx.flyCards.length; i++) {
      const fc = vfx.flyCards[i];
      const u = Math.min(1, fc.t / fc.dur);
      const ease = 1 - Math.pow(1 - u, 3);
      const arc = Math.sin(u * Math.PI) * 34;
      const x = fc.fromX + (fc.toX - fc.fromX) * ease;
      const y = fc.fromY + (fc.toY - fc.fromY) * ease - arc;
      const sc = 1 + Math.sin(u * Math.PI) * 0.14;
      ctx.save();
      ctx.translate(x + L.JOKER_W / 2, y + L.JOKER_H / 2);
      ctx.scale(sc, sc);
      PJ.ART.drawJokerCard(ctx, fc.jokerId, -L.JOKER_W / 2, -L.JOKER_H / 2, L.JOKER_W, L.JOKER_H, { time });
      ctx.restore();
    }
  }

  function drawOverlays(ctx, vfx, W, H, crtEnabled) {
    if (vfx && vfx.flashAlpha > 0) {
      const p = 1 - Math.min(1, vfx.flashT / vfx.flashDur);
      ctx.save();
      ctx.globalAlpha = vfx.flashAlpha * p;
      ctx.fillStyle = vfx.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    if (crtEnabled) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      for (let y = 0; y < H; y += 3) {
        ctx.fillRect(0, y, W, 1);
      }
      ctx.restore();
    }
  }

  PJ.VFX = {
    MAX_PARTICLES,
    MIN_FLASH_INTERVAL,
    createVFX,
    burstChips,
    burstMult,
    starDust,
    discardShreds,
    flyCoins,
    addFlyCard,
    shake,
    hitstop,
    flash,
    bump,
    triggerTransition,
    syncSwirlOrientation,
    update,
    drawFullViewportBackground,
    drawParticles,
    drawFlyCards,
    drawOverlays
  };
})();
