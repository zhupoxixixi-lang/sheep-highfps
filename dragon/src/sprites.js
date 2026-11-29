(function (root) {
  'use strict';

  const ns = (root.DragonHighFPS = root.DragonHighFPS || {});
  const { CONFIG } = ns;

  /**
   * 精灵系统（B5：圆角几何 · 平涂 · 一级柔影）
   * - 10 阶生物与荷叶、荷花都是同一套原创扁平 SVG（assets/dragon/tier*.svg、*-flat.svg）。
   * - 每张 SVG 加载后只烘焙一次到离屏 <canvas>（含统一柔影），渲染时只做位图贴图，
   *   不在每帧光栅化矢量，也不在每帧创建渐变。
   * - 水面平铺贴图在初始化时同步生成（低对比纯色 + 少量水纹线），首帧即可用，不会闪色块。
   * - Lv.9 / Lv.10 只烘焙头部，身体由 drawRibbonBody 画成渐细的缎带分段（每条龙 2 次 fill + 1 次 stroke）。
   */
  const spriteImages = new Map();
  const extraImages = new Map();
  const badgeCache = new Map();
  const waterTiles = {};
  const bakedFX = {};

  const SHADOW = 'rgba(0, 0, 0, 0.12)';
  const BADGE_FILL = {
    player: '#17766e',
    predator: '#c93c3c',
    same: '#2a7f4f',
    edible: 'rgba(22, 27, 34, 0.72)',
    neutral: 'rgba(22, 27, 34, 0.72)',
  };

  function getCachedBadge(level, relation) {
    const rel = BADGE_FILL[relation] ? relation : 'neutral';
    const key = `${level}:${rel}`;
    if (badgeCache.has(key)) return badgeCache.get(key);
    if (typeof document === 'undefined') return null;

    // 2 倍分辨率烘焙，手机上放大到 ≥18 CSS px 也清晰
    const w = 136;
    const h = 60;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const c = off.getContext('2d');
    c.fillStyle = BADGE_FILL[rel];
    c.beginPath();
    c.roundRect(2, 2, w - 4, h - 4, (h - 4) / 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = '700 38px system-ui, -apple-system, "PingFang SC", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`Lv.${level}`, w / 2, h / 2 + 2);

    badgeCache.set(key, off);
    return off;
  }

  function bakeToCanvas(img, maxDim, withShadow = false) {
    if (typeof document === 'undefined') return img;
    const nw = img.naturalWidth || img.width || maxDim;
    const nh = img.naturalHeight || img.height || maxDim;
    const scale = Math.min(maxDim / Math.max(1, nw), maxDim / Math.max(1, nh), 1.5);
    const w = Math.max(1, Math.round(nw * scale));
    const h = Math.max(1, Math.round(nh * scale));
    const pad = withShadow ? 6 : 0;
    const off = document.createElement('canvas');
    off.width = w + pad * 2;
    off.height = h + pad * 2;
    const c = off.getContext('2d');
    if (withShadow) {
      // 统一的一级柔影，只烘焙一次。不做偏移：精灵会随朝向旋转，偏移阴影转起来方向会乱。
      c.shadowColor = SHADOW;
      c.shadowBlur = 4;
    }
    c.drawImage(img, pad, pad, w, h);
    off.pad = pad;
    off.contentW = w;
    off.contentH = h;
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

  function ensureBakedFX() {
    if (bakedFX.ready || typeof document === 'undefined') return;
    bakedFX.ready = true;
    // 发光只留给“玩家本体”：一层很淡的光晕
    bakedFX.glowPlayer = makeGlowBitmap(96, [
      [0, 'rgba(255, 255, 255, 0.28)'],
      [0.5, 'rgba(255, 255, 255, 0.10)'],
      [1, 'rgba(255, 255, 255, 0)'],
    ]);
    bakedFX.glowGold = makeGlowBitmap(96, [
      [0, 'rgba(250, 210, 90, 0.34)'],
      [0.5, 'rgba(250, 210, 90, 0.12)'],
      [1, 'rgba(250, 210, 90, 0)'],
    ]);
    bakedFX.playerMarker = makePlayerMarker();
  }

  /**
   * S4 玩家标记：暖黄色实线环 + 朝向前方的小三角，预烘焙一次。
   * 环的半径为 62（位图 160×160），绘制时按玩家半径缩放并随朝向旋转。
   */
  function makePlayerMarker() {
    const size = 160;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d');
    c.translate(size / 2, size / 2);
    c.strokeStyle = 'rgba(22, 27, 34, 0.35)';
    c.lineWidth = 10;
    c.beginPath();
    c.arc(0, 0, 62, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#ffd84d';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, 0, 62, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#ffd84d';
    c.beginPath();
    c.moveTo(78, 0);
    c.lineTo(66, -9);
    c.lineTo(66, 9);
    c.closePath();
    c.fill();
    return off;
  }

  /**
   * 水面平铺贴图：低对比纯色 + 稀疏水纹弧线。弧线都在贴图内部，平铺无接缝。
   */
  function getWaterTile(dark) {
    const key = dark ? 'dark' : 'light';
    if (waterTiles[key]) return waterTiles[key];
    if (typeof document === 'undefined' || !CONFIG.THEME) return null;
    const theme = CONFIG.THEME[key];
    const size = 256;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const c = off.getContext('2d', { alpha: false });
    c.fillStyle = theme.water;
    c.fillRect(0, 0, size, size);
    c.strokeStyle = theme.waterLine;
    c.lineWidth = 2;
    c.lineCap = 'round';
    const arcs = [
      [48, 44, 22, 0.25, 2.2],
      [176, 70, 28, 3.6, 5.6],
      [96, 150, 24, 0.4, 2.4],
      [210, 196, 18, 3.4, 5.4],
      [36, 214, 16, 3.8, 5.8],
      [150, 118, 14, 0.6, 2.3],
    ];
    c.beginPath();
    for (const [x, y, r, a0, a1] of arcs) {
      c.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r);
      c.arc(x, y, r, a0, a1);
    }
    c.stroke();
    waterTiles[key] = off;
    return off;
  }

  const pending = [];

  function loadImageAsset(map, key, src, maxDim = 256, withShadow = false) {
    if (typeof Image === 'undefined') return null;
    if (map.has(key)) return map.get(key);
    const entry = { img: new Image(), bitmap: null, loaded: false, failed: false };
    entry.img.decoding = 'async';
    pending.push(
      new Promise((resolve) => {
        entry.img.onload = () => {
          entry.bitmap = bakeToCanvas(entry.img, maxDim, withShadow);
          entry.loaded = true;
          resolve();
        };
        entry.img.onerror = () => {
          entry.failed = true;
          resolve();
        };
      })
    );
    entry.img.src = src;
    map.set(key, entry);
    return entry;
  }

  let readyPromise = null;

  function preloadAll() {
    ensureBakedFX();
    for (const tier of CONFIG.TIERS) {
      if (tier.sprite) loadImageAsset(spriteImages, tier.level, tier.sprite, 256, true);
    }
    loadImageAsset(extraImages, 'lotusLeaf', '../assets/dragon/lotus-leaf-flat.svg', 128, false);
    loadImageAsset(extraImages, 'lotusFlower', '../assets/dragon/lotus-flower-flat.svg', 96, false);
    readyPromise = Promise.all(pending);
    return readyPromise;
  }

  function whenReady() {
    return readyPromise || Promise.resolve();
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

  // 复用数组，避免每帧分配
  const ribbonPts = [];
  for (let i = 0; i < 20; i++) ribbonPts.push({ x: 0, y: 0, nx: 0, ny: 0, w: 0 });

  /**
   * Lv.9 / Lv.10 身体：沿轨迹（玩家）或正弦摆动（其他个体）生成中心线，
   * 画成从颈部到尾部渐细的平涂缎带，再用暗色横线分段，尾端加一片圆润尾鳍。
   */
  function drawRibbonBody(ctx, x, y, angle, r, tier, swimPhase, trail, isPlayer, baseRadius) {
    const usingTrail = isPlayer && trail && trail.length >= 8;
    const count = usingTrail ? 14 : 10;
    const bodyLen = r * 5.4;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // 1. 中心线
    let n = 0;
    const neck = ribbonPts[n++];
    neck.x = x - cosA * r * 0.35;
    neck.y = y - sinA * r * 0.35;
    if (usingTrail) {
      const seg = Math.max(6, (baseRadius || r) * 0.24);
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        const idx = Math.min(trail.length - 1, Math.round(((bodyLen * t) / seg) + 1));
        const pt = trail[idx];
        const wave = Math.sin(swimPhase - i * 0.6) * r * 0.12 * t;
        const q = ribbonPts[n++];
        q.x = pt.x - Math.sin(pt.angle) * wave;
        q.y = pt.y + Math.cos(pt.angle) * wave;
      }
    } else {
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        const back = r * 0.35 + bodyLen * t;
        const lateral = Math.sin(swimPhase - i * 0.7) * r * (0.12 + t * 0.32);
        const q = ribbonPts[n++];
        q.x = x - cosA * back - sinA * lateral;
        q.y = y - sinA * back + cosA * lateral;
      }
    }

    // 2. 法线与宽度（颈部 0.62r → 尾部 0.14r）
    for (let i = 0; i < n; i++) {
      const a = ribbonPts[Math.max(0, i - 1)];
      const b = ribbonPts[Math.min(n - 1, i + 1)];
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const q = ribbonPts[i];
      q.nx = -dy;
      q.ny = dx;
      q.w = r * (0.62 - 0.48 * (i / (n - 1)));
    }

    ctx.save();
    // 3. 尾鳍
    const tail = ribbonPts[n - 1];
    const prev = ribbonPts[n - 2];
    const tdx = tail.x - prev.x;
    const tdy = tail.y - prev.y;
    const tl = Math.hypot(tdx, tdy) || 1;
    const ux = tdx / tl;
    const uy = tdy / tl;
    const finLen = r * 0.9;
    const finW = r * 0.5;
    ctx.fillStyle = tier.accent;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.quadraticCurveTo(
      tail.x + ux * finLen * 0.5 + tail.nx * finW,
      tail.y + uy * finLen * 0.5 + tail.ny * finW,
      tail.x + ux * finLen + tail.nx * finW * 0.4,
      tail.y + uy * finLen + tail.ny * finW * 0.4
    );
    ctx.quadraticCurveTo(tail.x + ux * finLen * 0.55, tail.y + uy * finLen * 0.55, tail.x + ux * finLen - tail.nx * finW * 0.4, tail.y + uy * finLen - tail.ny * finW * 0.4);
    ctx.quadraticCurveTo(
      tail.x + ux * finLen * 0.5 - tail.nx * finW,
      tail.y + uy * finLen * 0.5 - tail.ny * finW,
      tail.x,
      tail.y
    );
    ctx.fill();

    // 4. 缎带主体（左边沿 → 右边沿，中点二次曲线平滑）
    ctx.fillStyle = tier.body;
    ctx.beginPath();
    ctx.moveTo(ribbonPts[0].x + ribbonPts[0].nx * ribbonPts[0].w, ribbonPts[0].y + ribbonPts[0].ny * ribbonPts[0].w);
    for (let i = 1; i < n; i++) {
      const a = ribbonPts[i - 1];
      const b = ribbonPts[i];
      const ax = a.x + a.nx * a.w;
      const ay = a.y + a.ny * a.w;
      const bx = b.x + b.nx * b.w;
      const by = b.y + b.ny * b.w;
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    ctx.lineTo(tail.x + tail.nx * tail.w, tail.y + tail.ny * tail.w);
    ctx.arc(tail.x, tail.y, tail.w, Math.atan2(tail.ny, tail.nx), Math.atan2(-tail.ny, -tail.nx), false);
    for (let i = n - 2; i >= 0; i--) {
      const a = ribbonPts[i + 1];
      const b = ribbonPts[i];
      const ax = a.x - a.nx * a.w;
      const ay = a.y - a.ny * a.w;
      const bx = b.x - b.nx * b.w;
      const by = b.y - b.ny * b.w;
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    ctx.lineTo(ribbonPts[0].x - ribbonPts[0].nx * ribbonPts[0].w, ribbonPts[0].y - ribbonPts[0].ny * ribbonPts[0].w);
    ctx.closePath();
    ctx.fill();

    // 5. 分段横纹（一次 stroke）
    ctx.strokeStyle = tier.accent;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.beginPath();
    for (let i = 1; i < n - 1; i += 1) {
      const q = ribbonPts[i];
      const w = q.w * 0.72;
      ctx.moveTo(q.x + q.nx * w, q.y + q.ny * w);
      ctx.lineTo(q.x - q.nx * w, q.y - q.ny * w);
    }
    ctx.stroke();

    // 6. Lv.10 背鳍：沿脊线的一串红色菱形（与 Lv.9 拉开轮廓差异，S5）
    if (tier.level >= 10) {
      ctx.fillStyle = '#d8483e';
      ctx.beginPath();
      for (let i = 1; i < n - 2; i += 2) {
        const q = ribbonPts[i];
        const tx = q.ny;
        const ty = -q.nx;
        const len = q.w * 0.95;
        const wid = q.w * 0.32;
        ctx.moveTo(q.x + tx * len * 0.5, q.y + ty * len * 0.5);
        ctx.lineTo(q.x + q.nx * wid, q.y + q.ny * wid);
        ctx.lineTo(q.x - tx * len * 0.5, q.y - ty * len * 0.5);
        ctx.lineTo(q.x - q.nx * wid, q.y - q.ny * wid);
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFallbackSilhouette(ctx, tier, r) {
    ctx.fillStyle = tier.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * params.px：1 个画布逻辑像素对应的世界长度（= 1 / 缩放），用于让描边和徽标保持屏幕尺寸。
   * params.badgeMinH：徽标最小高度（世界单位），由渲染器按手机 CSS 尺寸换算后传入。
   */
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
      trail = null,
      showBadge = false,
      relation = 'neutral',
      waterTime = 0,
      eatPop = 0,
      px = 1,
      badgeMinH = 0,
    } = params;

    const tier = CONFIG.TIERS[Math.max(0, Math.min(CONFIG.TIERS.length - 1, level - 1))];
    const r = tier.radius * scale;
    const isSerpent = level >= 9;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (isSerpent) {
      drawRibbonBody(ctx, x, y, angle, r, tier, swimPhase, trail, isPlayer, tier.radius);
    }

    ctx.translate(x, y);

    if (isPlayer) {
      const aura = level === 10 ? bakedFX.glowGold : bakedFX.glowPlayer;
      if (aura) {
        const gr = r * 1.7;
        ctx.drawImage(aura, -gr, -gr, gr * 2, gr * 2);
      }
      const marker = bakedFX.playerMarker;
      if (marker) {
        // 环半径 ≈ 1.3r，屏幕上至少约 18 逻辑像素，小蝌蚪也一眼能找到
        const ringR = Math.max(r * 1.3, 18 * px);
        const k = ringR / 62;
        ctx.save();
        ctx.rotate(angle);
        ctx.drawImage(marker, -80 * k, -80 * k, 160 * k, 160 * k);
        ctx.restore();
      }
    } else if (relation === 'same') {
      const pulse = 1.14 + Math.sin(waterTime * 4 + swimPhase) * 0.04;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
      ctx.stroke();
    } else if (relation === 'predator') {
      // 天敌环：统一红色 2px 虚线（屏幕像素）
      ctx.strokeStyle = 'rgba(214, 60, 60, 0.9)';
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([7 * px, 5 * px]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const yawSway = Math.sin(swimPhase) * (isSerpent ? 0.05 : 0.09);
    const stretchX = 1 + Math.sin(swimPhase * 2) * 0.03 + eatPop * 0.14;
    const stretchY = 1 - Math.sin(swimPhase * 2) * 0.03 - eatPop * 0.07;

    ctx.rotate(angle + yawSway);
    const bmp = getTierSprite(level);
    if (bmp && bmp.width > 0) {
      const pad = bmp.pad || 0;
      const cw = bmp.contentW || bmp.width;
      const ch = bmp.contentH || bmp.height;
      const drawW = r * (tier.spriteScale || 3.0);
      const k = drawW / cw;
      const drawH = ch * k;
      const anchorX = isSerpent ? -drawW * 0.45 : -drawW * 0.52;
      ctx.scale(stretchX, stretchY);
      ctx.drawImage(bmp, anchorX - pad * k, -drawH * 0.5 - pad * k, (cw + pad * 2) * k, (ch + pad * 2) * k);
    } else {
      drawFallbackSilhouette(ctx, tier, r);
    }

    ctx.restore();

    if (showBadge) {
      const badgeBmp = getCachedBadge(level, relation);
      if (badgeBmp) {
        const bh = Math.max(badgeMinH, Math.min(22, r * 0.5));
        const bw = bh * (badgeBmp.width / badgeBmp.height);
        const tagY = y - r * 1.2 - bh * 0.5 - 4 * px;
        ctx.save();
        ctx.globalAlpha = alpha * 0.95;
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
    getWaterTile,
    preloadAll,
    whenReady,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
