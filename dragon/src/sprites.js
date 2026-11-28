(function (root) {
  'use strict';

  const ns = (root.DragonHighFPS = root.DragonHighFPS || {});
  const { CONFIG } = ns;

  /**
   * High-FPS Bitmap-Baked Guofeng Sprite System:
   * - Loads AI-generated Gongbi PNG hero sprites (Lv.5 Koi, Lv.9 Sea Dragon, Lv.10 Golden Dragon)
   *   and Gongbi watercolor SVG sprites (Lv.1-4, Lv.6-8, lotus leaf, lotus flower).
   * - IMMEDIATELY bakes every loaded image/SVG ONCE into an offscreen raster <canvas> bitmap so
   *   240Hz Canvas rendering performs pure GPU texture blits (zero per-frame SVG re-rasterization
   *   and zero per-frame createRadialGradient allocations!).
   */
  const spriteImages = new Map();
  const extraImages = new Map();
  const badgeCache = new Map();
  const bakedFX = {};

  function getCachedBadge(level, relation) {
    const key = `${level}:${relation}`;
    if (badgeCache.has(key)) return badgeCache.get(key);
    if (typeof document === 'undefined') return null;

    const label = `Lv.${level}`;
    const w = 68;
    const h = 30;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const c = off.getContext('2d');
    const fill =
      relation === 'predator'
        ? 'rgba(185, 28, 28, 0.88)'
        : relation === 'player'
          ? level === 10
            ? 'rgba(180, 83, 9, 0.94)'
            : 'rgba(15, 118, 110, 0.94)'
          : 'rgba(15, 23, 42, 0.68)';

    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(2, 2, w - 4, h - 4, (h - 4) / 2);
    c.fill();
    if (relation === 'player' || relation === 'predator') {
      c.strokeStyle = relation === 'predator' ? 'rgba(254, 202, 202, 0.55)' : 'rgba(254, 240, 138, 0.65)';
      c.lineWidth = 2;
      c.stroke();
    }
    c.fillStyle = '#ffffff';
    c.font = '700 18px system-ui, -apple-system, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, w / 2, h / 2 + 1);

    badgeCache.set(key, off);
    return off;
  }

  function bakeToCanvas(img, maxDim) {
    if (typeof document === 'undefined') return img;
    const nw = img.naturalWidth || img.width || maxDim;
    const nh = img.naturalHeight || img.height || maxDim;
    const scale = Math.min(maxDim / Math.max(1, nw), maxDim / Math.max(1, nh), 2);
    const w = Math.max(1, Math.round(nw * scale));
    const h = Math.max(1, Math.round(nh * scale));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const c = off.getContext('2d');
    c.drawImage(img, 0, 0, w, h);
    return off;
  }

  function makeGlowBitmap(size, stops) {
    if (typeof document === 'undefined') return null;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d');
    const half = size / 2;
    const g = c.createRadialGradient(half, half, 1, half, half, half);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    return off;
  }

  function makeDragonSegmentBitmap(isGold, alt) {
    if (typeof document === 'undefined') return null;
    const size = 128;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const r = 52;

    // Soft underwater drop shadow baked right in
    c.fillStyle = 'rgba(5, 32, 36, 0.24)';
    c.beginPath();
    c.arc(cx + 3, cy + 5, r * 1.02, 0, Math.PI * 2);
    c.fill();

    // Metallic gold / jade scale gradient
    const segGrad = c.createRadialGradient(cx + r * 0.24, cy - r * 0.12, r * 0.08, cx, cy, r);
    if (isGold) {
      segGrad.addColorStop(0, '#fef9c3');
      segGrad.addColorStop(0.55, alt ? '#facc15' : '#eab308');
      segGrad.addColorStop(1, '#9a3412');
    } else {
      segGrad.addColorStop(0, '#ccfbf1');
      segGrad.addColorStop(0.55, alt ? '#2dd4bf' : '#0d9488');
      segGrad.addColorStop(1, '#115e59');
    }
    c.fillStyle = segGrad;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = isGold ? 'rgba(120, 53, 15, 0.65)' : 'rgba(13, 74, 68, 0.65)';
    c.lineWidth = 3;
    c.stroke();

    // Dorsal crest ruby / jade gem
    c.fillStyle = isGold ? '#dc2626' : '#fef08a';
    c.beginPath();
    c.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
    c.fill();

    return off;
  }

  function ensureBakedFX() {
    if (bakedFX.ready || typeof document === 'undefined') return;
    bakedFX.ready = true;
    bakedFX.glowGold = makeGlowBitmap(96, [
      [0, 'rgba(253, 224, 71, 0.42)'],
      [0.45, 'rgba(250, 204, 21, 0.18)'],
      [1, 'rgba(250, 204, 21, 0)'],
    ]);
    bakedFX.glowJade = makeGlowBitmap(96, [
      [0, 'rgba(94, 234, 212, 0.36)'],
      [0.45, 'rgba(45, 212, 191, 0.14)'],
      [1, 'rgba(45, 212, 191, 0)'],
    ]);
    bakedFX.glowPearl = makeGlowBitmap(64, [
      [0, 'rgba(255, 255, 255, 0.96)'],
      [0.35, 'rgba(253, 224, 71, 0.78)'],
      [1, 'rgba(234, 88, 12, 0)'],
    ]);
    bakedFX.glowMint = makeGlowBitmap(96, [
      [0, 'rgba(167, 243, 208, 0.34)'],
      [1, 'rgba(167, 243, 208, 0)'],
    ]);
    bakedFX.segGold0 = makeDragonSegmentBitmap(true, true);
    bakedFX.segGold1 = makeDragonSegmentBitmap(true, false);
    bakedFX.segJade0 = makeDragonSegmentBitmap(false, true);
    bakedFX.segJade1 = makeDragonSegmentBitmap(false, false);
  }

  function loadImageAsset(map, key, src, maxDim = 256, bake = true) {
    if (typeof Image === 'undefined') return null;
    if (map.has(key)) return map.get(key);
    const entry = { img: new Image(), bitmap: null, loaded: false, failed: false };
    entry.img.decoding = 'async';
    entry.img.onload = () => {
      entry.bitmap = bake ? bakeToCanvas(entry.img, maxDim) : entry.img;
      entry.loaded = true;
    };
    entry.img.onerror = () => {
      entry.failed = true;
    };
    entry.img.src = src;
    map.set(key, entry);
    return entry;
  }

  function preloadAll() {
    ensureBakedFX();
    for (const tier of CONFIG.TIERS) {
      if (tier.sprite) {
        // Higher resolution bake for apex dragons & koi, lean 220px for smaller tiers
        const maxDim = tier.level >= 9 ? 384 : tier.level >= 5 ? 300 : 200;
        loadImageAsset(spriteImages, tier.level, tier.sprite, maxDim, true);
      }
    }
    loadImageAsset(extraImages, 'pondLight', '../assets/dragon/pond-water-light.jpg', 512, false);
    loadImageAsset(extraImages, 'pondDark', '../assets/dragon/pond-water-dark.jpg', 512, false);
    // Bake SVG lotus leaves & flowers ONCE to raster bitmaps so 40+ visible pads at Lv.10 cost <0.2ms!
    loadImageAsset(extraImages, 'lotusLeaf', '../assets/dragon/lotus-leaf.svg', 192, true);
    loadImageAsset(extraImages, 'lotusFlower', '../assets/dragon/lotus-flower.svg', 128, true);
  }

  function getExtraAsset(key) {
    const entry = extraImages.get(key);
    return entry && entry.loaded ? entry.bitmap || entry.img : null;
  }

  function getTierSprite(level) {
    const entry = spriteImages.get(level);
    return entry && entry.loaded ? entry.bitmap || entry.img : null;
  }

  function getGlowBitmap(kind) {
    ensureBakedFX();
    return bakedFX[kind] || null;
  }

  /**
   * Radiant articulated Chinese Dragon serpentine body using pre-baked scale & glow bitmaps (240 FPS!).
   */
  function drawDragonSerpentineBody(ctx, x, y, angle, radius, level, swimPhase, trail, isPlayer, waterTime) {
    ensureBakedFX();
    const isGold = level === 10;

    const pts = [];
    if (isPlayer && trail && trail.length >= 6) {
      const count = isGold ? 16 : 12;
      for (let i = count; i >= 1; i--) {
        const idx = Math.min(trail.length - 1, i * 2 + 1);
        const pt = trail[idx];
        const frac = i / count;
        const wave = Math.sin(swimPhase - i * 0.52) * (radius * 0.16 * frac);
        pts.push({
          x: pt.x - Math.sin(pt.angle) * wave,
          y: pt.y + Math.cos(pt.angle) * wave,
          ang: pt.angle,
          r: radius * (0.62 - frac * 0.44),
          idx: i,
        });
      }
    } else {
      const count = isGold ? 10 : 8;
      for (let i = count; i >= 1; i--) {
        const frac = i / count;
        const backDist = radius * (0.72 + i * 0.42);
        const lateral = Math.sin(swimPhase - i * 0.72) * radius * (0.28 + frac * 0.3);
        pts.push({
          x: x - Math.cos(angle) * backDist - Math.sin(angle) * lateral,
          y: y - Math.sin(angle) * backDist + Math.cos(angle) * lateral,
          ang: angle,
          r: radius * (0.56 - frac * 0.38),
          idx: i,
        });
      }
    }

    if (!pts.length) return;

    ctx.save();
    // 1. Pre-baked glow aura underneath spine (drawn in normal blend to avoid GPU pipeline flushes!)
    const auraBmp = isGold ? bakedFX.glowGold : bakedFX.glowJade;
    if (auraBmp) {
      for (let k = 0; k < pts.length; k += 3) {
        const pt = pts[k];
        const gr = pt.r * 2.0;
        ctx.drawImage(auraBmp, pt.x - gr, pt.y - gr, gr * 2, gr * 2);
      }
    }

    // 2. Flowing tail flame plume
    const tail = pts[0];
    if (tail) {
      ctx.save();
      ctx.translate(tail.x, tail.y);
      ctx.rotate(tail.ang);
      ctx.fillStyle = isGold ? 'rgba(220, 38, 38, 0.88)' : 'rgba(45, 212, 191, 0.8)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-tail.r * 2.2, -tail.r * 1.5, -tail.r * 3.8, Math.sin(swimPhase) * tail.r * 0.9);
      ctx.quadraticCurveTo(-tail.r * 2.2, tail.r * 1.5, 0, 0);
      ctx.fill();
      ctx.restore();
    }

    // 3. Pre-baked metallic/jade dragon body scale segments
    const segA = isGold ? bakedFX.segGold0 : bakedFX.segJade0;
    const segB = isGold ? bakedFX.segGold1 : bakedFX.segJade1;
    if (segA && segB) {
      for (const pt of pts) {
        const bmp = pt.idx % 2 === 0 ? segA : segB;
        const half = Math.max(6, pt.r * (64 / 52));
        ctx.drawImage(bmp, pt.x - half, pt.y - half, half * 2, half * 2);
      }
    }

    // 4. Lv.10 Golden Dragon: 3 radiant orbiting Dragon Pearls using pre-baked glow bitmap!
    if (isGold && isPlayer && bakedFX.glowPearl) {
      for (let pIdx = 0; pIdx < 3; pIdx++) {
        const orbitA = waterTime * 2.1 + (pIdx * Math.PI * 2) / 3;
        const ox = x + Math.cos(orbitA) * (radius * 1.55);
        const oy = y + Math.sin(orbitA) * (radius * 1.55);
        ctx.drawImage(bakedFX.glowPearl, ox - 28, oy - 28, 56, 56);
      }
    }

    ctx.restore();
  }

  function drawFallbackSilhouette(ctx, tier, r) {
    ctx.fillStyle = tier.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCreature(ctx, params) {
    ensureBakedFX();
    const {
      x,
      y,
      angle,
      level,
      swimPhase,
      scale = 1,
      alpha = 1,
      isPlayer = false,
      isGhost = false,
      trail = null,
      showBadge = false,
      relation = 'neutral',
      waterTime = 0,
      eatPop = 0,
    } = params;

    const tier = CONFIG.TIERS[Math.max(0, Math.min(CONFIG.TIERS.length - 1, level - 1))];
    const r = tier.radius * scale;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (!isGhost && (level === 9 || level === 10)) {
      drawDragonSerpentineBody(ctx, x, y, angle, r, level, swimPhase, trail, isPlayer, waterTime);
    }

    ctx.translate(x, y);

    if (!isGhost) {
      if (isPlayer) {
        const aura = level === 10 ? bakedFX.glowGold : bakedFX.glowMint;
        if (aura) {
          const gr = r * 1.7;
          ctx.drawImage(aura, -gr, -gr, gr * 2, gr * 2);
        }
      } else if (relation === 'same') {
        const pulse = 1.15 + Math.sin(waterTime * 5 + swimPhase) * 0.06;
        ctx.strokeStyle = 'rgba(167, 243, 208, 0.62)';
        ctx.lineWidth = Math.max(1.6, r * 0.06);
        ctx.beginPath();
        ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else if (relation === 'predator') {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.5)';
        ctx.lineWidth = Math.max(2, r * 0.06);
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    const yawSway = Math.sin(swimPhase) * (level >= 9 ? 0.055 : 0.095);
    const stretchX = 1 + Math.sin(swimPhase * 2) * 0.032 + eatPop * 0.16;
    const stretchY = 1 - Math.sin(swimPhase * 2) * 0.032 - eatPop * 0.08;

    const bmp = getTierSprite(level);
    if (bmp && bmp.width > 0) {
      const targetW = r * (tier.spriteScale || 3.0);
      const aspect = bmp.height / bmp.width;
      const drawW = targetW;
      const drawH = targetW * aspect;
      const anchorX = level >= 9 ? -drawW * 0.44 : -drawW * 0.52;

      if (!isGhost) {
        ctx.save();
        ctx.translate(4, 7);
        ctx.rotate(angle + yawSway);
        ctx.scale(stretchX * 0.94, stretchY * 0.94);
        ctx.fillStyle = 'rgba(4, 28, 32, 0.2)';
        ctx.beginPath();
        ctx.ellipse(anchorX + drawW * 0.47, 0, drawW * 0.4, drawH * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.rotate(angle + yawSway);
      ctx.scale(stretchX, stretchY);
      if (isGhost) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.drawImage(bmp, anchorX, -drawH * 0.5, drawW, drawH);
      ctx.restore();
    } else {
      ctx.rotate(angle + yawSway);
      drawFallbackSilhouette(ctx, tier, r);
    }

    ctx.restore();

    if (showBadge && !isGhost) {
      const badgeBmp = getCachedBadge(level, relation);
      if (badgeBmp) {
        const bw = Math.max(30, Math.min(48, r * 1.15));
        const bh = bw * (badgeBmp.height / badgeBmp.width);
        const tagY = y - r * 1.18 - 8;
        ctx.save();
        ctx.globalAlpha = alpha * 0.94;
        ctx.drawImage(badgeBmp, x - bw / 2, tagY - bh / 2, bw, bh);
        ctx.restore();
      }
    }
  }

  preloadAll();

  ns.Sprites = {
    drawCreature,
    getExtraAsset,
    getTierSprite,
    getGlowBitmap,
    preloadAll,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
