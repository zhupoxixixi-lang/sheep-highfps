(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const MAX_PARTICLES = 240;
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
      ghostCards: [],
      arcs: [],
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
      onFirePower: 1,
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
      const delay = i * 0.04;
      const midX = (fromX + toX) * 0.5 + (Math.random() - 0.5) * 84;
      const midY = Math.min(fromY, toY) - 42 - Math.random() * 48;
      pushParticle(vfx, {
        kind: 'coin',
        fromX: fromX + (Math.random() - 0.5) * 26,
        fromY: fromY + (Math.random() - 0.5) * 16,
        ctrlX: midX,
        ctrlY: midY,
        toX,
        toY,
        x: fromX,
        y: fromY,
        t: -delay,
        dur: 0.4 + Math.random() * 0.12,
        life: 0.78 + delay,
        maxLife: 0.78 + delay,
        phase: i * 1.1,
        size: 6
      });
    }
    // Crisp gold burst ring right at the money anchor (renders cleanly on top of moneyBox!)
    pushParticle(vfx, {
      kind: 'ring',
      x: toX,
      y: toY,
      r: 8,
      maxR: 34,
      color: '#ffd166',
      color2: '#fef08a',
      life: 0.3,
      maxLife: 0.3
    });
  }

  function shootEnergy(vfx, fromX, fromY, toX, toY, color, bumpKey) {
    if (!vfx) return;
    const midX = (fromX + toX) * 0.5 + (Math.random() - 0.5) * 56;
    const midY = Math.min(fromY, toY) - 24 - Math.random() * 34;
    pushParticle(vfx, {
      kind: 'bolt',
      fromX,
      fromY,
      ctrlX: midX,
      ctrlY: midY,
      toX,
      toY,
      x: fromX,
      y: fromY,
      t: 0,
      dur: 0.24,
      life: 0.28,
      maxLife: 0.28,
      color: color || '#38bdf8',
      bumpKey: bumpKey || null,
      trail: []
    });
  }

  function burstGlass(vfx, x, y) {
    if (!vfx) return;
    const cols = ['#e0f2fe', '#7dd3fc', '#bae6fd', '#ffffff'];
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.35;
      const spd = 65 + Math.random() * 140;
      pushParticle(vfx, {
        kind: 'shard',
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 32,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        ax: 0,
        ay: 260,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        size: 4 + Math.random() * 5,
        color: cols[i % cols.length],
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75
      });
    }
    pushParticle(vfx, {
      kind: 'ring',
      x,
      y,
      r: 8,
      maxR: 52,
      color: '#bae6fd',
      color2: '#ffffff',
      life: 0.26,
      maxLife: 0.26
    });
  }

  function burstPoof(vfx, x, y, color) {
    if (!vfx) return;
    const cols = color ? [color, '#cbd5e1', '#94a3b8'] : ['#e2e8f0', '#94a3b8', '#64748b'];
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4;
      const spd = 28 + Math.random() * 64;
      pushParticle(vfx, {
        kind: 'pixel',
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 14,
        ax: 0,
        ay: -25,
        size: 5 + (i % 3) * 2,
        color: cols[i % cols.length],
        life: 0.28 + Math.random() * 0.2,
        maxLife: 0.48
      });
    }
  }

  function burstWinConfetti(vfx, cx, cy, spanW) {
    if (!vfx) return;
    const cols = ['#ffd166', '#38bdf8', '#fb7185', '#4ade80', '#c084fc', '#faf5eb'];
    const w = spanW || 280;
    for (let i = 0; i < 36; i++) {
      const px = cx + (Math.random() - 0.5) * w;
      const py = cy + (Math.random() - 0.5) * 56;
      pushParticle(vfx, {
        kind: i % 4 === 0 ? 'star' : 'confetti',
        x: px,
        y: py,
        vx: (Math.random() - 0.5) * 150,
        vy: -90 - Math.random() * 140,
        ax: 0,
        ay: 230,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 11,
        size: 4 + (i % 3),
        color: cols[i % cols.length],
        life: 0.72 + Math.random() * 0.42,
        maxLife: 1.14
      });
    }
    pushParticle(vfx, {
      kind: 'ring',
      x: cx,
      y: cy,
      r: 12,
      maxR: 96,
      color: '#ffd166',
      color2: '#4ade80',
      life: 0.42,
      maxLife: 0.42
    });
  }

  function burstBossSigil(vfx, x, y, color) {
    if (!vfx) return;
    const col = color || '#ef4444';
    pushParticle(vfx, {
      kind: 'diamond',
      x,
      y,
      r: 14,
      maxR: 112,
      color: col,
      color2: '#ffd166',
      life: 0.52,
      maxLife: 0.52
    });
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16;
      const spd = 60 + Math.random() * 80;
      pushParticle(vfx, {
        kind: 'pixel',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ax: 0,
        ay: 0,
        size: 4,
        color: i % 2 === 0 ? col : '#fda4af',
        life: 0.4 + Math.random() * 0.2,
        maxLife: 0.6
      });
    }
  }

  function plasmaArc(vfx, x1, y1, x2, y2) {
    if (!vfx) return;
    vfx.arcs.push({ x1, y1, x2, y2, t: 0, dur: 0.4, color: '#e879f9' });
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    pushParticle(vfx, {
      kind: 'diamond',
      x: mx,
      y: my,
      r: 6,
      maxR: 48,
      color: '#e879f9',
      color2: '#38bdf8',
      life: 0.36,
      maxLife: 0.36
    });
  }

  function addGhostCard(vfx, card, fromX, fromY, toX, toY) {
    if (!vfx || !card) return;
    vfx.ghostCards.push({
      card: Object.assign({}, card),
      fromX,
      fromY,
      toX,
      toY,
      t: 0,
      dur: 0.34
    });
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

    // Subtle ambient embers rising from the burning HUD boxes & warm table edges when onFire
    if (vfx.onFire && !reduced && Math.random() < realDt * 14) {
      const chA = PJ.LAYOUT && PJ.LAYOUT.chipsBoxAnchor ? PJ.LAYOUT.chipsBoxAnchor() : null;
      const muA = PJ.LAYOUT && PJ.LAYOUT.multBoxAnchor ? PJ.LAYOUT.multBoxAnchor() : null;
      const useChips = Math.random() < 0.45;
      const anchor = useChips ? chA : muA;
      if (anchor) {
        pushParticle(vfx, {
          kind: 'pixel',
          x: anchor.x + (Math.random() - 0.5) * 68,
          y: anchor.y - 16,
          vx: (Math.random() - 0.5) * 18,
          vy: -28 - Math.random() * 34,
          ax: 0,
          ay: -10,
          size: Math.random() < 0.45 ? 3 : 2,
          color: useChips
            ? (Math.random() < 0.5 ? '#7dd3fc' : '#e0f2fe')
            : (Math.random() < 0.5 ? '#ffd166' : '#fb7185'),
          life: 0.34 + Math.random() * 0.24,
          maxLife: 0.58
        });
      }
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

      if (p.kind === 'bolt') {
        p.t += pdt;
        const u = Math.min(1, p.t / p.dur);
        const inv = 1 - u;
        p.x = inv * inv * p.fromX + 2 * inv * u * p.ctrlX + u * u * p.toX;
        p.y = inv * inv * p.fromY + 2 * inv * u * p.ctrlY + u * u * p.toY;
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 6) p.trail.shift();
        if (u >= 1) {
          if (p.bumpKey) bump(vfx, p.bumpKey, 0.9);
          vfx.particles.splice(i, 1);
        }
        continue;
      }

      p.life -= pdt;
      if (p.life <= 0) {
        vfx.particles.splice(i, 1);
        continue;
      }

      if (p.kind === 'ring' || p.kind === 'diamond') {
        const u = 1 - p.life / p.maxLife;
        p.r = 8 + (p.maxR - 8) * (1 - Math.pow(1 - u, 3));
      } else {
        p.vx += (p.ax || 0) * pdt;
        p.vy += (p.ay || 0) * pdt;
        p.x += p.vx * pdt;
        p.y += p.vy * pdt;
        if (p.vRot) p.rot = (p.rot || 0) + p.vRot * pdt;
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

    // Update Death ghost cards
    for (let i = vfx.ghostCards.length - 1; i >= 0; i--) {
      const gc = vfx.ghostCards[i];
      gc.t += realDt;
      if (gc.t >= gc.dur) {
        vfx.ghostCards.splice(i, 1);
      }
    }

    // Update Plasma arcs
    for (let i = vfx.arcs.length - 1; i >= 0; i--) {
      const a = vfx.arcs[i];
      a.t += realDt;
      if (a.t >= a.dur) {
        vfx.arcs.splice(i, 1);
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

  // Balatro-native procedural pixel-quantized flames rising directly off Chips (blue) & Mult (red/gold) boxes
  function drawScoreBoxFlames(ctx, vfx, chipsBox, multBox, time, reducedMotion) {
    if (!vfx || vfx.onFireLevel <= 0.02 || !chipsBox || !multBox) return;
    const lvl = Math.min(1.35, vfx.onFireLevel * (vfx.onFirePower || 1));
    const t = reducedMotion ? 0.8 : (time || vfx.clock || 0);
    const isP = !!(PJ.LAYOUT && PJ.LAYOUT.isPortrait && PJ.LAYOUT.isPortrait());
    const maxH = isP ? 17 : 26;
    const px = 3;

    const drawBoxFlame = (box, cols, seed) => {
      const bx = Math.round(box.x + 2);
      const bw = Math.max(12, Math.round(box.w - 4));
      const baseY = Math.round(box.y + 3);
      const colsN = Math.floor(bw / px);
      for (let i = 0; i < colsN; i++) {
        const u = (i + 0.5) / colsN; // 0..1 across box width
        const arch = Math.sin(u * Math.PI); // taller in center, tapers cleanly at edges
        const n1 = 0.5 + 0.5 * fastSin(u * 10.5 + t * 8.2 + seed);
        const n2 = 0.5 + 0.5 * fastSin(u * 19.0 - t * 12.6 + seed * 1.7);
        const h = Math.round((0.35 + 0.65 * arch) * (0.45 + 0.35 * n1 + 0.2 * n2) * maxH * lvl);
        if (h < px) continue;
        const x = bx + i * px;
        const steps = Math.ceil(h / px);
        for (let s = 0; s < steps; s++) {
          const frac = s / Math.max(1, steps); // 0 bottom -> 1 tip
          const col = frac < 0.28 ? cols[3] : frac < 0.58 ? cols[2] : frac < 0.84 ? cols[1] : cols[0];
          ctx.fillStyle = col;
          ctx.fillRect(x, baseY - (s + 1) * px, px, px);
        }
      }
    };

    ctx.save();
    ctx.globalAlpha = Math.min(0.96, vfx.onFireLevel * 0.95);
    drawBoxFlame(chipsBox, ['#1d4ed8', '#38bdf8', '#7dd3fc', '#f0f9ff'], 1.2);
    drawBoxFlame(multBox, ['#dc2626', '#f97316', '#ffd166', '#fef9c3'], 4.9);
    ctx.restore();
  }

  function drawParticles(ctx, vfx) {
    if (!vfx) return;
    for (let i = 0; i < vfx.particles.length; i++) {
      const p = vfx.particles[i];
      if (p.kind === 'coin') {
        if (p.t < 0) continue;
        const ix = Math.round(p.x);
        const iy = Math.round(p.y);
        const spin = Math.abs(Math.cos((p.t * 14) + (p.phase || 0)));
        const rw = Math.max(2, Math.round(4 * spin));
        ctx.fillStyle = '#090c12';
        ctx.fillRect(ix - rw - 1, iy - 4, rw * 2 + 2, 8);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(ix - rw, iy - 3, rw * 2, 6);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(ix - Math.max(1, rw - 1), iy - 2, Math.max(1, rw), 3);
        continue;
      }

      if (p.kind === 'bolt') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < p.trail.length; k++) {
          const tp = p.trail[k];
          const frac = (k + 1) / p.trail.length;
          const sz = k === p.trail.length - 1 ? 5 : 3;
          ctx.globalAlpha = frac * 0.85;
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(tp.x - sz / 2), Math.round(tp.y - sz / 2), sz, sz);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
        ctx.restore();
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
      } else if (p.kind === 'diamond') {
        ctx.globalCompositeOperation = 'lighter';
        const ix = Math.round(p.x);
        const iy = Math.round(p.y);
        const r = Math.round(p.r);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, Math.round(3 * alpha));
        ctx.beginPath();
        ctx.moveTo(ix, iy - r);
        ctx.lineTo(ix + r, iy);
        ctx.lineTo(ix, iy + r);
        ctx.lineTo(ix - r, iy);
        ctx.closePath();
        ctx.stroke();
        if (p.color2) {
          const r2 = Math.round(r * 0.68);
          ctx.strokeStyle = p.color2;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ix, iy - r2);
          ctx.lineTo(ix + r2, iy);
          ctx.lineTo(ix, iy + r2);
          ctx.lineTo(ix - r2, iy);
          ctx.closePath();
          ctx.stroke();
        }
      } else if (p.kind === 'shard') {
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.rotate(p.rot || 0);
        const s = p.size || 5;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.75, s * 0.7);
        ctx.lineTo(-s * 0.6, s * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1, -Math.round(s * 0.4), 2, 2);
      } else if (p.kind === 'confetti') {
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.rotate(p.rot || 0);
        const s = p.size || 5;
        ctx.fillStyle = '#090c12';
        ctx.fillRect(-Math.round(s / 2) - 1, -3, s + 2, 6);
        ctx.fillStyle = p.color;
        ctx.fillRect(-Math.round(s / 2), -2, s, 4);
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

  function drawTableEffects(ctx, vfx, time, highContrast) {
    if (!vfx) return;
    const L = PJ.LAYOUT;
    // Death ghost copy slide
    if (vfx.ghostCards && vfx.ghostCards.length > 0 && PJ.ART && L) {
      for (let i = 0; i < vfx.ghostCards.length; i++) {
        const gc = vfx.ghostCards[i];
        const u = Math.min(1, gc.t / gc.dur);
        const ease = 1 - Math.pow(1 - u, 3);
        const x = gc.fromX + (gc.toX - gc.fromX) * ease;
        const y = gc.fromY + (gc.toY - gc.fromY) * ease - Math.sin(u * Math.PI) * 26;
        ctx.save();
        ctx.globalAlpha = 0.85 * (1 - u * 0.45);
        ctx.translate(x + L.CARD_W / 2, y + L.CARD_H / 2);
        const sc = 1 + Math.sin(u * Math.PI) * 0.14;
        ctx.scale(sc, sc);
        PJ.ART.drawPlayingCard(ctx, gc.card, -L.CARD_W / 2, -L.CARD_H / 2, L.CARD_W, L.CARD_H, {
          selected: true,
          highContrast: highContrast !== false,
          time
        });
        ctx.restore();
      }
    }
    // Plasma lightning bridge arcs
    if (vfx.arcs && vfx.arcs.length > 0) {
      for (let i = 0; i < vfx.arcs.length; i++) {
        const a = vfx.arcs[i];
        const alpha = Math.max(0, 1 - a.t / a.dur);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        const segs = 7;
        const pts = [];
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const jitter = s === 0 || s === segs ? 0 : Math.sin(s * 5.7 + (time || 0) * 48) * 10;
          pts.push({
            x: Math.round(a.x1 + (a.x2 - a.x1) * frac),
            y: Math.round(a.y1 + (a.y2 - a.y1) * frac + jitter)
          });
        }
        ctx.strokeStyle = a.color || '#e879f9';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
        ctx.stroke();
        ctx.restore();
      }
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
      // Subtle scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.11)';
      for (let y = 0; y < H; y += 3) {
        ctx.fillRect(0, y, W, 1);
      }
      // Subtle retro CRT warm phosphor rim & corner vignette
      const grad = ctx.createRadialGradient(
        W * 0.5,
        H * 0.5,
        Math.min(W, H) * 0.36,
        W * 0.5,
        H * 0.5,
        Math.max(W, H) * 0.72
      );
      grad.addColorStop(0, 'rgba(255, 240, 210, 0.025)');
      grad.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(4, 6, 12, 0.28)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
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
    shootEnergy,
    burstGlass,
    burstPoof,
    burstWinConfetti,
    burstBossSigil,
    plasmaArc,
    addGhostCard,
    addFlyCard,
    shake,
    hitstop,
    flash,
    bump,
    triggerTransition,
    syncSwirlOrientation,
    update,
    drawFullViewportBackground,
    drawScoreBoxFlames,
    drawParticles,
    drawTableEffects,
    drawFlyCards,
    drawOverlays
  };
})();
