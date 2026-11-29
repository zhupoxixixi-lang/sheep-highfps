(function (root) {
  'use strict';

  const ns = (root.SheepHighFPS = root.SheepHighFPS || {});
  const { CONFIG, Board, Icons, SheepAudio } = ns;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function damp(current, target, lambda, dtSec) {
    return lerp(current, target, 1 - Math.exp(-lambda * dtSec));
  }

  function resolveDarkTheme() {
    const UI = root.ArcadeUI;
    if (UI && typeof UI.isDarkTheme === 'function') return UI.isDarkTheme();
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  /**
   * Canvas renderer & interaction loop.
   * All tile motions, slot sliding and match-3 bursts are driven purely by
   * continuous deltaTime (zero frame-rate coupling). Cards, icons and the static
   * background are baked into offscreen caches; render() only blits them.
   */
  class SheepCanvasEngine {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.callbacks = callbacks;
      this.audio = new SheepAudio();
      this.layout = CONFIG.BOARD_LAYOUT;

      this.settings = {
        xrayMode: false,
        showOcclusionCount: false,
        fpsCap: 60, // Default locked 60 FPS for steady pacing & low power (unlockable in workbench)
        autoPlay: false,
        sfxEnabled: true,
        maxSlots: 7,
        unlimitedProps: false,
      };

      this.dark = resolveDarkTheme();
      this.theme = this.dark ? CONFIG.THEME.dark : CONFIG.THEME.light;
      this.pendingMaxSlots = null; // L4：对局进行中改卡槽容量，下一局生效
      this.cssScale = 1; // 画布 CSS 宽度 / 逻辑宽度，用于保证画布文字 >= 12 CSS px

      this.game = new Board.SheepGameState({
        levelId: 'level1',
        maxSlots: this.settings.maxSlots,
        unlimitedProps: this.settings.unlimitedProps,
      });

      // Visual state per tile ID: { x, y, scale, alpha, rotation, arcBoost }
      this.visuals = new Map();
      this.cardCache = new Map();
      this.grayIconCache = new Map();
      this.bgCache = null;
      this.dyingTiles = []; // tiles currently playing match-3 pop animation
      this.particles = [];
      this.floatingTexts = [];
      this.hoveredTileId = null;
      this.hintTileId = null;
      this.hintPulse = 0;
      this.comboCount = 0;
      this.comboResetTimer = 0;
      this.autoPlayTimer = 0;

      // Telemetry
      this.rafId = 0;
      this.lastFrameTs = 0;
      this.lastRenderedTs = 0;
      this.fpsSmoothed = 0;
      this.lastDtMs = 16.67;
      this.frameTimes = [];
      this.maxFrameHistory = 96;

      this.setupHiDPI();
      this.syncAllVisualsInstant();
      this.bindEvents();
      this.startLoop();
      this.emitState();
    }

    setupHiDPI() {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const targetW = Math.round(this.layout.width * dpr);
      const targetH = Math.round(this.layout.height * dpr);
      this.updateCssScale();
      // L19：dpr 与背板尺寸都没变时直接返回，避免地址栏伸缩时反复重建背板
      if (dpr === this.dpr && this.canvas.width === targetW && this.canvas.height === targetH) return;
      this.dpr = dpr;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.bgCache = null;
    }

    updateCssScale() {
      const w = this.canvas.getBoundingClientRect().width;
      if (w > 0) this.cssScale = w / this.layout.width;
    }

    /** 画布内文字的逻辑字号：至少 minLogical，且换算到屏幕上不小于 minCss 像素（B3）。 */
    fontPx(minLogical, minCss = 12) {
      return Math.max(minLogical, Math.ceil(minCss / Math.max(0.2, this.cssScale)));
    }

    setDarkTheme(dark) {
      if (dark === this.dark) return;
      this.dark = dark;
      this.theme = dark ? CONFIG.THEME.dark : CONFIG.THEME.light;
      this.bgCache = null; // cardCache 的 key 本身带深浅色标记，不用清
    }

    bindEvents() {
      window.addEventListener('resize', () => this.setupHiDPI());
      if (typeof ResizeObserver === 'function') {
        new ResizeObserver(() => this.updateCssScale()).observe(this.canvas);
      }

      // 主题：优先跟随共享层（含手动选择的浅色/深色），否则跟随系统
      const UI = root.ArcadeUI;
      if (UI && typeof UI.onThemeChange === 'function') {
        UI.onThemeChange((dark) => this.setDarkTheme(dark));
      } else if (typeof window.matchMedia === 'function') {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = (e) => this.setDarkTheme(e.matches);
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
        else if (typeof mq.addListener === 'function') mq.addListener(onChange);
      }

      this.canvas.addEventListener('pointermove', (e) => {
        const pt = this.toLogicalCoords(e);
        const hit = this.hitTestTile(pt.x, pt.y);
        this.hoveredTileId = hit ? hit.id : null;
        this.canvas.style.cursor = hit ? 'pointer' : 'default';
      });

      this.canvas.addEventListener('pointerleave', () => {
        this.hoveredTileId = null;
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button > 1) return;
        const pt = this.toLogicalCoords(e);
        const hit = this.hitTestTile(pt.x, pt.y);
        if (hit) {
          this.performPick(hit.id);
        }
      });
    }

    toLogicalCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * this.layout.width,
        y: ((e.clientY - rect.top) / rect.height) * this.layout.height,
      };
    }

    getSlotGeometry() {
      const L = this.layout;
      const count = this.game.maxSlots;
      const totalInnerW = L.width - L.slotPadX * 2 - 20;
      const tileW = Math.min(L.tileW, Math.floor((totalInnerW - L.slotGap * (count - 1)) / count));
      const tileH = Math.round((tileW / L.tileW) * L.tileH);
      const rowW = tileW * count + L.slotGap * (count - 1);
      const startX = Math.round((L.width - rowW) / 2);
      const trayX = startX - 12;
      const trayW = rowW + 24;
      const trayY = L.slotY - 10;
      const trayH = tileH + 22;
      return { count, tileW, tileH, startX, trayX, trayW, trayY, trayH, slotY: L.slotY };
    }

    getTileTargetPos(tile) {
      const L = this.layout;
      if (tile.zone === 'main') {
        return {
          x: L.gridOriginX + tile.gx * L.halfStepX,
          y: L.gridOriginY + tile.gy * L.halfStepY - tile.layer * L.layerLiftY,
          scale: 1,
        };
      }
      if (tile.zone === 'leftStack') {
        return {
          x: L.leftBlindX,
          y: L.blindBaseY - tile.stackIndex * L.blindStepY,
          scale: 1,
        };
      }
      if (tile.zone === 'rightStack') {
        return {
          x: L.rightBlindX,
          y: L.blindBaseY - tile.stackIndex * L.blindStepY,
          scale: 1,
        };
      }
      if (tile.zone === 'staging') {
        return {
          x: L.stagingStartX + tile.stagingCol * L.stagingGapX,
          y: L.stagingY - tile.stagingDepth * 5,
          scale: 0.94,
        };
      }
      if (tile.zone === 'slot') {
        const idx = this.game.slot.indexOf(tile);
        const sg = this.getSlotGeometry();
        return {
          x: sg.startX + Math.max(0, idx) * (sg.tileW + L.slotGap),
          y: sg.slotY,
          scale: sg.tileW / L.tileW,
        };
      }
      return { x: L.width / 2, y: L.slotY, scale: 1 };
    }

    syncAllVisualsInstant() {
      this.visuals.clear();
      this.dyingTiles = [];
      this.particles = [];
      this.floatingTexts = [];
      for (const tile of this.game.tiles) {
        const target = this.getTileTargetPos(tile);
        this.visuals.set(tile.id, {
          x: target.x,
          y: target.y,
          scale: target.scale,
          alpha: 1,
          lift: 0,
          wobble: 0,
        });
      }
    }

    getRenderOrderedTiles() {
      const active = this.game.tiles.filter((t) => t.zone !== 'removed');
      const zoneRank = {
        leftStack: 1,
        rightStack: 1,
        main: 2,
        staging: 3,
        slot: 4,
      };
      active.sort((a, b) => {
        if (zoneRank[a.zone] !== zoneRank[b.zone]) return zoneRank[a.zone] - zoneRank[b.zone];
        if (a.zone === 'main') {
          if (a.layer !== b.layer) return a.layer - b.layer;
          if (a.gy !== b.gy) return a.gy - b.gy;
          return a.gx - b.gx;
        }
        if (a.zone === 'leftStack' || a.zone === 'rightStack') {
          return a.stackIndex - b.stackIndex;
        }
        if (a.zone === 'staging') {
          return a.stagingDepth - b.stagingDepth;
        }
        return this.game.slot.indexOf(a) - this.game.slot.indexOf(b);
      });
      return active;
    }

    hitTestTile(px, py) {
      if (this.game.status !== 'PLAYING') return null;
      const ordered = this.getRenderOrderedTiles();
      const L = this.layout;
      for (let i = ordered.length - 1; i >= 0; i--) {
        const t = ordered[i];
        if (t.zone === 'slot' || t.isBlocked) continue;
        const v = this.visuals.get(t.id);
        if (!v) continue;
        const w = L.tileW * v.scale;
        const h = L.tileH * v.scale;
        if (px >= v.x && px <= v.x + w && py >= v.y - v.lift && py <= v.y - v.lift + h) {
          return t;
        }
      }
      return null;
    }

    performPick(tileId) {
      const res = this.game.pickTile(tileId);
      if (!res.ok) return res;

      this.hintTileId = null;
      this.audio.playPick();

      const sg = this.getSlotGeometry();
      if (res.matchedTiles.length > 0) {
        this.comboCount++;
        this.comboResetTimer = 2.6;
        this.audio.playMatch(this.comboCount);

        // Animate matched 3 tiles popping in the slot
        const targetX = sg.startX + Math.max(0, res.insertIdx - 1) * (sg.tileW + this.layout.slotGap);
        for (const mt of res.matchedTiles) {
          const v = this.visuals.get(mt.id) || { x: targetX, y: sg.slotY, scale: 1 };
          this.dyingTiles.push({
            tile: mt,
            x: v.x,
            y: v.y,
            tx: targetX,
            ty: sg.slotY,
            scale: v.scale,
            age: 0,
            duration: 0.24,
          });
        }
        this.spawnBurst(targetX + sg.tileW / 2, sg.slotY + sg.tileH / 2, res.tile.type);
        this.floatingTexts.push({
          text: this.comboCount > 1 ? `连消 ×${this.comboCount}` : '消除！',
          x: targetX + sg.tileW / 2,
          y: sg.slotY - 8,
          age: 0,
          duration: 0.75,
        });
      } else if (this.game.slot.length === this.game.maxSlots - 1 && this.game.status === 'PLAYING') {
        this.audio.playWarning();
      }

      if (this.game.status === 'WON') {
        this.settings.autoPlay = false;
        this.audio.playWin();
        for (let i = 0; i < 4; i++) {
          this.spawnBurst(140 + i * 130, 240 + (i % 2) * 80, 'bell', 18);
        }
      } else if (this.game.status === 'LOST') {
        this.settings.autoPlay = false;
        this.audio.playLose();
      }

      this.emitState();
      return res;
    }

    useRemoveThree() {
      const res = this.game.useRemoveThree();
      if (res.ok) {
        this.hintTileId = null;
        this.audio.playProp();
        this.emitState();
      }
      return res;
    }

    useUndo() {
      const res = this.game.useUndo();
      if (res.ok) {
        this.hintTileId = null;
        this.audio.playProp();
        this.emitState();
      }
      return res;
    }

    useShuffle() {
      const res = this.game.useShuffle();
      if (res.ok) {
        this.hintTileId = null;
        this.audio.playProp();
        for (const t of this.game.tiles) {
          if (t.zone === 'main' || t.zone === 'leftStack' || t.zone === 'rightStack') {
            const v = this.visuals.get(t.id);
            if (v) v.wobble = 1;
          }
        }
        this.emitState();
      }
      return res;
    }

    triggerHint() {
      const rec = this.game.recommendBestMove();
      if (!rec) return null;
      this.hintTileId = rec.tile.id;
      this.hintPulse = 0;
      this.callbacks.onHint?.(rec);
      return rec;
    }

    resetLevel(levelId, customConfig = null) {
      this.settings.autoPlay = false;
      this.hintTileId = null;
      this.comboCount = 0;
      if (this.pendingMaxSlots !== null) {
        this.settings.maxSlots = this.pendingMaxSlots;
        this.pendingMaxSlots = null;
      }
      this.game.resetLevel(levelId, { customConfig });
      this.game.setMaxSlots(this.settings.maxSlots);
      this.bgCache = null;
      this.syncAllVisualsInstant();
      this.emitState();
    }

    /**
     * L4：卡槽容量。对局还没动过时立即生效；进行中（或已结束）则记为“下一局生效”，
     * 这样既不会因为调小而软锁，也堵住了失败后调大卡槽“复活”的路径。
     * @returns {'now'|'next'}
     */
    setMaxSlots(n) {
      const v = Math.max(7, Math.min(9, Number(n) || 7));
      if (this.game.status === 'PLAYING' && this.game.moves === 0) {
        this.settings.maxSlots = v;
        this.pendingMaxSlots = null;
        this.game.setMaxSlots(v);
        this.bgCache = null;
        this.emitState();
        return 'now';
      }
      this.pendingMaxSlots = v === this.game.maxSlots ? null : v;
      this.emitState();
      return this.pendingMaxSlots === null ? 'now' : 'next';
    }

    updateSettings(patch) {
      const { maxSlots, ...rest } = patch;
      Object.assign(this.settings, rest);
      this.audio.enabled = this.settings.sfxEnabled;
      this.game.unlimitedProps = this.settings.unlimitedProps;
      if (maxSlots !== undefined) {
        this.setMaxSlots(maxSlots);
        return;
      }
      this.emitState();
    }

    emitState() {
      const blinds = this.game.getBlindRemaining();
      this.callbacks.onStateChange?.({
        levelId: this.game.levelId,
        levelConfig: this.game.levelConfig,
        status: this.game.status,
        remaining: this.game.getBoardCount(),
        total: this.game.tiles.length,
        clickableCount: this.game.getClickableTiles().length,
        slotCount: this.game.slot.length,
        maxSlots: this.game.maxSlots,
        pendingMaxSlots: this.pendingMaxSlots,
        onSolutionPath: this.game.onSolutionPath,
        blindLeft: blinds.left,
        blindRight: blinds.right,
        props: { ...this.game.props },
        unlimitedProps: this.game.unlimitedProps,
        hasHistory: this.game.history.length > 0,
        hasSolutionProof: Array.isArray(this.game.solutionOrder),
        autoPlay: this.settings.autoPlay,
        moves: this.game.moves,
        matchesCleared: this.game.matchesCleared,
      });
    }

    spawnBurst(cx, cy, typeId, count = 14) {
      const typeInfo = CONFIG.TILE_TYPES.find((t) => t.id === typeId);
      const baseColor = typeInfo ? typeInfo.color : '#22c55e';
      const colors = [baseColor, '#ffd43b', '#ffffff', '#69db7c'];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 90 + Math.random() * 190;
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          size: 3.5 + Math.random() * 4,
          color: colors[i % colors.length],
          age: 0,
          maxAge: 0.35 + Math.random() * 0.28,
        });
      }
    }

    stepAnimations(dtSec) {
      this.hintPulse += dtSec * 5;

      if (this.comboResetTimer > 0) {
        this.comboResetTimer -= dtSec;
        if (this.comboResetTimer <= 0) this.comboCount = 0;
      }

      // Optional Auto-Play demo driven by heuristic AI solver
      if (this.settings.autoPlay && this.game.status === 'PLAYING') {
        this.autoPlayTimer += dtSec;
        if (this.autoPlayTimer >= 0.26) {
          this.autoPlayTimer = 0;
          const rec = this.game.recommendBestMove();
          if (rec && !rec.isDanger) {
            this.performPick(rec.tile.id);
          } else {
            this.settings.autoPlay = false;
            this.callbacks.onHint?.(rec || { reason: '没有安全的步了', isDanger: true });
            this.emitState();
          }
        }
      }

      // Exponential spring smoothing for every tile
      for (const tile of this.game.tiles) {
        if (tile.zone === 'removed') continue;
        const target = this.getTileTargetPos(tile);
        let v = this.visuals.get(tile.id);
        if (!v) {
          v = { x: target.x, y: target.y, scale: target.scale, alpha: 1, lift: 0, wobble: 0 };
          this.visuals.set(tile.id, v);
        }

        const speedLambda = tile.zone === 'slot' ? 22 : 18;
        v.x = damp(v.x, target.x, speedLambda, dtSec);
        v.y = damp(v.y, target.y, speedLambda, dtSec);
        v.scale = damp(v.scale, target.scale, 20, dtSec);

        const targetLift =
          !tile.isBlocked && tile.id === this.hoveredTileId && tile.zone !== 'slot' ? 4.5 : 0;
        v.lift = damp(v.lift, targetLift, 24, dtSec);
        if (v.wobble > 0.001) {
          v.wobble = Math.max(0, v.wobble - dtSec * 3.2);
        }
      }

      // Match-3 pop animations
      for (const d of this.dyingTiles) {
        d.age += dtSec;
        d.x = damp(d.x, d.tx, 26, dtSec);
        d.y = damp(d.y, d.ty, 26, dtSec);
      }
      this.dyingTiles = this.dyingTiles.filter((d) => d.age < d.duration);

      // Particles
      for (const p of this.particles) {
        p.age += dtSec;
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
        p.vy += 420 * dtSec;
      }
      this.particles = this.particles.filter((p) => p.age < p.maxAge);

      // Floating match texts
      for (const ft of this.floatingTexts) {
        ft.age += dtSec;
        ft.y -= 36 * dtSec;
      }
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.age < ft.duration);
    }

    /** 静态背景（底色、点阵、暂存区虚线位、卡槽托盘）烘焙进一张离屏画布。 */
    getBackground() {
      const dpr = this.dpr || 1;
      const key = `${this.dark ? 1 : 0}|${dpr}|${this.game.maxSlots}`;
      if (this.bgCache && this.bgCache.key === key) return this.bgCache.canvas;

      const L = this.layout;
      const T = this.theme;
      const off = document.createElement('canvas');
      off.width = Math.round(L.width * dpr);
      off.height = Math.round(L.height * dpr);
      const c = off.getContext('2d');
      c.scale(dpr, dpr);

      c.fillStyle = T.bg;
      c.fillRect(0, 0, L.width, L.height);

      // 稀疏点阵纹理
      c.fillStyle = T.dots;
      for (let y = 18, row = 0; y < L.height; y += 28, row++) {
        for (let x = 14 + (row % 2) * 14; x < L.width; x += 28) {
          c.beginPath();
          c.arc(x, y, 1.6, 0, Math.PI * 2);
          c.fill();
        }
      }

      // 暂存区：三个虚线槽位（不写文字，槽位本身已经自解释）
      c.lineWidth = 1.5;
      c.setLineDash([5, 4]);
      for (let col = 0; col < 3; col++) {
        const sx = L.stagingStartX + col * L.stagingGapX;
        c.fillStyle = T.slotFill;
        c.strokeStyle = T.slotDash;
        c.beginPath();
        c.roundRect(sx, L.stagingY, L.tileW * 0.94, L.tileH * 0.94, 9);
        c.fill();
        c.stroke();
      }
      c.setLineDash([]);

      // 卡槽：圆角浅色托盘 + 虚线槽位
      const sg = this.getSlotGeometry();
      c.fillStyle = T.shadow;
      c.beginPath();
      c.roundRect(sg.trayX, sg.trayY + 2, sg.trayW, sg.trayH, 16);
      c.fill();
      c.fillStyle = T.trayFill;
      c.strokeStyle = T.trayLine;
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(sg.trayX, sg.trayY, sg.trayW, sg.trayH, 16);
      c.fill();
      c.stroke();

      c.setLineDash([5, 4]);
      for (let i = 0; i < sg.count; i++) {
        const sx = sg.startX + i * (sg.tileW + L.slotGap);
        c.fillStyle = T.slotFill;
        c.strokeStyle = T.slotDash;
        c.beginPath();
        c.roundRect(sx, sg.slotY, sg.tileW, sg.tileH, 8);
        c.fill();
        c.stroke();
      }
      c.setLineDash([]);

      this.bgCache = { key, canvas: off };
      return off;
    }

    drawBackground(ctx) {
      const L = this.layout;
      ctx.drawImage(this.getBackground(), 0, 0, L.width, L.height);

      // 卡槽只剩一格时，托盘描边变红提醒
      const danger = this.game.status === 'PLAYING' && this.game.slot.length >= this.game.maxSlots - 1;
      if (danger) {
        const sg = this.getSlotGeometry();
        ctx.save();
        ctx.strokeStyle = this.theme.danger;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(sg.trayX, sg.trayY, sg.trayW, sg.trayH, 16);
        ctx.stroke();
        ctx.restore();
      }
    }

    /** 两侧牌堆的剩余数量：画在堆下方的计数徽标（V13），字号保证手机上也看得清。 */
    drawBlindBadges(ctx) {
      const blinds = this.game.getBlindRemaining();
      if (!blinds.left && !blinds.right) return;
      const L = this.layout;
      const T = this.theme;
      const fs = this.fontPx(22, 12);
      const h = Math.round(fs * 1.3);
      ctx.save();
      ctx.font = `700 ${fs}px ${CONFIG.CANVAS_FONT_NUM}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const draw = (count, x) => {
        if (!count) return;
        const text = String(count);
        const w = Math.max(h, ctx.measureText(text).width + h * 0.7);
        const cx = x + L.tileW / 2;
        const cy = L.blindBaseY + L.tileH + 10 + h / 2;
        ctx.fillStyle = T.accent;
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
        ctx.fill();
        ctx.fillStyle = T.onAccent;
        ctx.fillText(text, cx, cy + 1);
      };
      draw(blinds.left, L.leftBlindX);
      draw(blinds.right, L.rightBlindX);
      ctx.restore();
    }

    /** 去饱和后的图标（被压牌用），每种图标只算一次。 */
    getGrayIcon(typeId, dpr) {
      const key = `${typeId}@${dpr}`;
      if (this.grayIconCache.has(key)) return this.grayIconCache.get(key);
      const src = Icons.getIconCanvas(typeId, dpr);
      const off = document.createElement('canvas');
      off.width = src.width;
      off.height = src.height;
      const c = off.getContext('2d');
      c.drawImage(src, 0, 0);
      c.globalCompositeOperation = 'saturation';
      c.globalAlpha = 0.7;
      c.fillStyle = 'hsl(0, 0%, 50%)';
      c.fillRect(0, 0, off.width, off.height);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(src, 0, 0);
      this.grayIconCache.set(key, off);
      return off;
    }

    /**
     * 牌面离屏缓存（B5）：白色圆角卡 + 2px 中性灰底边 + 一级柔影，图标居中。
     * 被压牌：图标去饱和，再整体覆盖 55% 背景色（偏亮，不再压深色蒙版）。
     * key 结构保持：类型 | 是否被压 | xray | 深色 | dpr。
     */
    getCardSprite(typeId, isBlocked, xrayMode) {
      const dpr = Math.max(2, Math.ceil(this.dpr || 2));
      const key = `${typeId}|${isBlocked ? 1 : 0}|${xrayMode ? 1 : 0}|${this.dark ? 1 : 0}|${dpr}`;
      if (this.cardCache.has(key)) return this.cardCache.get(key);

      const L = this.layout;
      const T = this.theme;
      const pad = 4; // room for shadow
      const w = L.tileW;
      const h = L.tileH;
      const edge = 2.5;
      const radius = 9;

      const off = document.createElement('canvas');
      off.width = Math.ceil((w + pad * 2) * dpr);
      off.height = Math.ceil((h + pad * 2) * dpr);
      const c = off.getContext('2d');
      c.scale(dpr, dpr);
      c.translate(pad, pad);

      // 一级柔影：rgba(0,0,0,.12)，偏移 (0, 2)
      c.fillStyle = T.shadow;
      c.beginPath();
      c.roundRect(0, 2, w, h, radius);
      c.fill();

      // 中性灰底边
      c.fillStyle = T.cardEdge;
      c.beginPath();
      c.roundRect(0, 0, w, h, radius);
      c.fill();

      // 白色牌面
      c.fillStyle = T.card;
      c.strokeStyle = T.cardLine;
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(0.5, 0.5, w - 1, h - edge - 0.5, radius - 0.5);
      c.fill();
      c.stroke();

      const iconCanvas = isBlocked ? this.getGrayIcon(typeId, dpr) : Icons.getIconCanvas(typeId, dpr);
      const iconSize = Math.min(w - 8, h - edge - 8);
      c.drawImage(iconCanvas, (w - iconSize) / 2, (h - edge - iconSize) / 2, iconSize, iconSize);

      if (isBlocked) {
        c.fillStyle = xrayMode ? T.blockedVeilXray : T.blockedVeil;
        c.beginPath();
        c.roundRect(0, 0, w, h, radius);
        c.fill();
      }

      const entry = { canvas: off, pad };
      this.cardCache.set(key, entry);
      return entry;
    }

    drawTileCard(ctx, tile, x, y, scale, extraAlpha = 1, wobble = 0) {
      const L = this.layout;
      const w = L.tileW * scale;
      const h = L.tileH * scale;
      const radius = 9 * scale;

      // In X-Ray mode, make blocking upper tiles translucent so lower layers shine through
      let alpha = extraAlpha;
      if (this.settings.xrayMode && tile.zone !== 'slot' && !tile.isBlocked) {
        alpha *= 0.56;
      }

      const cached = this.getCardSprite(tile.type, tile.isBlocked, this.settings.xrayMode);
      const padScaled = cached.pad * scale;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (wobble > 0) {
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.translate(cx, cy);
        ctx.rotate(Math.sin(wobble * Math.PI * 4) * 0.12 * wobble);
        ctx.translate(-cx, -cy);
      }

      // Single GPU-accelerated blit per tile for effortless 240 FPS with 210+ tiles
      ctx.drawImage(
        cached.canvas,
        x - padScaled,
        y - padScaled,
        w + padScaled * 2,
        h + padScaled * 2
      );

      // Hover highlight
      if (!tile.isBlocked && tile.id === this.hoveredTileId && tile.zone !== 'slot') {
        ctx.strokeStyle = this.theme.accent;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(x - 1, y - 1, w + 2, h + 2, radius + 1);
        ctx.stroke();
      }

      // Hint pulsing aura
      if (tile.id === this.hintTileId && !tile.isBlocked) {
        ctx.globalAlpha = alpha * (0.55 + 0.45 * Math.sin(this.hintPulse));
        ctx.strokeStyle = this.theme.hint;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.roundRect(x - 3, y - 3, w + 6, h + 6, radius + 3);
        ctx.stroke();
      }

      // Optional DAG occlusion count badge (X-Ray / debug mode)
      if ((this.settings.showOcclusionCount || this.settings.xrayMode) && tile.zone !== 'slot') {
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = tile.isBlocked ? '#0284c7' : '#16a34a';
        ctx.beginPath();
        ctx.roundRect(x + w - 18 * scale, y + 2 * scale, 16 * scale, 13 * scale, 4 * scale);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(9 * scale)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(tile.blockedByCount), x + w - 10 * scale, y + 8.5 * scale);
      }

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      this.drawBackground(ctx);

      const ordered = this.getRenderOrderedTiles();
      for (const tile of ordered) {
        const v = this.visuals.get(tile.id);
        if (!v) continue;
        this.drawTileCard(ctx, tile, v.x, v.y - v.lift, v.scale, v.alpha, v.wobble);
      }

      this.drawBlindBadges(ctx);

      // Dying matched-3 pop cards
      for (const d of this.dyingTiles) {
        const p = d.age / d.duration;
        const popScale = d.scale * (1 + Math.sin(p * Math.PI) * 0.25) * (1 - p * 0.45);
        const alpha = Math.max(0, 1 - p);
        this.drawTileCard(ctx, d.tile, d.x, d.y, popScale, alpha, 0);
      }

      // Starburst particles
      for (const p of this.particles) {
        const alpha = Math.max(0, 1 - p.age / p.maxAge);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating match text
      if (this.floatingTexts.length) {
        const fs = this.fontPx(18, 13);
        ctx.save();
        ctx.font = `700 ${fs}px ${CONFIG.CANVAS_FONT}`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, fs * 0.22);
        ctx.strokeStyle = this.theme.floatStroke;
        ctx.fillStyle = this.theme.floatText;
        for (const ft of this.floatingTexts) {
          ctx.globalAlpha = Math.max(0, 1 - ft.age / ft.duration);
          ctx.strokeText(ft.text, ft.x, ft.y);
          ctx.fillText(ft.text, ft.x, ft.y);
        }
        ctx.restore();
      }
    }

    startLoop() {
      this.lastFrameTs = performance.now();
      this.lastRenderedTs = this.lastFrameTs;
      this.nextFrameDueTs = 0;

      const tick = (now) => {
        this.rafId = requestAnimationFrame(tick);

        if (this.settings.fpsCap > 0) {
          const minInterval = 1000 / this.settings.fpsCap;
          if (!this.nextFrameDueTs) this.nextFrameDueTs = now;
          if (now + 1.6 < this.nextFrameDueTs) return;
          this.nextFrameDueTs += minInterval;
          if (this.nextFrameDueTs < now - minInterval) {
            this.nextFrameDueTs = now + minInterval;
          }
        } else {
          this.nextFrameDueTs = 0;
        }

        const rawDt = now - this.lastFrameTs;
        this.lastFrameTs = now;
        this.lastRenderedTs = now;

        if (rawDt > 0 && rawDt < 500) {
          this.lastDtMs = rawDt;
          const fps = 1000 / rawDt;
          this.fpsSmoothed = this.fpsSmoothed ? lerp(this.fpsSmoothed, fps, 0.12) : fps;
          this.frameTimes.push(rawDt);
          if (this.frameTimes.length > this.maxFrameHistory) this.frameTimes.shift();
        }

        const dtSec = Math.min(rawDt, CONFIG.MAX_DT_MS) / 1000;
        this.stepAnimations(dtSec);
        this.render();

        this.callbacks.onFrame?.({
          fps: this.fpsSmoothed,
          frameTimeMs: this.lastDtMs,
          frameTimes: this.frameTimes,
        });
      };

      this.rafId = requestAnimationFrame(tick);
    }
  }

  ns.SheepCanvasEngine = SheepCanvasEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
