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

  /**
   * 240Hz-native Canvas renderer & interaction loop for Sheep-a-Sheep.
   * All tile motions, slot sliding, card flips, meadow grass sway, and match-3
   * bursts are driven purely by continuous deltaTime (zero frame-rate coupling).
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

      this.systemDark =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;

      this.game = new Board.SheepGameState({
        levelId: 'level1',
        maxSlots: this.settings.maxSlots,
        unlimitedProps: this.settings.unlimitedProps,
      });

      // Visual state per tile ID: { x, y, scale, alpha, rotation, arcBoost }
      this.visuals = new Map();
      this.cardCache = new Map();
      this.dyingTiles = []; // tiles currently playing match-3 pop animation
      this.particles = [];
      this.floatingTexts = [];
      this.hoveredTileId = null;
      this.hintTileId = null;
      this.hintPulse = 0;
      this.comboCount = 0;
      this.comboResetTimer = 0;
      this.autoPlayTimer = 0;
      this.grassTime = 0;
      this.overlayButtons = [];

      // Telemetry
      this.rafId = 0;
      this.lastFrameTs = 0;
      this.lastRenderedTs = 0;
      this.fpsSmoothed = 0;
      this.lastDtMs = 16.67;
      this.frameTimes = [];
      this.maxFrameHistory = 96;

      this.grassTufts = this.createGrassTufts();
      this.setupHiDPI();
      this.syncAllVisualsInstant();
      this.bindEvents();
      this.startLoop();
      this.emitState();
    }

    createGrassTufts() {
      const tufts = [];
      const rng = Board.createRng(20261128);
      for (let i = 0; i < 24; i++) {
        tufts.push({
          x: 24 + rng() * (this.layout.width - 48),
          y: 28 + rng() * (this.layout.height - 150),
          phase: rng() * Math.PI * 2,
          scale: 0.7 + rng() * 0.55,
        });
      }
      return tufts;
    }

    setupHiDPI() {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.dpr = dpr;
      this.canvas.width = Math.round(this.layout.width * dpr);
      this.canvas.height = Math.round(this.layout.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    bindEvents() {
      window.addEventListener('resize', () => this.setupHiDPI());

      // Respect modern-web-guidance dark-mode rule: listen to matchMedia change event
      if (typeof window.matchMedia === 'function') {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = (e) => {
          this.systemDark = e.matches;
        };
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
        else if (typeof mq.addListener === 'function') mq.addListener(onChange);
      }

      this.canvas.addEventListener('pointermove', (e) => {
        const pt = this.toLogicalCoords(e);
        const hit = this.hitTestTile(pt.x, pt.y);
        this.hoveredTileId = hit ? hit.id : null;

        const overBtn = this.hitTestOverlayButton(pt.x, pt.y);
        this.canvas.style.cursor = hit || overBtn ? 'pointer' : 'default';
      });

      this.canvas.addEventListener('pointerleave', () => {
        this.hoveredTileId = null;
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button > 1) return;
        const pt = this.toLogicalCoords(e);

        // Handle victory / defeat overlay CTA buttons first
        const btn = this.hitTestOverlayButton(pt.x, pt.y);
        if (btn) {
          btn.onClick();
          return;
        }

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

    hitTestOverlayButton(px, py) {
      for (const b of this.overlayButtons) {
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
          return b;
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
          text: this.comboCount > 1 ? `三消 ×${this.comboCount}!` : '+3 消除!',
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
      this.game.resetLevel(levelId, { customConfig });
      this.syncAllVisualsInstant();
      this.emitState();
    }

    updateSettings(patch) {
      Object.assign(this.settings, patch);
      this.audio.enabled = this.settings.sfxEnabled;
      this.game.unlimitedProps = this.settings.unlimitedProps;
      if (patch.maxSlots !== undefined) {
        this.game.setMaxSlots(patch.maxSlots);
      }
      this.emitState();
    }

    emitState() {
      const blinds = this.game.getBlindRemaining();
      this.callbacks.onStateChange?.({
        levelId: this.game.levelId,
        levelConfig: this.game.levelConfig,
        status: this.game.status,
        remaining: this.game.getRemainingBoardCount(),
        total: this.game.tiles.length,
        clickableCount: this.game.getClickableTiles().length,
        slotCount: this.game.slot.length,
        maxSlots: this.game.maxSlots,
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
      const colors = [baseColor, '#facc15', '#ffffff', '#4ade80'];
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
      this.grassTime += dtSec;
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
            this.callbacks.onHint?.(rec || { reason: '已无安全步，请尝试道具', isDanger: true });
            this.emitState();
          }
        }
      }

      // 240Hz exponential spring smoothing for every tile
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

    drawMeadowBackground(ctx) {
      const L = this.layout;
      const grad = ctx.createLinearGradient(0, 0, 0, L.height);
      if (this.systemDark) {
        grad.addColorStop(0, '#1e3222');
        grad.addColorStop(1, '#152419');
      } else {
        grad.addColorStop(0, '#c8ef96');
        grad.addColorStop(1, '#a7df6b');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, L.width, L.height);

      // Soft decorative grass tufts swaying smoothly at 240Hz
      ctx.save();
      ctx.strokeStyle = this.systemDark ? 'rgba(134, 239, 172, 0.16)' : 'rgba(63, 125, 32, 0.22)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const tuft of this.grassTufts) {
        const sway = Math.sin(this.grassTime * 2.2 + tuft.phase) * 3.5;
        const s = tuft.scale;
        ctx.beginPath();
        ctx.moveTo(tuft.x, tuft.y);
        ctx.quadraticCurveTo(tuft.x - 4 * s + sway, tuft.y - 8 * s, tuft.x - 6 * s + sway, tuft.y - 12 * s);
        ctx.moveTo(tuft.x, tuft.y);
        ctx.quadraticCurveTo(tuft.x + sway, tuft.y - 9 * s, tuft.x + 1 * s + sway, tuft.y - 14 * s);
        ctx.moveTo(tuft.x, tuft.y);
        ctx.quadraticCurveTo(tuft.x + 5 * s + sway, tuft.y - 8 * s, tuft.x + 7 * s + sway, tuft.y - 11 * s);
        ctx.stroke();
      }
      ctx.restore();

      // Subtle labels for blind stacks & staging tray
      ctx.save();
      ctx.font = '700 11px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = this.systemDark ? 'rgba(226, 232, 240, 0.55)' : 'rgba(38, 83, 24, 0.65)';
      const blinds = this.game.getBlindRemaining();
      if (blinds.left > 0) {
        ctx.fillText(`左盲堆 (${blinds.left})`, L.leftBlindX + L.tileW / 2, L.blindBaseY + L.tileH + 18);
      }
      if (blinds.right > 0) {
        ctx.fillText(`右盲堆 (${blinds.right})`, L.rightBlindX + L.tileW / 2, L.blindBaseY + L.tileH + 18);
      }

      // Staging area subtle slots
      for (let col = 0; col < 3; col++) {
        const sx = L.stagingStartX + col * L.stagingGapX;
        ctx.fillStyle = this.systemDark ? 'rgba(15, 23, 42, 0.28)' : 'rgba(255, 255, 255, 0.34)';
        ctx.strokeStyle = this.systemDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(63, 125, 32, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.roundRect(sx, L.stagingY, L.tileW * 0.94, L.tileH * 0.94, 9);
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillText('移出 3 张暂存区', L.width / 2, L.stagingY + L.tileH * 0.94 + 14);
      ctx.restore();
    }

    drawSlotTrough(ctx) {
      const sg = this.getSlotGeometry();
      const L = this.layout;
      const danger = this.game.slot.length >= this.game.maxSlots - 1 && this.game.status === 'PLAYING';

      ctx.save();
      // Wooden fence trough outer box
      ctx.fillStyle = this.systemDark ? '#4a311c' : '#9c6633';
      ctx.strokeStyle = danger ? '#ef4444' : this.systemDark ? '#7c5330' : '#6f451d';
      ctx.lineWidth = danger ? 3 : 2.5;
      ctx.beginPath();
      ctx.roundRect(sg.trayX, sg.trayY, sg.trayW, sg.trayH, 14);
      ctx.fill();
      ctx.stroke();

      // Inner recessed trough
      ctx.fillStyle = this.systemDark ? '#322012' : '#c69258';
      ctx.beginPath();
      ctx.roundRect(sg.trayX + 6, sg.trayY + 6, sg.trayW - 12, sg.trayH - 12, 10);
      ctx.fill();

      // Individual slot markers
      for (let i = 0; i < sg.count; i++) {
        const sx = sg.startX + i * (sg.tileW + L.slotGap);
        ctx.fillStyle = this.systemDark ? 'rgba(0,0,0,0.25)' : 'rgba(111, 69, 29, 0.18)';
        ctx.beginPath();
        ctx.roundRect(sx, sg.slotY, sg.tileW, sg.tileH, 8);
        ctx.fill();
      }
      ctx.restore();
    }

    getCardSprite(typeId, isBlocked, xrayMode) {
      const dpr = Math.max(2, Math.ceil(this.dpr || 2));
      const key = `${typeId}|${isBlocked ? 1 : 0}|${xrayMode ? 1 : 0}|${this.systemDark ? 1 : 0}|${dpr}`;
      if (this.cardCache.has(key)) return this.cardCache.get(key);

      const L = this.layout;
      const pad = 4; // room for shadow & stroke
      const w = L.tileW;
      const h = L.tileH;
      const lip = 6;
      const radius = 9;
      const typeInfo = CONFIG.TILE_TYPES.find((t) => t.id === typeId) || CONFIG.TILE_TYPES[0];

      const off = document.createElement('canvas');
      off.width = Math.ceil((w + pad * 2) * dpr);
      off.height = Math.ceil((h + pad * 2) * dpr);
      const c = off.getContext('2d');
      c.scale(dpr, dpr);
      c.translate(pad, pad);

      // Drop shadow
      c.fillStyle = 'rgba(0, 0, 0, 0.2)';
      c.beginPath();
      c.roundRect(1, 3, w, h, radius);
      c.fill();

      // Classic green underside base lip
      c.fillStyle = isBlocked
        ? this.systemDark ? '#274429' : '#4a7a36'
        : this.systemDark ? '#3a7a3e' : '#5ea832';
      c.strokeStyle = this.systemDark ? '#1a2e1c' : '#2d5918';
      c.lineWidth = 1.6;
      c.beginPath();
      c.roundRect(0, 0, w, h, radius);
      c.fill();
      c.stroke();

      // Cream top face
      c.fillStyle = this.systemDark ? '#e8eedf' : '#f8fced';
      c.beginPath();
      c.roundRect(1, 1, w - 2, h - lip, radius - 1);
      c.fill();

      // Pastel inner tint
      c.fillStyle = typeInfo.bg;
      c.beginPath();
      c.roundRect(4, 4, w - 8, h - lip - 6, 6);
      c.fill();

      // Crisp cached vector icon
      const iconCanvas = Icons.getIconCanvas(typeId, dpr);
      const iconSize = Math.min(w - 10, h - lip - 7);
      c.drawImage(iconCanvas, (w - iconSize) / 2, (h - lip - iconSize) / 2 + 1, iconSize, iconSize);

      // Dim overlay for blocked tiles
      if (isBlocked) {
        c.fillStyle = xrayMode ? 'rgba(15, 23, 42, 0.24)' : 'rgba(15, 23, 42, 0.48)';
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
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(x - 1, y - 1, w + 2, h + 2, radius + 1);
        ctx.stroke();
      }

      // AI Hint golden pulsing aura
      if (tile.id === this.hintTileId && !tile.isBlocked) {
        const pulse = 0.55 + 0.45 * Math.sin(this.hintPulse);
        ctx.strokeStyle = `rgba(245, 158, 11, ${pulse})`;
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

    drawEndOverlay(ctx) {
      this.overlayButtons = [];
      if (this.game.status === 'PLAYING') return;

      const L = this.layout;
      const won = this.game.status === 'WON';

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.fillRect(0, 0, L.width, L.height);

      const cardW = 360;
      const cardH = 228;
      const cx = (L.width - cardW) / 2;
      const cy = (L.height - cardH) / 2 - 20;

      ctx.fillStyle = this.systemDark ? '#1e242c' : '#ffffff';
      ctx.strokeStyle = won ? '#22c55e' : '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cardW, cardH, 18);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = won ? '#16a34a' : '#dc2626';
      ctx.font = '800 24px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(won ? '加入羊群！通关成功' : '卡槽已满 · 挑战失败', L.width / 2, cy + 52);

      ctx.fillStyle = this.systemDark ? '#cbd5e1' : '#475569';
      ctx.font = '500 14px system-ui, -apple-system, "PingFang SC", sans-serif';
      const sub = won
        ? this.game.levelId === 'level1'
          ? '第一关轻松热身完成，准备好迎接第二关了吗？'
          : `共走 ${this.game.moves} 步，消除 ${this.game.matchesCleared} 组三消！`
        : `剩余 ${this.game.getRemainingBoardCount()} 张牌 · 可用撤回/移出救场或切换「保底必有解」`;
      ctx.fillText(sub, L.width / 2, cy + 92);

      // Action buttons inside canvas
      const buttons = [];
      if (won && this.game.levelId === 'level1') {
        buttons.push({
          label: '挑战第二关（经典随机）',
          primary: true,
          onClick: () => this.callbacks.onRequestLevel?.('level2-classic'),
        });
        buttons.push({
          label: '进入第二关（必有解）',
          primary: false,
          onClick: () => this.callbacks.onRequestLevel?.('level2-solvable'),
        });
      } else {
        buttons.push({
          label: '再来一局',
          primary: true,
          onClick: () => this.resetLevel(this.game.levelId),
        });
        if (!won && this.game.levelId === 'level2-classic') {
          buttons.push({
            label: '试玩算法必有解关',
            primary: false,
            onClick: () => this.callbacks.onRequestLevel?.('level2-solvable'),
          });
        }
      }

      const btnW = buttons.length === 1 ? 180 : 154;
      const btnH = 42;
      const gap = 14;
      const totalW = btnW * buttons.length + gap * (buttons.length - 1);
      const startX = (L.width - totalW) / 2;
      const btnY = cy + 148;

      buttons.forEach((b, i) => {
        const bx = startX + i * (btnW + gap);
        ctx.fillStyle = b.primary ? '#2e7d32' : this.systemDark ? '#334155' : '#e2e8f0';
        ctx.beginPath();
        ctx.roundRect(bx, btnY, btnW, btnH, 10);
        ctx.fill();

        ctx.fillStyle = b.primary ? '#ffffff' : this.systemDark ? '#f1f5f9' : '#1e293b';
        ctx.font = '700 13px system-ui, -apple-system, "PingFang SC", sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, bx + btnW / 2, btnY + btnH / 2);

        this.overlayButtons.push({ x: bx, y: btnY, w: btnW, h: btnH, onClick: b.onClick });
      });

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      this.drawMeadowBackground(ctx);
      this.drawSlotTrough(ctx);

      const ordered = this.getRenderOrderedTiles();
      for (const tile of ordered) {
        const v = this.visuals.get(tile.id);
        if (!v) continue;
        this.drawTileCard(ctx, tile, v.x, v.y - v.lift, v.scale, v.alpha, v.wobble);
      }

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

      // Floating "+3 消除!" text
      for (const ft of this.floatingTexts) {
        const alpha = Math.max(0, 1 - ft.age / ft.duration);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 16px system-ui, -apple-system, "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = '#15803d';
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      this.drawEndOverlay(ctx);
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
