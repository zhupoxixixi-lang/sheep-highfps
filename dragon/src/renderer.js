(function (root) {
  'use strict';

  const ns = (root.DragonHighFPS = root.DragonHighFPS || {});
  const { CONFIG, Simulation, Sprites, DragonAudio } = ns;

  const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  function shouldIgnoreHotkey(e) {
    const UI = root.ArcadeUI;
    if (UI && typeof UI.shouldIgnoreHotkey === 'function') return UI.shouldIgnoreHotkey(e);
    const t = e.target;
    return Boolean(t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName));
  }

  /**
   * 荷塘进化 Canvas 渲染器。
   * 性能约定（审查报告 D 节）：
   * - rAF + 相位锁帧（nextFrameDueTs）+ MAX_DT_MS 限幅保持不变，默认锁 60 FPS；
   * - 背板 DPR 上限 1.5；水面为屏幕空间平铺贴图（不透明整屏覆盖）；
   * - 精灵、徽标、光晕全部预烘焙为位图，render() 里不读 CSS 变量、不创建渐变；
   * - DOM 更新由 main.js 按 120ms 节流。
   * HUD 字号按 uiScale（逻辑像素 / CSS 像素）放大，保证手机上画布文字 ≥ 12 CSS px（V25）。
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
        fpsCap: 60, // 默认锁 60 FPS 稳帧省电（开发者选项可解锁）
      };

      const UI = root.ArcadeUI;
      if (UI && typeof UI.isDarkTheme === 'function') {
        this.dark = UI.isDarkTheme();
        UI.onThemeChange((dark) => {
          this.dark = dark;
        });
      } else {
        const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        this.dark = Boolean(mq && mq.matches);
        if (mq && typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', (e) => {
            this.dark = e.matches;
          });
        }
      }

      this.game = new Simulation.DragonGameState({
        modeId: 'fair',
        unlimitedSkills: this.settings.unlimitedSkills,
        noDowngrade: this.settings.noDowngrade,
      });

      this.lilyPads = this.createLilyPads();
      this.fireflies = this.createFireflies();

      // 特效收敛（B5）：只保留尾迹、吞噬 burst、进化光环，外加必要的文字反馈
      this.ripples = [];
      this.particles = [];
      this.shockwaves = [];
      this.floatingTexts = [];
      this.banner = null;

      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.zoomPunch = 0;
      this.arenaExpandGlow = 0;

      this.pointerActive = false;
      this.pointerType = 'mouse';
      this.pointerLogical = null;
      this.joyOrigin = null;
      this.joyCurrent = null;
      this.keysDown = new Set();
      this.guideTimer = 0;
      this.waterTime = 0;
      this.rippleEmitTimer = 0;
      this.paused = false;
      // R1 等待开始：首次输入前不推进模拟（不计时、天敌不动），画布中央提示怎么开始
      this.started = false;
      this.coarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

      this.spritesReady = false;
      this.bootTs = performance.now();
      Sprites.whenReady().then(() => {
        this.spritesReady = true;
      });

      this.rafId = 0;
      this.lastFrameTs = 0;
      this.lastRenderedTs = 0;
      this.fpsSmoothed = 0;
      this.lastDtMs = 16.67;
      this.frameTimes = [];
      this.maxFrameHistory = 96;

      this.uiScale = 1;
      this.compactHud = false;
      this.setupHiDPI();
      this.bindEvents();
      this.render(); // 同步画首帧，避免 alpha:false 画布先闪一帧黑/纯色
      this.startLoop();
      this.emitState();
    }

    createLilyPads() {
      const rng = Simulation.createRng(20261128);
      const maxHalf = CONFIG.WORLD.maxSize * 0.5 - 120;
      const pads = [];
      for (let i = 0; i < 60; i++) {
        const rDist = Math.pow(rng(), 0.72) * maxHalf;
        const theta = rng() * Math.PI * 2;
        pads.push({
          x: Math.cos(theta) * rDist,
          y: Math.sin(theta) * rDist,
          radius: 34 + rng() * 52,
          angle: rng() * Math.PI * 2,
          hasFlower: rng() < 0.3,
          flowerOffset: rng() * 14,
          phase: rng() * Math.PI * 2,
        });
      }
      return pads;
    }

    createFireflies() {
      // 萤火虫减半（36 → 18）
      const rng = Simulation.createRng(998877);
      const list = [];
      for (let i = 0; i < 18; i++) {
        list.push({
          x: (rng() - 0.5) * CONFIG.WORLD.maxSize,
          y: (rng() - 0.5) * CONFIG.WORLD.maxSize,
          r: 2.2 + rng() * 2.6,
          phase: rng() * Math.PI * 2,
        });
      }
      return list;
    }

    /** uiScale = 画布逻辑像素 / CSS 像素（≥1，≤2），只在尺寸变化时重算 */
    updateUiScale() {
      const rect = this.canvas.getBoundingClientRect();
      const cssW = rect.width > 0 ? rect.width : this.layout.width;
      this.uiScale = Math.min(2.4, Math.max(1, this.layout.width / cssW));
      this.compactHud = this.uiScale > 1.35;
    }

    setupHiDPI() {
      // 背板 DPR 上限 1.5（1020×1080）：Retina 足够清晰，同时把填充率成本压到最多 1/4
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.updateUiScale();
      const w = Math.round(this.layout.width * dpr);
      const h = Math.round(this.layout.height * dpr);
      // L19：DPR 与背板尺寸都没变时不重建背板（手机地址栏伸缩会连续触发 resize）
      if (this.dpr === dpr && this.canvas.width === w && this.canvas.height === h) return;
      this.dpr = dpr;
      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    releaseAllInput() {
      this.keysDown.clear();
      this.pointerActive = false;
      this.joyOrigin = null;
      this.joyCurrent = null;
      this.game.clearInput();
    }

    bindEvents() {
      window.addEventListener('resize', () => this.setupHiDPI());
      if (typeof ResizeObserver === 'function') {
        new ResizeObserver(() => this.updateUiScale()).observe(this.canvas);
      }

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.lastFrameTs = 0;
          this.releaseAllInput();
        }
      });
      // L1：切窗口时 keyup 会丢失，统一松开所有输入
      window.addEventListener('blur', () => this.releaseAllInput());

      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button > 1) return;
        if (this.game.status !== 'PLAYING') return;
        const pt = this.toLogicalCoords(e);

        if (this.settings.autoPlay) {
          this.updateSettings({ autoPlay: false });
        }

        this.start();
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
          // 合成事件可能没有可捕获的指针
        }
        this.applyPointerInput();
      });

      this.canvas.addEventListener('pointermove', (e) => {
        const pt = this.toLogicalCoords(e);
        this.pointerType = e.pointerType || 'mouse';
        if (this.pointerType === 'mouse' && !this.settings.autoPlay && this.game.status === 'PLAYING') {
          this.start();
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
        if (this.pointerType === 'touch' || this.settings.virtualJoystick) {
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
        if (!MOVE_KEYS.has(e.code)) return;
        if (shouldIgnoreHotkey(e)) return;
        e.preventDefault();
        if (this.settings.autoPlay) {
          this.updateSettings({ autoPlay: false });
        }
        // 改用键盘后，鼠标停在画布上不再抢方向；鼠标再移动时恢复跟随
        if (this.pointerType === 'mouse' && !this.pointerActive) this.pointerLogical = null;
        this.start();
        this.keysDown.add(e.code);
      });

      window.addEventListener('keyup', (e) => {
        if (!this.keysDown.delete(e.code)) return;
        // L1：最后一个移动键松开、且没有按住的指针时，立即停止
        if (this.keysDown.size === 0 && !this.pointerActive) {
          this.game.clearInput();
        }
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
      } else {
        // 同时按住相反方向：停下
        this.game.clearInput();
      }
      return true;
    }

    // === 对外接口 ===

    resetMode(modeId, customConfig = null) {
      this.game.unlimitedSkills = this.settings.unlimitedSkills;
      this.game.noDowngrade = this.settings.noDowngrade;
      this.game.reset(modeId, customConfig);
      this.ripples = [];
      this.particles = [];
      this.shockwaves = [];
      this.floatingTexts = [];
      this.banner = null;
      this.guideTimer = 0;
      this.shakeTimer = 0;
      this.zoomPunch = 0;
      this.arenaExpandGlow = 0;
      this.releaseAllInput();
      this.started = false;
      this.emitState();
    }

    /** 第一次有效输入时开始推进模拟 */
    start() {
      if (this.started) return;
      this.started = true;
      if (this.callbacks.onStart) this.callbacks.onStart();
    }

    updateSettings(partial) {
      Object.assign(this.settings, partial);
      this.audio.enabled = this.settings.sfxEnabled;
      this.game.unlimitedSkills = this.settings.unlimitedSkills;
      this.game.noDowngrade = this.settings.noDowngrade;
      if (partial.autoPlay === false) {
        this.game.clearInput();
      }
      if (partial.autoPlay === true) this.start();
      this.emitState();
    }

    /**
     * 抽屉打开时暂停。关闭后回到“等待开始”，下一次移动才继续（S3：不会一关抽屉就被偷袭）。
     */
    setPaused(paused) {
      this.paused = Boolean(paused);
      if (this.paused) {
        this.releaseAllInput();
        if (this.game.status === 'PLAYING' && !this.settings.autoPlay) this.started = false;
      }
    }

    useDash() {
      this.start();
      if (this.game.useDash()) this.emitState();
    }

    useShield() {
      this.start();
      if (this.game.useShield()) this.emitState();
    }

    useMagnet() {
      this.start();
      if (this.game.useMagnet()) this.emitState();
    }

    /** 冲刺冷却剩余比例 0..1（供技能按钮冷却遮罩，按 120ms 节流读取） */
    getDashCooldownFrac() {
      return Math.max(0, Math.min(1, this.game.player.dashCooldown / CONFIG.PHYSICS.DASH_COOLDOWN));
    }

    jumpToLevel(level) {
      this.start();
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
          started: this.started,
          autoPlay: this.settings.autoPlay,
          xrayMode: this.settings.xrayMode,
        });
      }
    }

    // === 特效 ===

    triggerShake(intensity, duration = 0.25) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }

    spawnRipple(x, y, maxR, color = 'rgba(255, 255, 255, 0.4)', lineWidth = 2) {
      if (this.ripples.length >= 24) this.ripples.shift();
      this.ripples.push({ x, y, r: Math.max(8, maxR * 0.16), maxR, alpha: 0.7, color, lineWidth });
    }

    spawnBurst(x, y, color, count = 10, speed = 160) {
      if (this.particles.length >= 60) return;
      const room = Math.min(count, 60 - this.particles.length);
      for (let i = 0; i < room; i++) {
        const a = (Math.PI * 2 * i) / room + (Math.random() - 0.5) * 0.45;
        const spd = speed * (0.45 + Math.random() * 0.8);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 3 + Math.random() * 4,
          life: 0.4 + Math.random() * 0.35,
          maxLife: 0.75,
          color,
        });
      }
    }

    spawnEvolutionRing(x, y, radius, color) {
      this.shockwaves.push({ x, y, r: radius * 0.6, maxR: radius * 5, alpha: 0.9, color });
    }

    showBanner(title, subtitle, accent) {
      this.banner = { title, subtitle, accent, life: 2.2, maxLife: 2.2 };
    }

    spawnFloatingText(x, y, text, color = '#ffffff') {
      if (this.floatingTexts.length >= 6) this.floatingTexts.shift();
      this.floatingTexts.push({ x, y, text, color, life: 1.1, maxLife: 1.1, rise: 0 });
    }

    processGameEvents() {
      const events = this.game.drainEvents();
      if (!events.length) return;

      for (const ev of events) {
        if (ev.type === 'eat') {
          const tier = Simulation.getTier(ev.preyLevel);
          this.audio.playEat(ev.combo);
          this.spawnRipple(ev.x, ev.y, tier.radius * 2.6, 'rgba(255, 255, 255, 0.55)', 2);
          this.spawnBurst(ev.x, ev.y, tier.glow, 8, 140);
          if (ev.combo >= 3) {
            this.spawnFloatingText(ev.x, ev.y - 20, `连吃 ×${ev.combo}`, '#fff6d6');
          }
        } else if (ev.type === 'cascade') {
          const toTier = Simulation.getTier(ev.toLevel);
          this.audio.playCascade();
          this.spawnBurst(ev.x, ev.y, toTier.glow, 10, 170);
          this.spawnFloatingText(ev.x, ev.y - 28, `${toTier.short}随从 +1`, '#fff6d6');
        } else if (ev.type === 'evolve') {
          const tier = Simulation.getTier(ev.newLevel);
          this.audio.playEvolve(ev.newLevel);
          this.triggerShake(ev.newLevel >= 9 ? 7 : 4, 0.22);
          this.zoomPunch = 0.1;
          this.spawnEvolutionRing(ev.x, ev.y, tier.radius, ev.newLevel === 10 ? '#f5c84c' : '#ffffff');
          this.spawnBurst(ev.x, ev.y, tier.glow, 16, 220);
          this.showBanner(`进化 · Lv.${ev.newLevel} ${ev.tierName}`, '荷塘变大了', ev.newLevel === 10 ? 'gold' : 'accent');
        } else if (ev.type === 'arenaExpand') {
          this.arenaExpandGlow = 1.0;
          if (!this.banner) {
            this.showBanner(`切换到 Lv.${ev.newLevel} ${ev.tierName}`, '练习局 · 不计成绩', 'accent');
          }
        } else if (ev.type === 'skill') {
          this.audio.playSkill(ev.skill);
          const label = ev.skill === 'dash' ? '冲刺' : ev.skill === 'shield' ? '护盾' : '磁吸';
          const col = ev.skill === 'dash' ? '#bdf3ff' : ev.skill === 'shield' ? '#c9f5d6' : '#e2d9ff';
          this.spawnRipple(ev.x, ev.y, this.game.player.radius * 3.4, col, 3);
          this.spawnFloatingText(ev.x, ev.y - 30, label, col);
        } else if (ev.type === 'shieldBreak') {
          this.audio.playShieldBreak();
          this.triggerShake(4, 0.18);
          this.spawnBurst(ev.x, ev.y, '#9fe3b4', 12, 200);
          this.spawnFloatingText(ev.x, ev.y - 28, ev.opening ? '开局护身挡住了' : '挡住了', '#c9f5d6');
        } else if (ev.type === 'downgrade') {
          this.audio.playDowngrade();
          this.triggerShake(7, 0.26);
          this.spawnBurst(ev.x, ev.y, '#f28b8b', 12, 200);
          const msg = ev.lostBuddyOnly ? '随从替你挡了一下' : `被咬了 · 退回 Lv.${ev.newLevel}`;
          this.spawnFloatingText(ev.x, ev.y - 28, msg, '#ffd0d0');
        } else if (ev.type === 'win') {
          this.audio.playWin();
          this.triggerShake(6, 0.3);
          this.spawnEvolutionRing(ev.x, ev.y, 110, '#f5c84c');
        } else if (ev.type === 'lose') {
          this.audio.playLose();
          this.triggerShake(8, 0.3);
          this.spawnBurst(ev.x, ev.y, '#f28b8b', 16, 220);
        }
      }

      this.emitState();
    }

    // === rAF 主循环（相位锁帧，勿改） ===

    startLoop() {
      this.nextFrameDueTs = 0;
      const tick = (now) => {
        this.rafId = requestAnimationFrame(tick);

        if (this.paused) {
          this.lastFrameTs = 0;
          this.nextFrameDueTs = 0;
          return;
        }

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

      if (!this.started && this.game.status === 'PLAYING') {
        // 等待开始：只让生物原地轻轻摆尾，不推进模拟
        const g = this.game;
        g.player.swimPhase += dtSec * 4.5;
        for (const e of g.entities) e.swimPhase += dtSec * 4;
        return;
      }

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

      // 尾迹水纹
      this.rippleEmitTimer -= dtSec;
      if (this.game.status === 'PLAYING' && p.speed > 40 && this.rippleEmitTimer <= 0) {
        this.rippleEmitTimer = p.dashTimer > 0 ? 0.08 : 0.18;
        const wakeX = p.x - Math.cos(p.angle) * p.radius * 0.85;
        const wakeY = p.y - Math.sin(p.angle) * p.radius * 0.85;
        this.spawnRipple(
          wakeX,
          wakeY,
          p.radius * (p.dashTimer > 0 ? 2.2 : 1.5),
          p.dashTimer > 0 ? 'rgba(189, 243, 255, 0.6)' : 'rgba(255, 255, 255, 0.3)',
          p.dashTimer > 0 ? 2.4 : 1.5
        );
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += (rp.maxR - rp.r) * (1 - Math.exp(-4.2 * dtSec)) + 18 * dtSec;
        rp.alpha -= dtSec * 1.1;
        if (rp.alpha <= 0.01) this.ripples.splice(i, 1);
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.r += (sw.maxR - sw.r) * (1 - Math.exp(-5.0 * dtSec)) + 60 * dtSec;
        sw.alpha -= dtSec * 1.4;
        if (sw.alpha <= 0.01) this.shockwaves.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dtSec;
        pt.y += pt.vy * dtSec;
        pt.vx *= Math.exp(-3.1 * dtSec);
        pt.vy *= Math.exp(-3.1 * dtSec);
        pt.life -= dtSec;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.rise += 36 * dtSec;
        ft.life -= dtSec;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      if (this.banner) {
        this.banner.life -= dtSec;
        if (this.banner.life <= 0) this.banner = null;
      }
    }

    // === 渲染 ===

    render() {
      const ctx = this.ctx;
      const L = this.layout;
      const cam = this.game.camera;
      const theme = CONFIG.THEME[this.dark ? 'dark' : 'light'];
      const effectiveZoom = cam.zoom * (1 + this.zoomPunch);

      // 1. 屏幕空间平铺水面（任意缩放下成本恒定；不透明整屏覆盖，触发整屏丢弃快路径）
      const waterBmp = Sprites.getWaterTile(this.dark);
      if (waterBmp) {
        const tileSize = Math.round(320 * (0.62 + effectiveZoom * 0.32));
        let offX = (((-cam.x * effectiveZoom) % tileSize) + tileSize) % tileSize;
        let offY = (((-cam.y * effectiveZoom) % tileSize) + tileSize) % tileSize;
        if (offX > 0) offX -= tileSize;
        if (offY > 0) offY -= tileSize;
        for (let tx = offX; tx < L.width; tx += tileSize) {
          for (let ty = offY; ty < L.height; ty += tileSize) {
            ctx.drawImage(waterBmp, tx, ty, tileSize + 1, tileSize + 1);
          }
        }
      } else {
        ctx.fillStyle = theme.water;
        ctx.fillRect(0, 0, L.width, L.height);
      }

      // 2. 世界坐标
      const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
      const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
      const px = 1 / effectiveZoom;

      ctx.save();
      ctx.translate(L.width * 0.5 + shakeX, L.height * 0.5 + shakeY);
      ctx.scale(effectiveZoom, effectiveZoom);
      ctx.translate(-cam.x, -cam.y);

      this.drawPondEnvironment(ctx, theme, px);
      this.drawWakeRibbon(ctx);
      this.drawRipples(ctx);
      // 精灵首次加载期间（最多 1 秒）先不画生物，避免闪一下兜底色块
      if (this.spritesReady || performance.now() - this.bootTs > 1000) {
        this.drawEntities(ctx, px, effectiveZoom);
        this.drawPlayerAndBuddies(ctx, px);
      }
      this.drawShockwaves(ctx, px);
      this.drawParticles(ctx);
      this.drawFloatingTexts(ctx, effectiveZoom);

      if (this.settings.xrayMode || this.guideTimer > 0) {
        this.drawDebugAndGuide(ctx, px);
      }

      ctx.restore();

      // 3. 屏幕空间 HUD
      this.drawOffscreenThreatIndicators(ctx, theme);
      this.drawTopHud(ctx, theme);
      this.drawMiniMap(ctx, theme);
      this.drawEvolutionBanner(ctx, theme);
      this.drawVirtualJoystickOverlay(ctx);
      if (!this.started && this.game.status === 'PLAYING') this.drawStartPrompt(ctx, theme);
    }

    drawStartPrompt(ctx, theme) {
      const L = this.layout;
      const u = this.uiScale;
      const title = this.coarsePointer ? '拖动手指开始' : '移动鼠标或按方向键开始';
      const sub = this.game.elapsedSec > 0 ? '已暂停 · 动一下就继续' : '吃掉同级或更小的生物，避开红圈天敌';
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(17 * u)}px ${FONT}`;
      const tw = ctx.measureText(title).width;
      ctx.font = `400 ${Math.round(13 * u)}px ${FONT}`;
      const sw = ctx.measureText(sub).width;
      const bw = Math.min(L.width - 24 * u, Math.max(tw, sw) + 40 * u);
      const bh = 62 * u;
      const bx = (L.width - bw) / 2;
      const by = L.height * 0.74 - bh / 2;
      ctx.fillStyle = theme.hudBg;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 12 * u);
      ctx.fill();
      ctx.fillStyle = theme.hudText;
      ctx.font = `700 ${Math.round(17 * u)}px ${FONT}`;
      ctx.fillText(title, L.width / 2, by + 22 * u);
      ctx.fillStyle = theme.hudText2;
      ctx.font = `400 ${Math.round(13 * u)}px ${FONT}`;
      ctx.fillText(sub, L.width / 2, by + 44 * u);
      ctx.restore();
    }

    drawPondEnvironment(ctx, theme, px) {
      const vis = this.game.getVisibleHalfExtents();
      const cam = this.game.camera;
      const innerHalf = this.game.getArenaHalf() - CONFIG.WORLD.margin;

      const minX = cam.x - vis.halfW - 140;
      const maxX = cam.x + vis.halfW + 140;
      const minY = cam.y - vis.halfH - 140;
      const maxY = cam.y + vis.halfH + 140;

      // 1. 水纹弧线（透明度 0.06）
      ctx.save();
      ctx.strokeStyle = this.dark ? 'rgba(170, 230, 225, 0.06)' : 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 2.5 * Math.min(px, 2.2);
      const step = Math.round(260 / Math.max(0.45, this.game.camera.zoom));
      const driftX = (this.waterTime * 14) % step;
      const driftY = (this.waterTime * 9) % step;
      const sx0 = Math.floor(minX / step) * step - step;
      const sy0 = Math.floor(minY / step) * step - step;
      const baseWave = 36 / Math.max(0.45, this.game.camera.zoom);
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

      // 2. 荷塘边界外的深水（4 个轴对齐矩形）
      ctx.save();
      ctx.fillStyle = theme.waterDeep;
      if (minY < -innerHalf) ctx.fillRect(minX, minY, maxX - minX, -innerHalf - minY);
      if (maxY > innerHalf) ctx.fillRect(minX, innerHalf, maxX - minX, maxY - innerHalf);
      const midTop = Math.max(minY, -innerHalf);
      const midBot = Math.min(maxY, innerHalf);
      if (midBot > midTop) {
        if (minX < -innerHalf) ctx.fillRect(minX, midTop, -innerHalf - minX, midBot - midTop);
        if (maxX > innerHalf) ctx.fillRect(innerHalf, midTop, maxX - innerHalf, midBot - midTop);
      }

      // 边界线：扩张时短暂提亮（关键反馈）
      ctx.strokeStyle = this.arenaExpandGlow > 0.05 ? `rgba(245, 200, 76, ${0.5 + this.arenaExpandGlow * 0.4})` : theme.rim;
      ctx.lineWidth = (3 + this.arenaExpandGlow * 3) * Math.min(px, 2.4);
      ctx.strokeRect(-innerHalf, -innerHalf, innerHalf * 2, innerHalf * 2);
      ctx.restore();

      // 3. 荷叶、荷花（扁平 SVG 烘焙位图）
      const leafImg = Sprites.getExtraAsset('lotusLeaf');
      const flowerImg = Sprites.getExtraAsset('lotusFlower');
      if (leafImg) {
        ctx.save();
        for (const pad of this.lilyPads) {
          if (Math.abs(pad.x) > innerHalf + 120 || Math.abs(pad.y) > innerHalf + 120) continue;
          if (pad.x + pad.radius < minX || pad.x - pad.radius > maxX || pad.y + pad.radius < minY || pad.y - pad.radius > maxY) continue;
          const sway = Math.sin(this.waterTime * 0.85 + pad.phase) * 0.05;
          ctx.save();
          ctx.translate(pad.x, pad.y);
          ctx.rotate(pad.angle + sway);
          ctx.globalAlpha = theme.leafAlpha;
          ctx.drawImage(leafImg, -pad.radius, -pad.radius, pad.radius * 2, pad.radius * 2);
          if (pad.hasFlower && flowerImg) {
            const fr = pad.radius * 0.5;
            ctx.globalAlpha = Math.min(1, theme.leafAlpha + 0.2);
            ctx.drawImage(flowerImg, -fr + pad.flowerOffset * 0.4, -fr, fr * 2, fr * 2);
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // 4. 萤火虫
      ctx.save();
      ctx.fillStyle = this.dark ? '#cdeedd' : '#fff8d8';
      for (const ff of this.fireflies) {
        const fx = ff.x + Math.cos(this.waterTime * 0.45 + ff.phase) * 38;
        const fy = ff.y + Math.sin(this.waterTime * 0.38 + ff.phase) * 32;
        if (fx < minX || fx > maxX || fy < minY || fy > maxY) continue;
        ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(this.waterTime * 2.2 + ff.phase));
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
      // Lv.9/10 的身体本身就是缎带，不再叠加尾迹
      if (p.level >= 9) return;

      const count = Math.min(16, trail.length);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < count; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        const frac = 1 - i / count;
        ctx.strokeStyle = p.dashTimer > 0 ? `rgba(189, 243, 255, ${frac * 0.4})` : `rgba(255, 255, 255, ${frac * 0.2})`;
        ctx.lineWidth = Math.max(2, p.radius * 0.66 * frac);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawRipples(ctx) {
      if (!this.ripples.length) return;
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

    drawEntities(ctx, px, zoom) {
      const pLv = this.game.player.level;
      const vis = this.game.getVisibleHalfExtents();
      const cam = this.game.camera;
      const pad = 220;
      // 徽标最小 18 CSS px 高（文字约 11.4 CSS px）
      const badgeMinH = (18 * this.uiScale) / zoom;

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
          alpha: e.spawnAlpha,
          showBadge: this.settings.showLevelBadges,
          relation,
          waterTime: this.waterTime,
          px,
          badgeMinH,
        });
      }
    }

    drawPlayerAndBuddies(ctx, px) {
      const p = this.game.player;
      const buddies = this.game.getVisualBuddies();

      // 磁吸：一圈旋转虚线标出吸附范围
      if (p.magnetTimer > 0) {
        const magR = CONFIG.PHYSICS.MAGNET_RANGE + p.radius * 3.2;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(this.waterTime * 0.8);
        ctx.strokeStyle = 'rgba(226, 217, 255, 0.7)';
        ctx.lineWidth = 2 * px;
        ctx.setLineDash([10 * px, 8 * px]);
        ctx.beginPath();
        ctx.arc(0, 0, magR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 随从
      for (let i = 0; i < buddies.length; i++) {
        const b = buddies[i];
        const trailIdx = Math.min(p.trail.length - 1, 6 + i * 5);
        const pt = p.trail[trailIdx] || { x: p.x, y: p.y, angle: p.angle };
        const lateral = (i % 2 === 0 ? 1 : -1) * (p.radius * 0.48);
        Sprites.drawCreature(ctx, {
          x: pt.x - Math.sin(pt.angle) * lateral,
          y: pt.y + Math.cos(pt.angle) * lateral,
          angle: pt.angle,
          level: b.level,
          swimPhase: p.swimPhase - (i + 1) * 0.9,
          scale: 0.62,
          alpha: 0.92,
          relation: 'neutral',
          waterTime: this.waterTime,
          px,
        });
      }

      // 玩家：只在受击后闪烁
      const invulnAlpha = p.hitFlash > 0 ? 0.65 + 0.35 * Math.sin(this.waterTime * 26) : 1;
      Sprites.drawCreature(ctx, {
        x: p.x,
        y: p.y,
        angle: p.angle,
        level: p.level,
        swimPhase: p.swimPhase,
        scale: 1 + p.evolveFlash * 0.2,
        alpha: invulnAlpha,
        isPlayer: true,
        trail: p.trail,
        showBadge: false,
        relation: 'player',
        waterTime: this.waterTime,
        eatPop: p.eatPop,
        px,
      });

      // 护盾 / 不掉级 / 开局护身（虚线）
      const guard = this.game.isOpeningGuardActive();
      if (p.shieldTimer > 0 || this.settings.noDowngrade || guard) {
        const sr = p.radius * 1.5 + Math.sin(this.waterTime * 5) * 2;
        ctx.save();
        ctx.strokeStyle =
          p.shieldTimer > 0 ? 'rgba(170, 240, 196, 0.9)' : this.settings.noDowngrade ? 'rgba(245, 200, 76, 0.6)' : 'rgba(255, 255, 255, 0.6)';
        ctx.fillStyle = p.shieldTimer > 0 ? 'rgba(170, 240, 196, 0.12)' : 'rgba(0, 0, 0, 0)';
        ctx.lineWidth = 2.5 * px;
        if (p.shieldTimer <= 0) ctx.setLineDash([6 * px, 6 * px]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    drawShockwaves(ctx, px) {
      if (!this.shockwaves.length) return;
      ctx.save();
      for (const sw of this.shockwaves) {
        ctx.globalAlpha = Math.max(0, sw.alpha);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = (2 + 3 * sw.alpha) * px;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawParticles(ctx) {
      if (!this.particles.length) return;
      ctx.save();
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

    drawFloatingTexts(ctx, zoom) {
      if (!this.floatingTexts.length) return;
      const k = this.uiScale / zoom; // CSS px → 世界单位
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(14 * k)}px ${FONT}`;
      ctx.lineWidth = 3 * k;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(16, 24, 28, 0.7)';
      for (const ft of this.floatingTexts) {
        ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
        const y = ft.y - ft.rise * k;
        ctx.strokeText(ft.text, ft.x, y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, y);
      }
      ctx.restore();
    }

    drawDebugAndGuide(ctx, px) {
      const p = this.game.player;
      const P = CONFIG.PHYSICS;

      ctx.save();
      if (this.settings.xrayMode) {
        ctx.lineWidth = 2 * px;
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.92)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * P.EAT_RADIUS_MULT, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
        ctx.setLineDash([4 * px, 4 * px]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.78, 0, Math.PI * 2);
        ctx.stroke();

        const safeR = this.game.getSafeSpawnDistance(Math.min(CONFIG.MAX_LEVEL, p.level + 1));
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.setLineDash([10 * px, 8 * px]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, safeR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const e of this.game.entities) {
          const isPred = e.level > p.level;
          const hitR = isPred ? e.radius * P.PREDATOR_HIT_MULT : e.radius * 0.78 * P.EAT_RADIUS_MULT;
          ctx.strokeStyle = isPred ? 'rgba(239, 68, 68, 0.94)' : 'rgba(74, 222, 128, 0.88)';
          ctx.beginPath();
          ctx.arc(e.x, e.y, hitR, 0, Math.PI * 2);
          ctx.stroke();
          if (isPred) {
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(e.x + e.vx * 0.5, e.y + e.vy * 0.5);
            ctx.stroke();
          }
        }
      }

      const rec = this.game.lastAiVector;
      if (rec) {
        const len = p.radius + 84;
        const ex = p.x + rec.x * len;
        const ey = p.y + rec.y * len;
        ctx.strokeStyle = '#f5c84c';
        ctx.fillStyle = '#f5c84c';
        ctx.lineWidth = 3 * px;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        const ang = Math.atan2(rec.y, rec.x);
        const ah = 15 * px;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang - 0.45) * ah, ey - Math.sin(ang - 0.45) * ah);
        ctx.lineTo(ex - Math.cos(ang + 0.45) * ah, ey - Math.sin(ang + 0.45) * ah);
        ctx.closePath();
        ctx.fill();

        if (rec.targetId) {
          const target = this.game.entities.find((e) => e.id === rec.targetId);
          if (target) {
            const pulse = 1.38 + Math.sin(this.waterTime * 10) * 0.12;
            ctx.beginPath();
            ctx.arc(target.x, target.y, target.radius * pulse, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    drawOffscreenThreatIndicators(ctx, theme) {
      const threats = this.game.getOffscreenThreats();
      if (!threats.length) return;

      const L = this.layout;
      const u = this.uiScale;
      const cx = L.width * 0.5;
      const cy = L.height * 0.5;
      const rx = L.width * 0.5 - 22 * u;
      const ry = L.height * 0.5 - 22 * u;
      const topLimit = 60 * u;

      ctx.save();
      ctx.font = `700 ${Math.round(12 * u)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < Math.min(4, threats.length); i++) {
        const th = threats[i];
        const cos = Math.cos(th.angle);
        const sin = Math.sin(th.angle);
        const scale = Math.min(rx / Math.max(0.001, Math.abs(cos)), ry / Math.max(0.001, Math.abs(sin)));
        const ix = cx + cos * scale;
        const iy = Math.max(topLimit, Math.min(L.height - 22 * u, cy + sin * scale));

        ctx.globalAlpha = 0.55 + th.urgency * 0.45;
        ctx.save();
        ctx.translate(ix, iy);
        ctx.rotate(th.angle);
        ctx.fillStyle = theme.danger;
        ctx.beginPath();
        ctx.moveTo(12 * u, 0);
        ctx.lineTo(-7 * u, -8 * u);
        ctx.lineTo(-3 * u, 0);
        ctx.lineTo(-7 * u, 8 * u);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const bx = ix - cos * 18 * u;
        const by = iy - sin * 18 * u;
        ctx.fillStyle = theme.danger;
        ctx.beginPath();
        ctx.arc(bx, by, 10 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(th.level), bx, by + 0.5);
      }
      ctx.restore();
    }

    drawTopHud(ctx, theme) {
      const L = this.layout;
      const u = this.uiScale;
      const p = this.game.player;
      const tier = Simulation.getTier(p.level);
      const prog = this.game.getTierProgress();

      const x = 8 * u;
      const y = 8 * u;
      const w = L.width - x * 2;
      const h = 46 * u;
      const padX = 12 * u;
      const row1 = y + 15 * u;
      const row2 = y + 33 * u;

      ctx.save();
      ctx.fillStyle = theme.hudBg;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10 * u);
      ctx.fill();

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.hudText;
      ctx.font = `700 ${Math.round(15 * u)}px ${FONT}`;
      const title = `Lv.${p.level} ${tier.name}`;
      ctx.fillText(title, x + padX, row1);
      let leftW = ctx.measureText(title).width;

      ctx.font = `600 ${Math.round(12 * u)}px ${FONT}`;
      if (p.level >= CONFIG.MAX_LEVEL) {
        ctx.fillStyle = theme.hudText2;
        const t = this.game.practiceRun ? '练习局 · 自由畅游' : '已到最高阶 · 自由畅游';
        ctx.fillText(t, x + padX, row2);
        leftW = Math.max(leftW, ctx.measureText(t).width);
      } else {
        ctx.fillStyle = theme.hudText2;
        const label = '进化';
        ctx.fillText(label, x + padX, row2);
        let cx = x + padX + ctx.measureText(label).width + 8 * u;
        const pipR = 4.5 * u;
        for (let i = 0; i < prog.needed; i++) {
          ctx.fillStyle = i < prog.sameCount ? theme.accent : theme.hudTrack;
          ctx.beginPath();
          ctx.arc(cx + pipR, row2, pipR, 0, Math.PI * 2);
          ctx.fill();
          cx += pipR * 2 + 4 * u;
        }
        if (prog.prevCount > 0) {
          const prevTier = Simulation.getTier(prog.prevLevel);
          const t = `+${prevTier.short} ${prog.prevCount}/${prog.mergeCount}`;
          ctx.fillStyle = theme.hudText2;
          ctx.fillText(t, cx + 4 * u, row2);
          cx += 4 * u + ctx.measureText(t).width;
        }
        leftW = Math.max(leftW, cx - (x + padX));
      }

      // 右侧：10 阶进度链
      const chainW = Math.min(230 * u, w - padX * 2 - leftW - 24 * u);
      if (chainW > 90 * u) {
        const chainX = x + w - padX - chainW;
        const chainY = y + 16 * u;
        const stepX = chainW / (CONFIG.MAX_LEVEL - 1);
        ctx.strokeStyle = theme.hudTrack;
        ctx.lineWidth = 3 * u;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(chainX, chainY);
        ctx.lineTo(chainX + chainW, chainY);
        ctx.stroke();
        ctx.strokeStyle = theme.accent;
        ctx.beginPath();
        ctx.moveTo(chainX, chainY);
        ctx.lineTo(chainX + chainW * this.game.getEvolutionProgress(), chainY);
        ctx.stroke();

        for (let lv = 1; lv <= CONFIG.MAX_LEVEL; lv++) {
          const dx = chainX + (lv - 1) * stepX;
          const active = lv === p.level;
          ctx.fillStyle = lv <= p.level ? theme.accent : theme.hudTrack;
          ctx.beginPath();
          ctx.arc(dx, chainY, (active ? 6 : 3.5) * u, 0, Math.PI * 2);
          ctx.fill();
          if (active) {
            ctx.fillStyle = theme.onAccent;
            ctx.beginPath();
            ctx.arc(dx, chainY, 2.5 * u, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = theme.hudText2;
        ctx.textAlign = 'right';
        ctx.fillText(`荷塘 ${Math.round(this.game.worldSize)}m`, chainX + chainW, row2);
      }
      ctx.restore();
    }

    drawMiniMap(ctx, theme) {
      const L = this.layout;
      const u = this.uiScale;
      const mapSize = Math.round(96 * Math.min(u, 1.4));
      const inset = 10 * u;
      const mx = L.width - mapSize - inset;
      const my = L.height - mapSize - inset;
      const curWorld = this.game.worldSize;
      // 地图范围随荷塘一起放大（当前荷塘约占 45%，Lv.10 时铺满），小荷塘时也看得清
      const maxWorld = Math.min(CONFIG.WORLD.maxSize, curWorld * 2.2);
      const span = mapSize - 12;

      ctx.save();
      ctx.fillStyle = theme.hudBg;
      ctx.beginPath();
      ctx.roundRect(mx, my, mapSize, mapSize, 10 * Math.min(u, 1.4));
      ctx.fill();

      const innerSpan = span * (curWorld / maxWorld);
      const ix = mx + (mapSize - innerSpan) / 2;
      const iy = my + (mapSize - innerSpan) / 2;
      ctx.fillStyle = theme.hudTrack;
      ctx.fillRect(ix, iy, innerSpan, innerSpan);
      ctx.strokeStyle = this.arenaExpandGlow > 0.05 ? theme.gold : theme.accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ix, iy, innerSpan, innerSpan);

      const p = this.game.player;
      const toMapX = (wx) => mx + mapSize * 0.5 + (wx / maxWorld) * span;
      const toMapY = (wy) => my + mapSize * 0.5 + (wy / maxWorld) * span;
      const dotK = Math.min(u, 1.4);
      for (const e of this.game.entities) {
        const ex = toMapX(e.x);
        const ey = toMapY(e.y);
        if (ex < mx + 3 || ex > mx + mapSize - 3 || ey < my + 3 || ey > my + mapSize - 3) continue;
        ctx.fillStyle = e.level > p.level ? theme.danger : e.level === p.level ? theme.accent : theme.hudText2;
        ctx.beginPath();
        ctx.arc(ex, ey, (e.level > p.level ? 2.2 : 1.5) * dotK, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = theme.hudText;
      ctx.beginPath();
      ctx.arc(toMapX(p.x), toMapY(p.y), 3.5 * dotK, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawEvolutionBanner(ctx, theme) {
      if (!this.banner) return;
      const L = this.layout;
      const u = this.uiScale;
      const b = this.banner;
      const elapsed = b.maxLife - b.life;
      const alpha = elapsed < 0.2 ? elapsed / 0.2 : b.life < 0.4 ? b.life / 0.4 : 1;
      const slideY = elapsed < 0.2 ? (1 - elapsed / 0.2) * -10 * u : 0;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(18 * u)}px ${FONT}`;
      const tw = ctx.measureText(b.title).width;
      ctx.font = `400 ${Math.round(13 * u)}px ${FONT}`;
      const sw = ctx.measureText(b.subtitle).width;
      const bw = Math.min(L.width - 16 * u, Math.max(tw, sw) + 48 * u);
      const bh = 56 * u;
      const bx = (L.width - bw) / 2;
      const by = 62 * u + slideY;

      ctx.fillStyle = theme.hudBg;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 12 * u);
      ctx.fill();

      ctx.fillStyle = b.accent === 'gold' ? theme.gold : theme.accent;
      ctx.font = `700 ${Math.round(18 * u)}px ${FONT}`;
      ctx.fillText(b.title, L.width / 2, by + 20 * u);
      ctx.fillStyle = theme.hudText2;
      ctx.font = `400 ${Math.round(13 * u)}px ${FONT}`;
      ctx.fillText(b.subtitle, L.width / 2, by + 40 * u);
      ctx.restore();
    }

    drawVirtualJoystickOverlay(ctx) {
      if (!this.settings.virtualJoystick || !this.pointerActive || !this.joyOrigin || !this.joyCurrent) return;
      const u = this.uiScale;
      const ox = this.joyOrigin.x;
      const oy = this.joyOrigin.y;
      const dx = this.joyCurrent.x - ox;
      const dy = this.joyCurrent.y - oy;
      const dist = Math.hypot(dx, dy);
      const maxR = 46 * u;
      const kx = ox + (dist > maxR ? (dx / dist) * maxR : dx);
      const ky = oy + (dist > maxR ? (dy / dist) * maxR : dy);

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.fillStyle = 'rgba(16, 24, 28, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, maxR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(kx, ky, 18 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ns.DragonCanvasEngine = DragonCanvasEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
