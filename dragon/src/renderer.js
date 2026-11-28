(function (root) {
  'use strict';

  const ns = (root.DragonHighFPS = root.DragonHighFPS || {});
  const { CONFIG, Simulation, Sprites, DragonAudio } = ns;

  /**
   * 240Hz-native Guofeng Canvas renderer & VFX engine for Summon the Dragon.
   * Features:
   * - Seamless tiled watercolor pond textures + drifting dual-layer sunlit water caustics
   * - Dynamic level-scaled expanding pond arena border + golden expansion shockwaves + corner mini-map
   * - Tapered water wake ribbons, Dash ghost afterimages, Shield sacred lotus mandala, Magnet vortex streams
   * - Swallow homing spirit orbs, evolution shockwaves + floating lotus petals + Guofeng evolution banner
   */
  class DragonCanvasEngine {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.callbacks = callbacks;
      this.audio = new DragonAudio();
      this.layout = CONFIG.CANVAS_LAYOUT;

      this.settings = {
        xrayMode: false,
        showLevelBadges: true,
        virtualJoystick: false,
        unlimitedSkills: false,
        noDowngrade: false,
        sfxEnabled: true,
        autoPlay: false,
        fpsCap: 60, // Default locked 60 FPS for steady pacing & low power (unlockable in workbench)
      };

      this.systemDark =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;

      this.game = new Simulation.DragonGameState({
        modeId: 'fair',
        unlimitedSkills: this.settings.unlimitedSkills,
        noDowngrade: this.settings.noDowngrade,
      });

      // Rich pond world scenery distributed across the full 4800x4800 expandable lake!
      this.lilyPads = this.createLilyPads();
      this.fireflies = this.createFireflies();

      // VFX pools
      this.ripples = [];
      this.particles = [];
      this.petals = [];
      this.spiritOrbs = []; // Homing wisps sucked into player on swallow
      this.afterimages = []; // Translucent ghost trail during Dash
      this.shockwaves = []; // Multi-ring evolution & arena-expansion shockwaves
      this.floatingTexts = [];
      this.banner = null; // Center Guofeng evolution celebration banner
      this.overlayButtons = [];

      // Camera juice
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.zoomPunch = 0;
      this.arenaExpandGlow = 0;

      // Cached tiled water patterns
      this.waterPatternLight = null;
      this.waterPatternDark = null;

      // Pointer & keyboard state
      this.pointerActive = false;
      this.pointerType = 'mouse';
      this.pointerLogical = null;
      this.joyOrigin = null;
      this.joyCurrent = null;
      this.keysDown = new Set();
      this.guideTimer = 0;
      this.waterTime = 0;
      this.rippleEmitTimer = 0;
      this.ghostEmitTimer = 0;
      this.dragonSparkTimer = 0;

      // Telemetry
      this.rafId = 0;
      this.lastFrameTs = 0;
      this.lastRenderedTs = 0;
      this.fpsSmoothed = 0;
      this.lastDtMs = 16.67;
      this.frameTimes = [];
      this.maxFrameHistory = 96;

      this.setupHiDPI();
      this.bindEvents();
      this.startLoop();
      this.emitState();
    }

    createLilyPads() {
      const rng = Simulation.createRng(20261128);
      const maxHalf = CONFIG.WORLD.maxSize * 0.5 - 120;
      const pads = [];
      for (let i = 0; i < 66; i++) {
        // Spread radially from inner Lv.1 pond all the way out to Lv.10 Dragon Lake!
        const rDist = Math.pow(rng(), 0.72) * maxHalf;
        const theta = rng() * Math.PI * 2;
        const x = Math.cos(theta) * rDist;
        const y = Math.sin(theta) * rDist;
        pads.push({
          x,
          y,
          radius: 34 + rng() * 52,
          angle: rng() * Math.PI * 2,
          hasFlower: rng() < 0.34,
          flowerOffset: rng() * 14,
          phase: rng() * Math.PI * 2,
        });
      }
      return pads;
    }

    createFireflies() {
      const rng = Simulation.createRng(998877);
      const list = [];
      for (let i = 0; i < 36; i++) {
        list.push({
          x: (rng() - 0.5) * CONFIG.WORLD.maxSize,
          y: (rng() - 0.5) * CONFIG.WORLD.maxSize,
          r: 2.2 + rng() * 3.2,
          phase: rng() * Math.PI * 2,
          speed: 14 + rng() * 22,
          driftAngle: rng() * Math.PI * 2,
        });
      }
      return list;
    }

    setupHiDPI() {
      // Cap backing store to 1.5x DPR (1020x1080) — sharp on Retina while cutting fill-rate cost up to 4x!
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.dpr = dpr;
      this.canvas.width = Math.round(this.layout.width * dpr);
      this.canvas.height = Math.round(this.layout.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    bindEvents() {
      window.addEventListener('resize', () => this.setupHiDPI());

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.lastFrameTs = 0;
          this.keysDown.clear();
        }
      });

      // Respect modern-web-guidance dark-mode rule: listen to matchMedia change event
      if (typeof window.matchMedia === 'function') {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = (e) => {
          this.systemDark = e.matches;
        };
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
        else if (typeof mq.addListener === 'function') mq.addListener(onChange);
      }

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button > 1) return;
        const pt = this.toLogicalCoords(e);

        const btn = this.hitTestOverlayButton(pt.x, pt.y);
        if (btn) {
          btn.onClick();
          return;
        }

        if (this.settings.autoPlay) {
          this.updateSettings({ autoPlay: false });
        }

        this.pointerActive = true;
        this.pointerType = e.pointerType || 'mouse';
        this.pointerLogical = pt;
        if (this.settings.virtualJoystick || this.pointerType === 'touch') {
          this.joyOrigin = { x: pt.x, y: pt.y };
          this.joyCurrent = { x: pt.x, y: pt.y };
        }
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events
        }
        this.applyPointerInput();
      });

      this.canvas.addEventListener('pointermove', (e) => {
        const pt = this.toLogicalCoords(e);
        const overBtn = this.hitTestOverlayButton(pt.x, pt.y);
        this.canvas.style.cursor = overBtn ? 'pointer' : 'crosshair';

        this.pointerType = e.pointerType || 'mouse';
        if (this.pointerType === 'mouse' && !this.settings.autoPlay && this.game.status === 'PLAYING') {
          this.pointerLogical = pt;
          if (!this.settings.virtualJoystick) {
            this.applyPointerInput();
          } else if (this.pointerActive) {
            this.joyCurrent = pt;
            this.applyPointerInput();
          }
          return;
        }

        if (this.pointerActive) {
          this.pointerLogical = pt;
          this.joyCurrent = pt;
          this.applyPointerInput();
        }
      });

      const releasePointer = () => {
        this.pointerActive = false;
        this.joyOrigin = null;
        this.joyCurrent = null;
        if (this.pointerType === 'touch') {
          this.game.clearInput();
        }
      };

      this.canvas.addEventListener('pointerup', releasePointer);
      this.canvas.addEventListener('pointercancel', releasePointer);
      this.canvas.addEventListener('pointerleave', () => {
        if (this.pointerType === 'mouse' && !this.pointerActive) {
          this.pointerLogical = null;
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
        const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
        if (moveKeys.includes(e.code)) {
          e.preventDefault();
          if (this.settings.autoPlay) {
            this.updateSettings({ autoPlay: false });
          }
          this.keysDown.add(e.code);
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keysDown.delete(e.code);
      });
    }

    toLogicalCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.layout.width,
        y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.layout.height,
      };
    }

    logicalToWorld(lx, ly) {
      const cam = this.game.camera;
      const effectiveZoom = cam.zoom * (1 + this.zoomPunch);
      return {
        x: cam.x + (lx - this.layout.width * 0.5) / effectiveZoom,
        y: cam.y + (ly - this.layout.height * 0.5) / effectiveZoom,
      };
    }

    applyPointerInput() {
      if (this.game.status !== 'PLAYING' || this.settings.autoPlay) return;
      if (this.settings.virtualJoystick && this.joyOrigin && this.joyCurrent) {
        const dx = this.joyCurrent.x - this.joyOrigin.x;
        const dy = this.joyCurrent.y - this.joyOrigin.y;
        if (Math.hypot(dx, dy) > 8) {
          this.game.setDirectionVector(dx, dy);
        } else {
          this.game.clearInput();
        }
        return;
      }
      if (this.pointerLogical) {
        const worldPt = this.logicalToWorld(this.pointerLogical.x, this.pointerLogical.y);
        this.game.setTargetPoint(worldPt.x, worldPt.y);
      }
    }

    applyKeyboardInput() {
      if (this.keysDown.size === 0) return false;
      let dx = 0;
      let dy = 0;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) dx -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) dx += 1;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) dy -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) dy += 1;
      if (dx !== 0 || dy !== 0) {
        this.game.setDirectionVector(dx, dy);
        return true;
      }
      return false;
    }

    // === Public Controls ===

    resetMode(modeId, customConfig = null) {
      this.game.unlimitedSkills = this.settings.unlimitedSkills;
      this.game.noDowngrade = this.settings.noDowngrade;
      this.game.reset(modeId, customConfig);
      this.ripples = [];
      this.particles = [];
      this.petals = [];
      this.spiritOrbs = [];
      this.afterimages = [];
      this.shockwaves = [];
      this.floatingTexts = [];
      this.banner = null;
      this.guideTimer = 0;
      this.shakeTimer = 0;
      this.zoomPunch = 0;
      this.arenaExpandGlow = 0;
      this.emitState();
    }

    updateSettings(partial) {
      Object.assign(this.settings, partial);
      this.audio.enabled = this.settings.sfxEnabled;
      this.game.unlimitedSkills = this.settings.unlimitedSkills;
      this.game.noDowngrade = this.settings.noDowngrade;
      if (partial.autoPlay === false) {
        this.game.clearInput();
      }
      this.emitState();
    }

    useDash() {
      if (this.game.useDash()) this.emitState();
    }

    useShield() {
      if (this.game.useShield()) this.emitState();
    }

    useMagnet() {
      if (this.game.useMagnet()) this.emitState();
    }

    jumpToLevel(level) {
      this.game.setPlayerLevel(level);
      this.processGameEvents();
      this.emitState();
    }

    triggerGuide() {
      if (this.game.status !== 'PLAYING') return;
      const rec = this.game.recommendDirection();
      this.guideTimer = 4.0;
      if (this.callbacks.onGuide) this.callbacks.onGuide(rec);
    }

    emitState() {
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange({
          ...this.game.getSummaryState(),
          autoPlay: this.settings.autoPlay,
          xrayMode: this.settings.xrayMode,
        });
      }
    }

    // === Dramatic VFX Spawners ===

    triggerShake(intensity, duration = 0.28) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }

    spawnRipple(x, y, maxR, color = 'rgba(255, 255, 255, 0.45)', lineWidth = 2) {
      this.ripples.push({
        x,
        y,
        r: Math.max(8, maxR * 0.16),
        maxR,
        alpha: 0.78,
        color,
        lineWidth,
      });
    }

    spawnBurst(x, y, color, count = 14, speed = 170, glow = true) {
      if (this.particles.length >= 80) return;
      const room = Math.min(count, 80 - this.particles.length);
      for (let i = 0; i < room; i++) {
        const a = (Math.PI * 2 * i) / room + (Math.random() - 0.5) * 0.45;
        const spd = speed * (0.45 + Math.random() * 0.85);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 3 + Math.random() * 5.2,
          life: 0.45 + Math.random() * 0.42,
          maxLife: 0.87,
          color,
          glow,
        });
      }
    }

    spawnLotusPetals(x, y, count = 16, speed = 220, isGold = false) {
      if (this.petals.length >= 42) return;
      const room = Math.min(count, 42 - this.petals.length);
      for (let i = 0; i < room; i++) {
        const a = (Math.PI * 2 * i) / room + (Math.random() - 0.5) * 0.5;
        const spd = speed * (0.5 + Math.random() * 0.9);
        this.petals.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          rot: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 7.5,
          size: 7 + Math.random() * 7,
          life: 0.9 + Math.random() * 0.65,
          maxLife: 1.55,
          color: isGold
            ? i % 2 === 0
              ? '#fde047'
              : '#fb923c'
            : i % 2 === 0
              ? '#f472b6'
              : '#fbcfe8',
        });
      }
    }

    spawnHomingOrbs(fromX, fromY, color, count = 5) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        this.spiritOrbs.push({
          x: fromX,
          y: fromY,
          vx: Math.cos(a) * (90 + Math.random() * 90),
          vy: Math.sin(a) * (90 + Math.random() * 90),
          r: 4 + Math.random() * 3.5,
          color,
          life: 0.55,
        });
      }
    }

    spawnEvolutionShockwave(x, y, radius, isGold = false) {
      this.shockwaves.push({
        x,
        y,
        r: radius * 0.5,
        maxR: radius * 6.5,
        alpha: 0.95,
        color: isGold ? '#fde047' : '#5eead4',
        rays: isGold ? 16 : 12,
        rot: Math.random() * Math.PI,
      });
    }

    showEvolutionBanner(title, subtitle, accent = '#fde047') {
      this.banner = {
        title,
        subtitle,
        accent,
        life: 2.35,
        maxLife: 2.35,
      };
    }

    spawnFloatingText(x, y, text, color = '#fef08a', size = 18) {
      this.floatingTexts.push({
        x,
        y,
        text,
        color,
        size,
        life: 1.15,
        maxLife: 1.15,
      });
    }

    processGameEvents() {
      const events = this.game.drainEvents();
      if (!events.length) return;
      let stateChanged = false;

      for (const ev of events) {
        stateChanged = true;
        if (ev.type === 'eat') {
          const tier = Simulation.getTier(ev.preyLevel);
          this.audio.playEat(ev.combo);
          this.spawnRipple(ev.x, ev.y, tier.radius * 2.8, 'rgba(224, 255, 245, 0.72)', 2.4);
          this.spawnBurst(ev.x, ev.y, tier.glow, 10, 150, true);
          this.spawnHomingOrbs(ev.x, ev.y, tier.glow, 4);
          if (ev.combo >= 3) {
            this.spawnFloatingText(ev.x, ev.y - 20, `连吞 ×${ev.combo}`, '#a7f3d0', 17);
          }
        } else if (ev.type === 'cascade') {
          const toTier = Simulation.getTier(ev.toLevel);
          this.audio.playCascade();
          this.spawnBurst(ev.x, ev.y, toTier.glow, 18, 195, true);
          this.spawnLotusPetals(ev.x, ev.y, 8, 150, false);
          this.spawnFloatingText(ev.x, ev.y - 28, `三合随从 · ${toTier.short}+1`, '#fef08a', 17);
        } else if (ev.type === 'evolve') {
          const tier = Simulation.getTier(ev.newLevel);
          const isDragon = ev.newLevel >= 9;
          this.audio.playEvolve(ev.newLevel);
          this.triggerShake(isDragon ? 11 : 6, isDragon ? 0.42 : 0.25);
          this.zoomPunch = 0.14;
          this.spawnEvolutionShockwave(ev.x, ev.y, tier.radius, ev.newLevel >= 5);
          this.spawnRipple(ev.x, ev.y, tier.radius * 4.8, 'rgba(253, 224, 71, 0.95)', 4.2);
          this.spawnBurst(ev.x, ev.y, '#fde047', isDragon ? 40 : 26, isDragon ? 320 : 240, true);
          this.spawnLotusPetals(ev.x, ev.y, isDragon ? 24 : 14, isDragon ? 280 : 200, ev.newLevel === 10);
          this.showEvolutionBanner(
            ev.newLevel === 10 ? '✦ 黄金神龙降世 ✦' : `✦ 化形进阶 · Lv.${ev.newLevel} ${ev.tierName} ✦`,
            `荷塘疆域扩张至 ${ev.newWorldSize} × ${ev.newWorldSize} · 视野全面拉阔`,
            ev.newLevel === 10 ? '#fde047' : '#5eead4'
          );
        } else if (ev.type === 'arenaExpand') {
          this.arenaExpandGlow = 1.0;
          if (!this.banner) {
            this.showEvolutionBanner(
              `✦ 切换形态 · Lv.${ev.newLevel} ${ev.tierName} ✦`,
              `荷塘疆域扩张至 ${ev.newSize} × ${ev.newSize}`,
              '#fde047'
            );
          }
        } else if (ev.type === 'skill') {
          this.audio.playSkill(ev.skill);
          const label = ev.skill === 'dash' ? '碧波冲刺！' : ev.skill === 'shield' ? '荷叶护盾！' : '漩涡磁吸！';
          const col = ev.skill === 'dash' ? '#67e8f9' : ev.skill === 'shield' ? '#86efac' : '#c4b5fd';
          this.spawnRipple(ev.x, ev.y, this.game.player.radius * 3.6, col, 3.4);
          this.spawnBurst(ev.x, ev.y, col, 16, 200, true);
          this.spawnFloatingText(ev.x, ev.y - 30, label, col, 18);
        } else if (ev.type === 'shieldBreak') {
          this.audio.playShieldBreak();
          this.triggerShake(5, 0.2);
          this.spawnBurst(ev.x, ev.y, '#86efac', 22, 220, true);
          this.spawnLotusPetals(ev.x, ev.y, 10, 180, false);
          this.spawnFloatingText(ev.x, ev.y - 28, '荷叶护盾格挡！', '#bbf7d0', 18);
        } else if (ev.type === 'downgrade') {
          this.audio.playDowngrade();
          this.triggerShake(9, 0.3);
          this.spawnBurst(ev.x, ev.y, '#f87171', 22, 220, true);
          const msg = ev.lostBuddyOnly ? '随从替身抵挡！' : `受击退阶 → Lv.${ev.newLevel}`;
          this.spawnFloatingText(ev.x, ev.y - 28, msg, '#fca5a5', 19);
        } else if (ev.type === 'win') {
          this.audio.playWin();
          this.triggerShake(12, 0.5);
          this.spawnEvolutionShockwave(ev.x, ev.y, 110, true);
          this.spawnBurst(ev.x, ev.y, '#facc15', 56, 360, true);
          this.spawnLotusPetals(ev.x, ev.y, 32, 320, true);
        } else if (ev.type === 'lose') {
          this.audio.playLose();
          this.triggerShake(10, 0.35);
          this.spawnBurst(ev.x, ev.y, '#ef4444', 28, 240, true);
        }
      }

      if (stateChanged) this.emitState();
    }

    // === 240Hz RAF Loop ===

    startLoop() {
      this.nextFrameDueTs = 0;
      const tick = (now) => {
        this.rafId = requestAnimationFrame(tick);

        // Phase-locked frame-rate cap (accurate 60 FPS across 60/120/144/240Hz displays)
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

        if (!this.lastFrameTs) {
          this.lastFrameTs = now;
          this.lastRenderedTs = now;
          this.render();
          return;
        }

        const rawDtMs = now - this.lastFrameTs;
        this.lastFrameTs = now;
        this.lastRenderedTs = now;

        const dtMs = Math.min(rawDtMs, CONFIG.PHYSICS.MAX_DT_MS);
        const dtSec = dtMs / 1000;

        if (rawDtMs > 0.2 && rawDtMs < 500) {
          const instantFps = 1000 / rawDtMs;
          this.fpsSmoothed = this.fpsSmoothed ? this.fpsSmoothed * 0.88 + instantFps * 0.12 : instantFps;
          this.lastDtMs = rawDtMs;
          this.frameTimes.push(rawDtMs);
          if (this.frameTimes.length > this.maxFrameHistory) this.frameTimes.shift();
        }

        this.update(dtSec);
        this.render();

        if (this.callbacks.onFrame) {
          this.callbacks.onFrame({
            fps: this.fpsSmoothed || 60,
            frameTimeMs: this.lastDtMs,
            frameTimes: this.frameTimes,
          });
        }
      };

      this.rafId = requestAnimationFrame(tick);
    }

    update(dtSec) {
      this.waterTime += dtSec;
      if (this.guideTimer > 0) this.guideTimer = Math.max(0, this.guideTimer - dtSec);
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dtSec);
        if (this.shakeTimer === 0) this.shakeIntensity = 0;
      }
      this.zoomPunch *= Math.exp(-7.5 * dtSec);
      this.arenaExpandGlow = Math.max(0, this.arenaExpandGlow - dtSec * 0.85);

      if (!this.settings.autoPlay && this.game.status === 'PLAYING') {
        const kbActive = this.applyKeyboardInput();
        if (!kbActive && (this.pointerActive || (this.pointerType === 'mouse' && this.pointerLogical))) {
          this.applyPointerInput();
        }
      }

      this.game.step(dtSec, {
        autoPlay: this.settings.autoPlay,
        computeAi: this.settings.xrayMode || this.guideTimer > 0,
      });

      this.processGameEvents();

      const p = this.game.player;

      // Wake ripples
      this.rippleEmitTimer -= dtSec;
      if (this.game.status === 'PLAYING' && p.speed > 40 && this.rippleEmitTimer <= 0) {
        this.rippleEmitTimer = p.dashTimer > 0 ? 0.065 : 0.16;
        const wakeX = p.x - Math.cos(p.angle) * p.radius * 0.85;
        const wakeY = p.y - Math.sin(p.angle) * p.radius * 0.85;
        this.spawnRipple(
          wakeX,
          wakeY,
          p.radius * (p.dashTimer > 0 ? 2.4 : 1.55),
          p.dashTimer > 0 ? 'rgba(103, 232, 249, 0.65)' : 'rgba(255, 255, 255, 0.36)',
          p.dashTimer > 0 ? 2.6 : 1.5
        );
      }

      // Dash ghost afterimages
      this.ghostEmitTimer -= dtSec;
      if (p.dashTimer > 0 && this.ghostEmitTimer <= 0) {
        this.ghostEmitTimer = 0.045;
        this.afterimages.push({
          x: p.x,
          y: p.y,
          angle: p.angle,
          level: p.level,
          swimPhase: p.swimPhase,
          alpha: 0.45,
        });
      }

      // Golden Dragon / Sea Dragon ambient stardust wake
      this.dragonSparkTimer -= dtSec;
      if (p.level >= 9 && this.dragonSparkTimer <= 0) {
        this.dragonSparkTimer = 0.05;
        const spread = p.radius * 0.85;
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * spread,
          y: p.y + (Math.random() - 0.5) * spread,
          vx: -Math.cos(p.angle) * 45 + (Math.random() - 0.5) * 40,
          vy: -Math.sin(p.angle) * 45 + (Math.random() - 0.5) * 40,
          r: 2.5 + Math.random() * 4,
          life: 0.65,
          maxLife: 0.65,
          color: p.level === 10 ? '#fef08a' : '#5eead4',
          glow: true,
        });
      }

      // Animate ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += (rp.maxR - rp.r) * (1 - Math.exp(-4.2 * dtSec)) + 18 * dtSec;
        rp.alpha -= dtSec * 1.1;
        if (rp.alpha <= 0.01) this.ripples.splice(i, 1);
      }

      // Animate afterimages
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        const g = this.afterimages[i];
        g.alpha -= dtSec * 1.9;
        if (g.alpha <= 0.01) this.afterimages.splice(i, 1);
      }

      // Animate shockwaves
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.r += (sw.maxR - sw.r) * (1 - Math.exp(-5.0 * dtSec)) + 80 * dtSec;
        sw.rot += dtSec * 1.2;
        sw.alpha -= dtSec * 1.35;
        if (sw.alpha <= 0.01) this.shockwaves.splice(i, 1);
      }

      // Animate homing spirit orbs into player
      for (let i = this.spiritOrbs.length - 1; i >= 0; i--) {
        const o = this.spiritOrbs[i];
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const d = Math.hypot(dx, dy) || 1;
        o.vx += (dx / d) * 1600 * dtSec;
        o.vy += (dy / d) * 1600 * dtSec;
        o.vx *= Math.exp(-3.2 * dtSec);
        o.vy *= Math.exp(-3.2 * dtSec);
        o.x += o.vx * dtSec;
        o.y += o.vy * dtSec;
        o.life -= dtSec;
        if (o.life <= 0 || d < p.radius * 0.7) {
          this.spiritOrbs.splice(i, 1);
        }
      }

      // Animate particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dtSec;
        pt.y += pt.vy * dtSec;
        pt.vx *= Math.exp(-3.1 * dtSec);
        pt.vy *= Math.exp(-3.1 * dtSec);
        pt.life -= dtSec;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      // Animate lotus petals
      for (let i = this.petals.length - 1; i >= 0; i--) {
        const pet = this.petals[i];
        pet.x += pet.vx * dtSec;
        pet.y += pet.vy * dtSec;
        pet.vx *= Math.exp(-2.1 * dtSec);
        pet.vy *= Math.exp(-2.1 * dtSec);
        pet.rot += pet.spin * dtSec;
        pet.life -= dtSec;
        if (pet.life <= 0) this.petals.splice(i, 1);
      }

      // Animate floating texts
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 38 * dtSec;
        ft.life -= dtSec;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      // Animate evolution banner
      if (this.banner) {
        this.banner.life -= dtSec;
        if (this.banner.life <= 0) this.banner = null;
      }
    }

    // === Rendering ===

    ensureWaterPatterns(ctx) {
      if (!this.waterPatternLight) {
        const imgL = Sprites.getExtraAsset('pondLight');
        if (imgL) this.waterPatternLight = ctx.createPattern(imgL, 'repeat');
      }
      if (!this.waterPatternDark) {
        const imgD = Sprites.getExtraAsset('pondDark');
        if (imgD) this.waterPatternDark = ctx.createPattern(imgD, 'repeat');
      }
    }

    render() {
      const ctx = this.ctx;
      const L = this.layout;
      const cam = this.game.camera;
      const dark = this.systemDark;
      const effectiveZoom = cam.zoom * (1 + this.zoomPunch);

      // 1. Ultra-fast screen-space tiled water backdrop (constant O(1) cost at ANY zoom 0.42x..1.56x!
      //    Replaces zoomed world-space CanvasPattern resampling & triggers Skia full-canvas discard fast-path.)
      const waterBmp = Sprites.getExtraAsset(dark ? 'pondDark' : 'pondLight');
      if (waterBmp && waterBmp.width > 0) {
        const tileSize = Math.round(384 * (0.62 + effectiveZoom * 0.32));
        let offX = ((-cam.x * effectiveZoom) % tileSize + tileSize) % tileSize;
        let offY = ((-cam.y * effectiveZoom) % tileSize + tileSize) % tileSize;
        if (offX > 0) offX -= tileSize;
        if (offY > 0) offY -= tileSize;
        for (let tx = offX; tx < L.width; tx += tileSize) {
          for (let ty = offY; ty < L.height; ty += tileSize) {
            ctx.drawImage(waterBmp, tx, ty, tileSize + 1, tileSize + 1);
          }
        }
      } else {
        ctx.fillStyle = dark ? '#0d2931' : '#389e97';
        ctx.fillRect(0, 0, L.width, L.height);
      }

      // 2. Enter world camera transform (with smooth zoom punch & micro screen-shake!)
      const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
      const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

      ctx.save();
      ctx.translate(L.width * 0.5 + shakeX, L.height * 0.5 + shakeY);
      ctx.scale(effectiveZoom, effectiveZoom);
      ctx.translate(-cam.x, -cam.y);

      this.drawPondEnvironment(ctx, dark);
      this.drawWakeRibbon(ctx);
      this.drawRipples(ctx);
      this.drawAfterimages(ctx);
      this.drawEntities(ctx);
      this.drawPlayerAndBuddies(ctx);
      this.drawShockwaves(ctx);
      this.drawSpiritOrbs(ctx);
      this.drawParticlesAndPetals(ctx);
      this.drawFloatingTexts(ctx);

      if (this.settings.xrayMode || this.guideTimer > 0) {
        this.drawDebugAndGuide(ctx);
      }

      ctx.restore();

      // 3. Screen-space UI & atmosphere
      this.drawOffscreenThreatIndicators(ctx);
      this.drawTopHud(ctx, dark);
      this.drawMiniMap(ctx, dark);
      this.drawEvolutionBanner(ctx);
      this.drawVirtualJoystickOverlay(ctx);

      this.overlayButtons = [];
      if (this.game.status === 'WON') {
        this.drawOutcomeOverlay(ctx, true);
      } else if (this.game.status === 'LOST') {
        this.drawOutcomeOverlay(ctx, false);
      }
    }

    drawPondEnvironment(ctx, dark) {
      const vis = this.game.getVisibleHalfExtents();
      const cam = this.game.camera;
      const halfArena = this.game.getArenaHalf();
      const padMargin = CONFIG.WORLD.margin;
      const innerHalf = halfArena - padMargin;

      const minX = cam.x - vis.halfW - 140;
      const maxX = cam.x + vis.halfW + 140;
      const minY = cam.y - vis.halfH - 140;
      const maxY = cam.y + vis.halfH + 140;

      // 1. Dual drifting translucent sunlight water caustics (zoom-adaptive grid, <= ~16 arcs at any zoom!)
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(125, 211, 252, 0.11)' : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 2.5 / Math.max(0.45, cam.zoom);
      const step = Math.round(260 / Math.max(0.45, cam.zoom));
      const driftX = (this.waterTime * 14) % step;
      const driftY = (this.waterTime * 9) % step;
      const sx0 = Math.floor(minX / step) * step - step;
      const sy0 = Math.floor(minY / step) * step - step;
      const baseWave = 36 / Math.max(0.45, cam.zoom);
      ctx.beginPath();
      for (let gx = sx0; gx <= maxX + step; gx += step) {
        for (let gy = sy0; gy <= maxY + step; gy += step) {
          const rx = gx + driftX;
          const ry = gy + driftY;
          const waveR = baseWave + Math.sin(this.waterTime * 1.5 + (gx + gy) * 0.008) * (baseWave * 0.32);
          ctx.moveTo(rx + Math.cos(0.3) * waveR, ry + Math.sin(0.3) * waveR);
          ctx.arc(rx, ry, waveR, 0.3, 2.3);
        }
      }
      ctx.stroke();
      ctx.restore();

      // 2. Outer deeper-water strips beyond dynamic pond boundary (4 fast axis-aligned rects instead of evenodd!)
      ctx.save();
      ctx.fillStyle = dark ? 'rgba(3, 12, 16, 0.56)' : 'rgba(13, 62, 66, 0.34)';
      if (minY < -innerHalf) {
        ctx.fillRect(minX, minY, maxX - minX, -innerHalf - minY);
      }
      if (maxY > innerHalf) {
        ctx.fillRect(minX, innerHalf, maxX - minX, maxY - innerHalf);
      }
      const midTop = Math.max(minY, -innerHalf);
      const midBot = Math.min(maxY, innerHalf);
      if (midBot > midTop) {
        if (minX < -innerHalf) {
          ctx.fillRect(minX, midTop, -innerHalf - minX, midBot - midTop);
        }
        if (maxX > innerHalf) {
          ctx.fillRect(innerHalf, midTop, maxX - innerHalf, midBot - midTop);
        }
      }

      // Glowing jade-gold playable pond boundary rim (pulses bright gold when expanding!)
      ctx.strokeStyle =
        this.arenaExpandGlow > 0.05
          ? `rgba(253, 224, 71, ${0.55 + this.arenaExpandGlow * 0.45})`
          : dark
            ? 'rgba(94, 234, 212, 0.45)'
            : 'rgba(254, 249, 195, 0.75)';
      ctx.lineWidth = 6 + this.arenaExpandGlow * 8;
      ctx.strokeRect(-innerHalf, -innerHalf, innerHalf * 2, innerHalf * 2);

      // Subtle outer decorative dashed ripple border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([18, 14]);
      ctx.strokeRect(-innerHalf - 16, -innerHalf - 16, (innerHalf + 16) * 2, (innerHalf + 16) * 2);
      ctx.setLineDash([]);
      ctx.restore();

      // 4. Illustrated Gongbi lotus leaves & blooming pink lotus flowers
      const leafImg = Sprites.getExtraAsset('lotusLeaf');
      const flowerImg = Sprites.getExtraAsset('lotusFlower');
      ctx.save();
      for (const pad of this.lilyPads) {
        if (Math.abs(pad.x) > innerHalf + 120 || Math.abs(pad.y) > innerHalf + 120) continue;
        if (pad.x + pad.radius < minX || pad.x - pad.radius > maxX || pad.y + pad.radius < minY || pad.y - pad.radius > maxY) {
          continue;
        }
        const sway = Math.sin(this.waterTime * 0.85 + pad.phase) * 0.06;
        ctx.save();
        ctx.translate(pad.x, pad.y);
        ctx.rotate(pad.angle + sway);
        ctx.globalAlpha = dark ? 0.5 : 0.62;
        if (leafImg) {
          ctx.drawImage(leafImg, -pad.radius, -pad.radius, pad.radius * 2, pad.radius * 2);
        } else {
          ctx.fillStyle = 'rgba(24, 130, 88, 0.4)';
          ctx.beginPath();
          ctx.arc(0, 0, pad.radius, 0.3, Math.PI * 2 - 0.3);
          ctx.lineTo(0, 0);
          ctx.fill();
        }
        if (pad.hasFlower) {
          const fr = pad.radius * 0.56;
          ctx.globalAlpha = dark ? 0.72 : 0.88;
          if (flowerImg) {
            ctx.drawImage(flowerImg, -fr + pad.flowerOffset * 0.4, -fr, fr * 2, fr * 2);
          }
        }
        ctx.restore();
      }
      ctx.restore();

      // 5. Drifting luminous golden fireflies / pollen motes (drawn without switching composite mode)
      ctx.save();
      for (const ff of this.fireflies) {
        const fx = ff.x + Math.cos(this.waterTime * 0.45 + ff.phase) * 38;
        const fy = ff.y + Math.sin(this.waterTime * 0.38 + ff.phase) * 32;
        if (fx < minX || fx > maxX || fy < minY || fy > maxY) continue;
        const pulse = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(this.waterTime * 2.6 + ff.phase));
        ctx.fillStyle = dark ? `rgba(167, 243, 208, ${pulse})` : `rgba(254, 249, 195, ${pulse})`;
        ctx.beginPath();
        ctx.arc(fx, fy, ff.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawWakeRibbon(ctx) {
      const p = this.game.player;
      const trail = p.trail;
      if (!trail || trail.length < 5 || p.speed < 25) return;

      const count = Math.min(16, trail.length);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < count; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        const frac = 1 - i / count;
        ctx.strokeStyle =
          p.dashTimer > 0
            ? `rgba(103, 232, 249, ${frac * 0.42})`
            : p.level === 10
              ? `rgba(253, 224, 71, ${frac * 0.35})`
              : `rgba(224, 255, 248, ${frac * 0.24})`;
        ctx.lineWidth = Math.max(2, p.radius * 0.72 * frac);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawRipples(ctx) {
      ctx.save();
      for (const rp of this.ripples) {
        ctx.globalAlpha = Math.max(0, rp.alpha);
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = rp.lineWidth;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawAfterimages(ctx) {
      for (const g of this.afterimages) {
        Sprites.drawCreature(ctx, {
          x: g.x,
          y: g.y,
          angle: g.angle,
          level: g.level,
          swimPhase: g.swimPhase,
          scale: 0.96,
          alpha: Math.max(0, g.alpha),
          isGhost: true,
        });
      }
    }

    drawEntities(ctx) {
      const pLv = this.game.player.level;
      const vis = this.game.getVisibleHalfExtents();
      const cam = this.game.camera;
      const pad = 220;

      const sorted = this.game.entities.slice().sort((a, b) => a.level - b.level);
      for (const e of sorted) {
        if (
          e.x + e.radius + pad < cam.x - vis.halfW ||
          e.x - e.radius - pad > cam.x + vis.halfW ||
          e.y + e.radius + pad < cam.y - vis.halfH ||
          e.y - e.radius - pad > cam.y + vis.halfH
        ) {
          continue;
        }
        const relation = e.level > pLv ? 'predator' : e.level === pLv ? 'same' : 'edible';
        Sprites.drawCreature(ctx, {
          x: e.x,
          y: e.y,
          angle: e.angle,
          level: e.level,
          swimPhase: e.swimPhase,
          scale: 1,
          alpha: e.spawnAlpha,
          isPlayer: false,
          showBadge: this.settings.showLevelBadges,
          relation,
          waterTime: this.waterTime,
        });
      }
    }

    drawPlayerAndBuddies(ctx) {
      const p = this.game.player;
      const buddies = this.game.getVisualBuddies();

      // 1. Magnet whirlpool swirling current streams + pull tethers to nearby prey!
      if (p.magnetTimer > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const magR = CONFIG.PHYSICS.MAGNET_RANGE + p.radius * 2.2;
        for (let arm = 0; arm < 3; arm++) {
          const baseA = this.waterTime * 3.6 + (arm * Math.PI * 2) / 3;
          ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let step = 0; step <= 18; step++) {
            const t = step / 18;
            const a = baseA + t * 2.6;
            const rr = magR * (1 - t * 0.72);
            const sx = p.x + Math.cos(a) * rr;
            const sy = p.y + Math.sin(a) * rr;
            if (step === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
        // Luminous suction tether arcs to nearby edible creatures
        for (const e of this.game.entities) {
          if (e.level > p.level) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < magR) {
            ctx.strokeStyle = 'rgba(196, 181, 253, 0.45)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 2. Trailing follower buddies swimming cleanly in formation
      for (let i = 0; i < buddies.length; i++) {
        const b = buddies[i];
        const trailIdx = Math.min(p.trail.length - 1, 6 + i * 5);
        const pt = p.trail[trailIdx] || { x: p.x, y: p.y, angle: p.angle };
        const lateral = (i % 2 === 0 ? 1 : -1) * (p.radius * 0.48);
        const bx = pt.x - Math.sin(pt.angle) * lateral;
        const by = pt.y + Math.cos(pt.angle) * lateral;
        Sprites.drawCreature(ctx, {
          x: bx,
          y: by,
          angle: pt.angle,
          level: b.level,
          swimPhase: p.swimPhase - (i + 1) * 0.9,
          scale: 0.62,
          alpha: 0.94,
          isPlayer: false,
          showBadge: false,
          relation: 'neutral',
          waterTime: this.waterTime,
        });
      }

      // 3. Combo golden fire aura using pre-baked glow bitmap (zero per-frame gradient allocations)
      if (this.game.comboCount >= 4) {
        const aura = Sprites.getGlowBitmap('glowGold');
        if (aura) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(0.9, (this.game.comboCount - 3) / 6);
          const gr = p.radius * 2.15;
          ctx.drawImage(aura, p.x - gr, p.y - gr, gr * 2, gr * 2);
          ctx.restore();
        }
      }

      // 4. Player creature sprite (only blink after taking a predator hit; keep evolution gleams 100% solid!)
      const invulnAlpha = p.hitFlash > 0 ? 0.65 + 0.35 * Math.sin(this.waterTime * 26) : 1;
      Sprites.drawCreature(ctx, {
        x: p.x,
        y: p.y,
        angle: p.angle,
        level: p.level,
        swimPhase: p.swimPhase,
        scale: 1 + p.evolveFlash * 0.24,
        alpha: invulnAlpha,
        isPlayer: true,
        trail: p.trail,
        showBadge: true,
        relation: 'player',
        waterTime: this.waterTime,
        eatPop: p.eatPop,
      });

      // 5. Sacred rotating 8-petal Lotus Shield mandala
      if (p.shieldTimer > 0 || this.settings.noDowngrade) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(this.waterTime * 1.4);
        const sr = p.radius * 1.56 + Math.sin(this.waterTime * 5) * 3;
        ctx.strokeStyle = p.shieldTimer > 0 ? 'rgba(134, 239, 172, 0.92)' : 'rgba(253, 224, 71, 0.72)';
        ctx.fillStyle = p.shieldTimer > 0 ? 'rgba(134, 239, 172, 0.12)' : 'rgba(253, 224, 71, 0.08)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 8 glowing lotus petal arcs around barrier rim
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8;
          ctx.save();
          ctx.rotate(a);
          ctx.fillStyle = p.shieldTimer > 0 ? 'rgba(167, 243, 208, 0.45)' : 'rgba(254, 240, 138, 0.45)';
          ctx.beginPath();
          ctx.ellipse(sr, 0, sr * 0.14, sr * 0.07, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    drawShockwaves(ctx) {
      if (!this.shockwaves.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const sw of this.shockwaves) {
        ctx.save();
        ctx.translate(sw.x, sw.y);
        ctx.globalAlpha = Math.max(0, sw.alpha);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 4.5 * sw.alpha + 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, sw.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = 2 * sw.alpha;
        ctx.beginPath();
        ctx.arc(0, 0, sw.r * 0.74, 0, Math.PI * 2);
        ctx.stroke();

        // Radial golden sunbeams
        ctx.rotate(sw.rot);
        for (let k = 0; k < sw.rays; k++) {
          const a = (Math.PI * 2 * k) / sw.rays;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * sw.r * 0.45, Math.sin(a) * sw.r * 0.45);
          ctx.lineTo(Math.cos(a) * sw.r * 1.15, Math.sin(a) * sw.r * 1.15);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    drawSpiritOrbs(ctx) {
      if (!this.spiritOrbs.length) return;
      const orbBmp = Sprites.getGlowBitmap('glowPearl');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const o of this.spiritOrbs) {
        const s = o.r * 5.2;
        if (orbBmp) {
          ctx.drawImage(orbBmp, o.x - s / 2, o.y - s / 2, s, s);
        } else {
          ctx.fillStyle = o.color;
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawParticlesAndPetals(ctx) {
      // Batched glowing particles (single composite state, zero per-particle blend thrash!)
      if (this.particles.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const pt of this.particles) {
          const frac = Math.max(0, pt.life / pt.maxLife);
          ctx.globalAlpha = frac;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * (0.4 + frac * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Spinning lotus petals
      ctx.save();
      for (const pet of this.petals) {
        const frac = Math.max(0, pet.life / pet.maxLife);
        ctx.save();
        ctx.translate(pet.x, pet.y);
        ctx.rotate(pet.rot);
        ctx.globalAlpha = Math.min(1, frac * 1.4);
        ctx.fillStyle = pet.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, pet.size, pet.size * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    drawFloatingTexts(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of this.floatingTexts) {
        ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
        ctx.font = `800 ${ft.size}px system-ui, -apple-system, "PingFang SC", sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }

    drawDebugAndGuide(ctx) {
      const p = this.game.player;
      const P = CONFIG.PHYSICS;

      ctx.save();
      if (this.settings.xrayMode) {
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * P.EAT_RADIUS_MULT, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.78, 0, Math.PI * 2);
        ctx.stroke();

        const safeR = this.game.getSafeSpawnDistance(Math.min(CONFIG.MAX_LEVEL, p.level + 1));
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, safeR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const e of this.game.entities) {
          const isPred = e.level > p.level;
          const hitR = isPred ? e.radius * P.PREDATOR_HIT_MULT : e.radius * 0.78 * P.EAT_RADIUS_MULT;
          ctx.strokeStyle = isPred ? 'rgba(239, 68, 68, 0.94)' : 'rgba(74, 222, 128, 0.88)';
          ctx.lineWidth = isPred ? 2.4 : 1.6;
          ctx.beginPath();
          ctx.arc(e.x, e.y, hitR, 0, Math.PI * 2);
          ctx.stroke();

          if (isPred) {
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(e.x + e.vx * 0.5, e.y + e.vy * 0.5);
            ctx.stroke();
          }
        }
      }

      const rec = this.game.lastAiVector;
      if (rec && (this.settings.xrayMode || this.guideTimer > 0)) {
        const len = p.radius + 84;
        const ex = p.x + rec.x * len;
        const ey = p.y + rec.y * len;
        ctx.strokeStyle = '#fde047';
        ctx.fillStyle = '#fde047';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        const ang = Math.atan2(rec.y, rec.x);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang - 0.45) * 15, ey - Math.sin(ang - 0.45) * 15);
        ctx.lineTo(ex - Math.cos(ang + 0.45) * 15, ey - Math.sin(ang + 0.45) * 15);
        ctx.closePath();
        ctx.fill();

        if (rec.targetId) {
          const target = this.game.entities.find((e) => e.id === rec.targetId);
          if (target) {
            const pulse = 1.38 + Math.sin(this.waterTime * 10) * 0.16;
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(target.x, target.y, target.radius * pulse, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    drawOffscreenThreatIndicators(ctx) {
      const threats = this.game.getOffscreenThreats();
      if (!threats.length) return;

      const L = this.layout;
      const cx = L.width * 0.5;
      const cy = L.height * 0.5;
      const rx = L.width * 0.5 - 26;
      const ry = L.height * 0.5 - 32;

      ctx.save();
      for (const th of threats.slice(0, 4)) {
        const cos = Math.cos(th.angle);
        const sin = Math.sin(th.angle);
        const scale = Math.min(rx / Math.max(0.001, Math.abs(cos)), ry / Math.max(0.001, Math.abs(sin)));
        const ix = cx + cos * scale;
        const iy = Math.max(78, Math.min(L.height - 26, cy + sin * scale));

        const pulse = 0.65 + 0.35 * Math.sin(this.waterTime * 12);
        ctx.save();
        ctx.translate(ix, iy);
        ctx.globalAlpha = (0.48 + th.urgency * 0.5) * pulse;
        ctx.rotate(th.angle);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-9, -8);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
        ctx.beginPath();
        ctx.arc(ix - cos * 16, iy - sin * 16, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${th.level}`, ix - cos * 16, iy - sin * 16 + 0.5);
      }
      ctx.restore();
    }

    drawTopHud(ctx, dark) {
      const L = this.layout;
      const p = this.game.player;
      const tier = Simulation.getTier(p.level);
      const prog = this.game.getTierProgress();

      ctx.save();
      const barX = 14;
      const barY = 12;
      const barW = L.width - 28;
      const barH = 50;

      ctx.fillStyle = dark ? 'rgba(7, 22, 28, 0.78)' : 'rgba(12, 48, 55, 0.68)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.font = '800 15px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Lv.${p.level} ${tier.name}`, barX + 14, barY + 18);

      const pipY = barY + 37;
      ctx.font = '600 11px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(226, 252, 244, 0.9)';
      if (p.level >= CONFIG.MAX_LEVEL) {
        ctx.fillText('黄金神龙 · 称霸万里荷塘！', barX + 14, pipY);
      } else {
        ctx.fillText('三合进度', barX + 14, pipY);
        for (let i = 0; i < 3; i++) {
          const filled = i < prog.sameCount;
          const px = barX + 70 + i * 16;
          ctx.fillStyle = filled ? '#fde047' : 'rgba(255, 255, 255, 0.22)';
          ctx.beginPath();
          ctx.arc(px, pipY, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (prog.prevCount > 0) {
          const prevTier = Simulation.getTier(prog.prevLevel);
          ctx.fillStyle = '#a7f3d0';
          ctx.fillText(`+ ${prevTier.short} ${prog.prevCount}/3`, barX + 116, pipY);
        }
      }

      const chainStartX = barX + 244;
      const chainW = barW - 260;
      const chainY = barY + 23;
      const stepX = chainW / (CONFIG.MAX_LEVEL - 1);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(chainStartX, chainY);
      ctx.lineTo(chainStartX + chainW, chainY);
      ctx.stroke();

      const fillFrac = this.game.getEvolutionProgress();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(chainStartX, chainY);
      ctx.lineTo(chainStartX + chainW * fillFrac, chainY);
      ctx.stroke();

      for (let lv = 1; lv <= CONFIG.MAX_LEVEL; lv++) {
        const dx = chainStartX + (lv - 1) * stepX;
        const active = lv === p.level;
        const passed = lv < p.level;
        ctx.fillStyle = active ? '#fde047' : passed ? '#5eead4' : 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(dx, chainY, active ? 7.5 : lv === 10 ? 6 : 4.2, 0, Math.PI * 2);
        ctx.fill();

        if (active || lv === 1 || lv === 10) {
          ctx.fillStyle = active ? '#fef08a' : 'rgba(255, 255, 255, 0.8)';
          ctx.font = active ? '800 10px system-ui, sans-serif' : '600 9px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(CONFIG.TIERS[lv - 1].short, dx, chainY + 16);
        }
      }

      ctx.restore();
    }

    /**
     * Sleek corner Pond Mini-Map showing dynamic expanding arena size vs max 4800 Dragon Lake!
     */
    drawMiniMap(ctx, dark) {
      const L = this.layout;
      const mapSize = 98;
      const mx = L.width - mapSize - 14;
      const my = L.height - mapSize - 14;
      const maxWorld = CONFIG.WORLD.maxSize;
      const curWorld = this.game.worldSize;
      const ratio = curWorld / maxWorld;

      ctx.save();
      ctx.fillStyle = dark ? 'rgba(6, 20, 26, 0.72)' : 'rgba(11, 46, 52, 0.62)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(mx, my, mapSize, mapSize, 12);
      ctx.fill();
      ctx.stroke();

      // Active expanding pond inner square relative to Lv.10 Dragon Lake!
      const innerSpan = (mapSize - 16) * ratio;
      const ix = mx + (mapSize - innerSpan) / 2;
      const iy = my + (mapSize - innerSpan) / 2;

      ctx.fillStyle = 'rgba(94, 234, 212, 0.16)';
      ctx.strokeStyle = this.arenaExpandGlow > 0.05 ? '#fde047' : 'rgba(94, 234, 212, 0.82)';
      ctx.lineWidth = 1.6;
      ctx.fillRect(ix, iy, innerSpan, innerSpan);
      ctx.strokeRect(ix, iy, innerSpan, innerSpan);

      // Entities plotted inside active pond
      const p = this.game.player;
      const toMapX = (wx) => mx + mapSize * 0.5 + (wx / maxWorld) * (mapSize - 16);
      const toMapY = (wy) => my + mapSize * 0.5 + (wy / maxWorld) * (mapSize - 16);

      for (const e of this.game.entities) {
        const ex = toMapX(e.x);
        const ey = toMapY(e.y);
        if (ex < mx + 4 || ex > mx + mapSize - 4 || ey < my + 4 || ey > my + mapSize - 4) continue;
        ctx.fillStyle = e.level > p.level ? '#f87171' : e.level === p.level ? '#86efac' : 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(ex, ey, e.level > p.level ? 2.2 : 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player glowing golden dot
      const px = toMapX(p.x);
      const py = toMapY(p.y);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Arena dimension label
      ctx.fillStyle = '#fef9c3';
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`疆域 ${Math.round(curWorld)}m`, mx + mapSize / 2, my + mapSize - 3);
      ctx.restore();
    }

    drawEvolutionBanner(ctx) {
      if (!this.banner) return;
      const L = this.layout;
      const b = this.banner;
      const elapsed = b.maxLife - b.life;
      const alpha = elapsed < 0.25 ? elapsed / 0.25 : b.life < 0.45 ? b.life / 0.45 : 1;
      const slideY = elapsed < 0.25 ? (1 - elapsed / 0.25) * -14 : 0;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      const bw = 420;
      const bh = 68;
      const bx = (L.width - bw) / 2;
      const by = 84 + slideY;

      const grad = ctx.createLinearGradient(bx, by, bx + bw, by);
      grad.addColorStop(0, 'rgba(12, 42, 46, 0)');
      grad.addColorStop(0.18, 'rgba(12, 42, 46, 0.88)');
      grad.addColorStop(0.82, 'rgba(12, 42, 46, 0.88)');
      grad.addColorStop(1, 'rgba(12, 42, 46, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(bx, by, bw, bh);

      ctx.strokeStyle = b.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx + 54, by + 1);
      ctx.lineTo(bx + bw - 54, by + 1);
      ctx.moveTo(bx + 54, by + bh - 1);
      ctx.lineTo(bx + bw - 54, by + bh - 1);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = b.accent;
      ctx.font = '800 20px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(b.title, L.width / 2, by + 24);

      ctx.fillStyle = '#e2f8f3';
      ctx.font = '600 12.5px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(b.subtitle, L.width / 2, by + 48);
      ctx.restore();
    }

    drawVirtualJoystickOverlay(ctx) {
      if (!this.settings.virtualJoystick || !this.pointerActive || !this.joyOrigin || !this.joyCurrent) return;
      ctx.save();
      const ox = this.joyOrigin.x;
      const oy = this.joyOrigin.y;
      const dx = this.joyCurrent.x - ox;
      const dy = this.joyCurrent.y - oy;
      const dist = Math.hypot(dx, dy);
      const maxR = 46;
      const kx = ox + (dist > maxR ? (dx / dist) * maxR : dx);
      const ky = oy + (dist > maxR ? (dy / dist) * maxR : dy);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, maxR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(254, 240, 138, 0.78)';
      ctx.beginPath();
      ctx.arc(kx, ky, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawOutcomeOverlay(ctx, isWin) {
      const L = this.layout;
      const g = this.game;

      ctx.save();
      ctx.fillStyle = 'rgba(6, 20, 26, 0.72)';
      ctx.fillRect(0, 0, L.width, L.height);

      const cardW = 440;
      const cardH = 300;
      const cx = (L.width - cardW) / 2;
      const cy = (L.height - cardH) / 2;

      ctx.fillStyle = isWin ? '#102b2a' : '#26171b';
      ctx.strokeStyle = isWin ? '#fde047' : '#f87171';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cardW, cardH, 20);
      ctx.fill();
      ctx.stroke();

      // Showcase AI-generated Golden Dragon emblem inside victory card!
      if (isWin) {
        const dImg = Sprites.getTierSprite(10);
        if (dImg && dImg.width > 0) {
          const dw = 128;
          const dh = dw * (dImg.height / dImg.width);
          ctx.drawImage(dImg, L.width / 2 - dw / 2, cy + 14, dw, dh);
        }
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isWin ? '#fef08a' : '#fca5a5';
      ctx.font = '800 26px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(isWin ? '召唤黄金神龙成功！' : '小蝌蚪被天敌吞噬', L.width / 2, cy + (isWin ? 104 : 62));

      ctx.fillStyle = '#e2f8f3';
      ctx.font = '600 15px system-ui, -apple-system, "PingFang SC", sans-serif';
      const maxTier = Simulation.getTier(g.maxLevelReached);
      ctx.fillText(
        `最高进化：Lv.${g.maxLevelReached} ${maxTier.name}  ·  得分 ${g.score}`,
        L.width / 2,
        cy + (isWin ? 142 : 114)
      );
      ctx.fillStyle = '#99d5cc';
      ctx.font = '500 14px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(
        `最终荷塘 ${Math.round(g.worldSize)}×${Math.round(g.worldSize)}  ·  耗时 ${g.elapsedSec.toFixed(1)}s  ·  吞噬 ${g.eatenCount} 只`,
        L.width / 2,
        cy + (isWin ? 172 : 148)
      );

      if (isWin) {
        this.registerOverlayButton(ctx, {
          x: cx + 32,
          y: cy + 216,
          w: 178,
          h: 50,
          label: '继续神龙畅游',
          fill: '#0f766e',
          text: '#ffffff',
          onClick: () => {
            this.game.continueEndless();
            this.emitState();
          },
        });
        this.registerOverlayButton(ctx, {
          x: cx + cardW - 210,
          y: cy + 216,
          w: 178,
          h: 50,
          label: '再来一局',
          fill: '#eab308',
          text: '#1f2937',
          onClick: () => {
            if (this.callbacks.onRequestRestart) this.callbacks.onRequestRestart();
            else this.resetMode(this.game.modeId, this.game.customConfig);
          },
        });
      } else {
        this.registerOverlayButton(ctx, {
          x: cx + (cardW - 214) / 2,
          y: cy + 206,
          w: 214,
          h: 50,
          label: '重新挑战 (R)',
          fill: '#ef4444',
          text: '#ffffff',
          onClick: () => {
            if (this.callbacks.onRequestRestart) this.callbacks.onRequestRestart();
            else this.resetMode(this.game.modeId, this.game.customConfig);
          },
        });
      }

      ctx.restore();
    }

    registerOverlayButton(ctx, btn) {
      this.overlayButtons.push(btn);
      ctx.fillStyle = btn.fill;
      ctx.beginPath();
      ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 12);
      ctx.fill();
      ctx.fillStyle = btn.text;
      ctx.font = '800 16px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
    }

    hitTestOverlayButton(lx, ly) {
      for (const btn of this.overlayButtons) {
        if (lx >= btn.x && lx <= btn.x + btn.w && ly >= btn.y && ly <= btn.y + btn.h) {
          return btn;
        }
      }
      return null;
    }
  }

  ns.DragonCanvasEngine = DragonCanvasEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
