(function (root) {
  'use strict';

  const ns = (root.DinoHighFPS = root.DinoHighFPS || {});
  const { CONFIG, Physics, Sprites, SoundEngine } = ns;

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(hexA, hexB, t) {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
    const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
    const bl = Math.round(lerp(a & 255, b & 255, t));
    return `rgb(${r}, ${g}, ${bl})`;
  }

  const hasDOM = typeof document !== 'undefined';

  class HighFpsDinoRunner {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {object} callbacks onStatusChange / onAnnounce / onGamepadChange / onFrame
     * @param {object} [options]
     * @param {number} [options.worldWidth]  logical width (decided once at init; 600 on phones)
     * @param {boolean} [options.darkMode]   page uses the dark theme
     * @param {'keyboard'|'touch'} [options.inputHint] which on-canvas prompt wording to use
     */
    constructor(canvas, callbacks = {}, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.callbacks = callbacks;
      this.sound = new SoundEngine();

      this.world = { ...CONFIG.WORLD, width: options.worldWidth || CONFIG.WORLD.width };
      this.groundYPos = this.world.groundY - CONFIG.TREX_CONFIG.height;
      this.inputHint = options.inputHint === 'touch' ? 'touch' : 'keyboard';

      // Runtime mod/settings state
      this.settings = {
        legacyBugMode: false,
        fpsCap: 60, // Default phase-locked 60 FPS for steady pacing & low power (developer option can unlock)
        subpixelSmooth: true,
        particlesEnabled: true,
        showHitboxes: false,
        godMode: false,
        slowMode: false,
        audioCues: false,
        sfxEnabled: true,
        themeMode: 'auto', // 'auto' | 'day' | 'night'
        baseSpeed: CONFIG.NORMAL_MODE.speed,
        maxSpeed: CONFIG.NORMAL_MODE.maxSpeed,
        gravity: CONFIG.TREX_CONFIG.gravity,
      };

      // Page theme (set by main.js via ArcadeUI.onThemeChange). Canvas colours come from
      // CONFIG.THEME and baked sprite atlases; nothing reads CSS inside render().
      this.systemDarkMode = Boolean(options.darkMode);
      this.atlasDay = null;
      this.atlasNight = null;
      this.dpr = 0;
      this.cssScale = 1; // CSS px per logical px, refreshed on resize only

      // Game state
      this.status = 'WAITING'; // 'WAITING' | 'PLAYING' | 'PAUSED' | 'CRASHED'
      this.crashedAt = -Infinity;
      this.runAssisted = false; // practice run (invincible / slow / custom physics) → no high score
      this.lastRunAssisted = false;
      this.lastRunNewRecord = false;
      this.rafId = 0;
      this.lastFrameTs = 0;
      this.lastRenderedTs = 0;

      // Telemetry
      this.frameTimes = [];
      this.maxFrameHistory = 96;
      this.fpsSmoothed = 0;
      this.lastDtMs = 16.67;

      // Core simulation fields
      this.distanceRan = 0;
      this.runningTimeMs = 0;
      this.currentSpeed = this.settings.baseSpeed;
      // Phones use a narrower world (shorter look-ahead), so keep a separate record per width
      this.highScoreKey = this.world.width === CONFIG.WORLD.width
        ? CONFIG.HIGH_SCORE_STORAGE_KEY
        : `${CONFIG.HIGH_SCORE_STORAGE_KEY}_w${this.world.width}`;
      this.resumeCountdownMs = 0; // > 0 while a 3-2-1 resume countdown is running
      this.highestScore = this.loadHighScore();
      this.hiFlashing = false;
      this.hiFlashTimer = 0;
      this.hiFlashCount = 0;
      this.hiBounds = { x: 0, y: 0, width: 0, height: 0 };

      // Achievement (100pt flash)
      this.achievementActive = false;
      this.achievementScore = 0;
      this.achievementFlashTimer = 0;
      this.achievementFlashCount = 0;
      this.lastMilestone = 0;

      // Night mode cycle
      this.nightActive = false;
      this.nightOpacity = 0;
      this.nightTimerMs = 0;
      this.lastInvertCycle = 0;
      this.moonPhase = 0;
      // Start left of the scoreboard so the moon never sits behind the HI score
      this.moonX = Math.round(this.world.width * 0.55);
      this.stars = this.createStars();

      // Entities
      this.trex = this.createTrexState();
      this.obstacles = [];
      this.obstacleHistory = [];
      this.clouds = [];
      this.particles = [];
      this.horizonSegments = this.createHorizonSegments();
      this.lastCollisionDebug = null;

      // Gamepad
      this.gamepadConnected = false;
      this.prevGamepadState = { jump: false, duck: false, restart: false };

      this.seedInitialClouds();
      this.setupCanvasHiDPI();
      this.bindSystemEvents();
      this.startLoop();
    }

    createTrexState() {
      return {
        xPos: CONFIG.TREX_CONFIG.xPos,
        yPos: this.groundYPos,
        velocity: 0,
        jumping: false,
        ducking: false,
        speedDrop: false,
        reachedMinHeight: false,
        animTimerMs: 0,
        animFrame: 0,
        blinkTimerMs: 0,
        blinkDelayMs: randomInt(1200, CONFIG.TREX_CONFIG.blinkMaxDelayMs),
        blinking: false,
        stepDustTimerMs: 0,
      };
    }

    createHorizonSegments() {
      // Two wide seamless ground tiles with procedural pebbles & bumps
      const tileWidth = this.world.width;
      const makeTile = (xStart) => {
        const bumps = [];
        for (let bx = 28; bx < tileWidth - 28; bx += randomInt(44, 108)) {
          bumps.push({
            offset: bx,
            kind: Math.random() > 0.45 ? 'ridge' : 'pebble',
            w: randomInt(6, 18),
            h: randomInt(2, 5),
            yOff: randomInt(4, 10),
          });
        }
        return { x: xStart, width: tileWidth, bumps };
      };
      return [makeTile(0), makeTile(tileWidth)];
    }

    createStars() {
      const stars = [];
      const seg = this.world.width / CONFIG.NIGHT_CONFIG.numStars;
      for (let i = 0; i < CONFIG.NIGHT_CONFIG.numStars; i++) {
        stars.push({
          x: randomInt(Math.round(seg * i + 20), Math.round(seg * (i + 1) - 20)),
          y: randomInt(22, CONFIG.NIGHT_CONFIG.starMaxY),
          variant: i,
        });
      }
      return stars;
    }

    seedInitialClouds() {
      const w = this.world.width;
      this.clouds = [
        { x: Math.round(w * 0.29), y: 54, gap: randomInt(140, 320) },
        { x: Math.round(w * 0.71), y: 40, gap: randomInt(140, 320) },
      ];
    }

    now() {
      return performance.now();
    }

    setupCanvasHiDPI() {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      const rect = typeof this.canvas.getBoundingClientRect === 'function'
        ? this.canvas.getBoundingClientRect()
        : null;
      if (rect && rect.width > 0) {
        this.cssScale = rect.width / this.world.width;
      }

      const targetW = Math.round(this.world.width * dpr);
      const targetH = Math.round(this.world.height * dpr);
      // Mobile address-bar show/hide fires resize repeatedly: skip re-allocating the
      // backing store (and clearing the canvas) when nothing actually changed (L19).
      if (dpr === this.dpr && this.canvas.width === targetW && this.canvas.height === targetH) {
        return;
      }
      if (dpr !== this.dpr) {
        this.atlasDay = null;
        this.atlasNight = null;
      }
      this.dpr = dpr;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = true;
    }

    /** Page theme changed (light ↔ dark). Rebakes sprites lazily on the next frame. */
    setDarkMode(dark) {
      const v = Boolean(dark);
      if (v === this.systemDarkMode) return;
      this.systemDarkMode = v;
      this.atlasDay = null;
    }

    bindSystemEvents() {
      const releaseInputs = () => {
        // Key-up events are lost while the window is unfocused / hidden; release held
        // duck & jump so the runner is not stuck crouching after returning (L7).
        this.triggerJumpRelease();
        this.triggerDuckRelease();
      };

      this._onResize = () => this.setupCanvasHiDPI();

      this._onVisibility = () => {
        if (!hasDOM || !document.hidden) return;
        this.resumeCountdownMs = 0;
        releaseInputs();
        if (this.status === 'PLAYING') this.setPaused(true);
      };

      this._onBlur = () => {
        this.resumeCountdownMs = 0;
        releaseInputs();
        if (this.status === 'PLAYING') this.setPaused(true);
      };

      if (typeof root.addEventListener !== 'function') return;
      root.addEventListener('resize', this._onResize);
      root.addEventListener('blur', this._onBlur);
      if (hasDOM) document.addEventListener('visibilitychange', this._onVisibility);

      root.addEventListener('gamepadconnected', () => {
        this.gamepadConnected = true;
        this.callbacks.onGamepadChange?.(true);
      });
      root.addEventListener('gamepaddisconnected', () => {
        this.gamepadConnected = false;
        this.callbacks.onGamepadChange?.(false);
      });
    }

    getModeConfig() {
      const base = this.settings.slowMode ? CONFIG.SLOW_MODE : CONFIG.NORMAL_MODE;
      return {
        ...base,
        speed: this.settings.slowMode ? CONFIG.SLOW_MODE.speed : this.settings.baseSpeed,
        maxSpeed: this.settings.slowMode ? CONFIG.SLOW_MODE.maxSpeed : this.settings.maxSpeed,
      };
    }

    getGravity() {
      return this.settings.slowMode ? CONFIG.TREX_CONFIG.slowGravity : this.settings.gravity;
    }

    getInitialJumpVelocity() {
      return this.settings.slowMode
        ? CONFIG.TREX_CONFIG.slowInitialJumpVelocity
        : CONFIG.TREX_CONFIG.initialJumpVelocity;
    }

    /** True when the current settings make this a practice run that must not set a high score. */
    isAssistedConfig() {
      const s = this.settings;
      return Boolean(
        s.godMode ||
        s.slowMode ||
        s.legacyBugMode ||
        Math.abs(s.baseSpeed - CONFIG.NORMAL_MODE.speed) > 1e-6 ||
        Math.abs(s.maxSpeed - CONFIG.NORMAL_MODE.maxSpeed) > 1e-6 ||
        Math.abs(s.gravity - CONFIG.TREX_CONFIG.gravity) > 1e-6
      );
    }

    updateSettings(patch) {
      Object.assign(this.settings, patch);
      // Top speed can never be below the starting speed (L17)
      if (!(this.settings.maxSpeed >= this.settings.baseSpeed)) {
        this.settings.maxSpeed = this.settings.baseSpeed;
      }
      // Once a run used practice aids it stays a practice run until the next start (L8)
      if ((this.status === 'PLAYING' || this.status === 'PAUSED') && this.isAssistedConfig()) {
        this.runAssisted = true;
      }
      this.sound.sfxEnabled = this.settings.sfxEnabled;
      this.sound.audioCuesEnabled = this.settings.audioCues;

      if (!this.settings.audioCues) {
        this.sound.stopFootsteps(false);
      } else if (this.status === 'PLAYING' && !this.trex.jumping) {
        this.sound.startFootsteps();
      }

      const mode = this.getModeConfig();
      if (this.status === 'WAITING') {
        this.currentSpeed = mode.speed;
      } else if (this.currentSpeed < mode.speed) {
        this.currentSpeed = mode.speed;
      } else if (this.currentSpeed > mode.maxSpeed) {
        this.currentSpeed = mode.maxSpeed;
      }

      if (this.settings.themeMode === 'day') {
        this.nightActive = false;
      } else if (this.settings.themeMode === 'night') {
        this.nightActive = true;
      }
    }

    loadHighScore() {
      try {
        const val = Number(localStorage.getItem(this.highScoreKey));
        return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
      } catch {
        return 0;
      }
    }

    saveHighScore(score) {
      this.highestScore = Math.max(0, Math.floor(score));
      try {
        localStorage.setItem(this.highScoreKey, String(this.highestScore));
      } catch {
        // Ignore private browsing quota errors
      }
    }

    getScore() {
      return Math.round(this.distanceRan * CONFIG.DISTANCE_CONFIG.coefficient);
    }

    // Input actions
    triggerJumpPress() {
      this.sound.ensureContext();
      if (this.status === 'WAITING') {
        this.startNewRun(true);
        return;
      }
      if (this.status === 'PAUSED') {
        this.setPaused(false);
        return;
      }
      if (this.status === 'CRASHED') {
        // Players are usually still hammering jump at the moment of impact: give them a
        // short beat to see the result before a jump press restarts (L6).
        if (this.canRestartFromJump()) this.restart();
        return;
      }
      if (this.status === 'PLAYING' && !this.trex.jumping && !this.trex.ducking) {
        this.beginJump();
      }
    }

    canRestartFromJump() {
      return this.status === 'CRASHED' && this.now() - this.crashedAt >= CONFIG.RESTART_COOLDOWN_MS;
    }

    triggerJumpRelease() {
      if (this.status === 'PLAYING' && this.trex.jumping) {
        if (this.trex.reachedMinHeight && this.trex.velocity < CONFIG.TREX_CONFIG.dropVelocity) {
          this.trex.velocity = CONFIG.TREX_CONFIG.dropVelocity;
        }
      }
    }

    triggerDuckPress() {
      if (this.status !== 'PLAYING') return;
      if (this.trex.jumping) {
        this.trex.speedDrop = true;
        this.trex.velocity = Math.max(this.trex.velocity, 1);
      } else {
        this.trex.ducking = true;
      }
    }

    triggerDuckRelease() {
      this.trex.speedDrop = false;
      this.trex.ducking = false;
    }

    beginJump() {
      this.trex.jumping = true;
      this.trex.ducking = false;
      this.trex.speedDrop = false;
      this.trex.reachedMinHeight = false;
      this.trex.velocity = this.getInitialJumpVelocity() - this.currentSpeed / 10;
      this.spawnDustBurst(this.trex.xPos + 14, this.world.groundY - 2, 6);
      if (this.settings.audioCues) {
        this.sound.stopFootsteps(true);
      } else {
        this.sound.playJump();
      }
    }

    startNewRun(withInitialJump) {
      const mode = this.getModeConfig();
      this.status = 'PLAYING';
      this.distanceRan = 0;
      this.runningTimeMs = 0;
      this.currentSpeed = mode.speed;
      this.obstacles = [];
      this.obstacleHistory = [];
      this.particles = [];
      this.lastCollisionDebug = null;
      this.achievementActive = false;
      this.lastMilestone = 0;
      this.nightTimerMs = 0;
      this.lastInvertCycle = 0;
      if (this.settings.themeMode === 'auto') {
        this.nightActive = false;
        this.nightOpacity = 0;
      }
      this.trex = this.createTrexState();
      this.hiFlashing = false;
      this.runAssisted = this.isAssistedConfig();

      if (this.settings.audioCues) {
        this.sound.startAudioCueBackground();
      }
      if (withInitialJump) {
        this.beginJump();
      }
      this.callbacks.onStatusChange?.(this.status);
    }

    restart() {
      this.sound.stopAll();
      this.startNewRun(false);
      this.sound.playJump();
    }

    setPaused(paused) {
      this.resumeCountdownMs = 0; // any explicit pause / resume cancels a pending countdown
      if (paused && this.status === 'PLAYING') {
        this.triggerJumpRelease();
        this.triggerDuckRelease();
        this.status = 'PAUSED';
        this.sound.stopAll();
        this.callbacks.onStatusChange?.(this.status);
      } else if (!paused && this.status === 'PAUSED') {
        this.status = 'PLAYING';
        this.lastFrameTs = performance.now();
        if (this.settings.audioCues && !this.trex.jumping) {
          this.sound.startFootsteps();
        }
        this.callbacks.onStatusChange?.(this.status);
      }
    }

    togglePause() {
      if (this.status === 'PLAYING') this.setPaused(true);
      else if (this.status === 'PAUSED' && this.resumeCountdownMs > 0) this.resumeCountdownMs = 0;
      else if (this.status === 'PAUSED') this.setPaused(false);
    }

    /** Resume a paused run after a short 3-2-1 countdown (used when the settings drawer closes). */
    resumeWithCountdown(ms = CONFIG.RESUME_COUNTDOWN_MS) {
      if (this.status !== 'PAUSED') return;
      this.resumeCountdownMs = Math.max(1, ms);
    }

    handleCanvasClick(offsetX, offsetY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = (offsetX / rect.width) * this.world.width;
      const y = (offsetY / rect.height) * this.world.height;

      // While running every tap is a jump: the HI area must never swallow it or wipe the
      // high score (L5). The double-tap reset only works between runs.
      if (this.status === 'PLAYING') {
        this.hiFlashing = false;
        this.triggerJumpPress();
        return;
      }

      // Double-tap the HI score (between runs) to reset it
      if (
        this.highestScore > 0 &&
        x >= this.hiBounds.x &&
        x <= this.hiBounds.x + this.hiBounds.width &&
        y >= this.hiBounds.y &&
        y <= this.hiBounds.y + this.hiBounds.height
      ) {
        if (this.hiFlashing) {
          this.saveHighScore(0);
          this.hiFlashing = false;
          this.callbacks.onAnnounce?.('最高分已清零');
        } else {
          this.hiFlashing = true;
          this.hiFlashTimer = 0;
          this.hiFlashCount = 0;
          this.callbacks.onAnnounce?.('再次点击 HI 清零最高分');
        }
        return;
      }

      if (this.hiFlashing) {
        this.hiFlashing = false;
      }

      this.triggerJumpPress();
    }

    spawnDustBurst(x, y, count) {
      if (!this.settings.particlesEnabled) return;
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + randomInt(-6, 6),
          y: y + randomInt(-2, 2),
          vx: -(this.currentSpeed * 0.32 + Math.random() * 1.4),
          vy: -(0.5 + Math.random() * 1.6),
          size: randomInt(2, 4),
          lifeMs: 0,
          maxLifeMs: randomInt(220, 420),
        });
      }
    }

    pollGamepad() {
      if (!navigator.getGamepads) return;
      const pads = navigator.getGamepads();
      let active = null;
      for (const pad of pads) {
        if (pad && pad.connected) {
          active = pad;
          break;
        }
      }
      if (!active) return;

      const jump = Boolean(active.buttons[0]?.pressed || active.buttons[12]?.pressed);
      const duck = Boolean(active.buttons[1]?.pressed || active.buttons[13]?.pressed);
      const restart = Boolean(active.buttons[9]?.pressed);

      if (jump && !this.prevGamepadState.jump) this.triggerJumpPress();
      if (!jump && this.prevGamepadState.jump) this.triggerJumpRelease();
      if (duck && !this.prevGamepadState.duck) this.triggerDuckPress();
      if (!duck && this.prevGamepadState.duck) this.triggerDuckRelease();
      if (restart && !this.prevGamepadState.restart && this.status === 'CRASHED') this.restart();

      this.prevGamepadState = { jump, duck, restart };
    }

    addNewObstacle() {
      const mode = this.getModeConfig();
      const defs = CONFIG.OBSTACLE_DEFS;
      let chosen = null;

      for (let tries = 0; tries < 10; tries++) {
        const candidate = defs[randomInt(0, defs.length - 1)];
        const minSpeed = this.settings.slowMode ? candidate.minSpeed / 2 : candidate.minSpeed;
        if (this.currentSpeed < minSpeed) continue;
        if (this.isDuplicateObstacle(candidate.type)) continue;
        chosen = candidate;
        break;
      }
      if (!chosen) chosen = defs[0];

      let size = randomInt(1, CONFIG.OBSTACLE_RULES.maxObstacleLength);
      const multSpeed = this.settings.slowMode ? chosen.multipleSpeed / 2 : chosen.multipleSpeed;
      if (size > 1 && this.currentSpeed < multSpeed) {
        size = 1;
      }

      const totalWidth = chosen.width * size;
      let yPos;
      if (Array.isArray(chosen.yOffsetsFromGround)) {
        const idx = randomInt(0, chosen.yOffsetsFromGround.length - 1);
        yPos = this.world.groundY - chosen.yOffsetsFromGround[idx];
      } else {
        yPos = this.world.groundY - chosen.yOffsetFromGround;
      }

      const minGapBase = this.settings.slowMode ? chosen.minGap * 1.5 : chosen.minGap;
      const { minGap, maxGap } = Physics.computeObstacleGapBounds(
        totalWidth,
        this.currentSpeed,
        minGapBase,
        mode.gapCoefficient,
        CONFIG.OBSTACLE_RULES.maxGapCoefficient,
        this.settings.audioCues
      );

      const speedOffset = chosen.speedOffset
        ? Math.random() > 0.5 ? chosen.speedOffset : -chosen.speedOffset
        : 0;

      this.obstacles.push({
        typeDef: chosen,
        type: chosen.type,
        size,
        width: totalWidth,
        height: chosen.height,
        xPos: this.world.width + chosen.width,
        yPos,
        gap: randomInt(minGap, maxGap),
        speedOffset,
        followingCreated: false,
        jumpAlerted: false,
        animTimerMs: 0,
        animFrame: 0,
        collisionBoxes: Physics.buildObstacleCollisionBoxes(chosen, size),
      });

      this.obstacleHistory.unshift(chosen.type);
      if (this.obstacleHistory.length > CONFIG.OBSTACLE_RULES.maxObstacleDuplication) {
        this.obstacleHistory.length = CONFIG.OBSTACLE_RULES.maxObstacleDuplication;
      }
    }

    isDuplicateObstacle(type) {
      let count = 0;
      for (const h of this.obstacleHistory) {
        count = h === type ? count + 1 : 0;
      }
      return count >= CONFIG.OBSTACLE_RULES.maxObstacleDuplication;
    }

    stepSimulation(rawDtMs) {
      const { dtMs, dtFrames } = Physics.normalizeDelta(rawDtMs, CONFIG.MAX_DT_MS);
      const legacy = this.settings.legacyBugMode;
      const mode = this.getModeConfig();

      // Update HI flash timer even when paused/crashed
      if (this.hiFlashing) {
        this.hiFlashTimer += dtMs;
        if (this.hiFlashTimer >= 260) {
          this.hiFlashTimer = 0;
          this.hiFlashCount++;
          if (this.hiFlashCount > 8) {
            this.hiFlashing = false;
          }
        }
      }

      if (this.status === 'WAITING') {
        this.trex.blinkTimerMs += dtMs;
        if (!this.trex.blinking && this.trex.blinkTimerMs >= this.trex.blinkDelayMs) {
          this.trex.blinking = true;
          this.trex.blinkTimerMs = 0;
        } else if (this.trex.blinking && this.trex.blinkTimerMs >= 160) {
          this.trex.blinking = false;
          this.trex.blinkTimerMs = 0;
          this.trex.blinkDelayMs = randomInt(1800, CONFIG.TREX_CONFIG.blinkMaxDelayMs);
        }
        this.updateNightVisuals(dtFrames, legacy);
        return;
      }

      if (this.status === 'PAUSED' && this.resumeCountdownMs > 0) {
        this.resumeCountdownMs -= dtMs;
        if (this.resumeCountdownMs <= 0) this.setPaused(false);
        return;
      }

      if (this.status !== 'PLAYING') {
        return;
      }

      this.runningTimeMs += dtMs;

      // 1. Jump physics (exact midpoint integration; legacy mode rounds per frame)
      if (this.trex.jumping) {
        const res = Physics.stepJump(
          {
            yPos: this.trex.yPos,
            velocity: this.trex.velocity,
            gravity: this.getGravity(),
            groundYPos: this.groundYPos,
            minJumpY: this.groundYPos - CONFIG.TREX_CONFIG.minJumpHeight,
            maxJumpY: this.groundYPos - CONFIG.TREX_CONFIG.maxJumpHeight,
            speedDrop: this.trex.speedDrop,
            speedDropCoefficient: CONFIG.TREX_CONFIG.speedDropCoefficient,
            dropVelocity: CONFIG.TREX_CONFIG.dropVelocity,
            reachedMinHeight: this.trex.reachedMinHeight,
          },
          dtFrames,
          legacy
        );
        this.trex.yPos = res.yPos;
        this.trex.velocity = res.velocity;
        this.trex.reachedMinHeight = res.reachedMinHeight;

        if (res.landed) {
          const wasSpeedDrop = this.trex.speedDrop;
          this.trex.jumping = false;
          this.trex.speedDrop = false;
          this.trex.reachedMinHeight = false;
          if (wasSpeedDrop) {
            this.trex.ducking = true;
          }
          this.spawnDustBurst(this.trex.xPos + 16, this.world.groundY - 2, wasSpeedDrop ? 10 : 6);
          if (this.settings.audioCues) {
            this.sound.startFootsteps();
          }
        }
      } else {
        // Running / Ducking animation frame timer
        const frameMs = this.trex.ducking
          ? CONFIG.TREX_CONFIG.duckingFrameMs
          : CONFIG.TREX_CONFIG.runningFrameMs;
        this.trex.animTimerMs += dtMs;
        if (this.trex.animTimerMs >= frameMs) {
          this.trex.animTimerMs -= frameMs;
          this.trex.animFrame = 1 - this.trex.animFrame;
        }
        // Subtle footstep dust
        this.trex.stepDustTimerMs += dtMs;
        if (this.trex.stepDustTimerMs >= 140) {
          this.trex.stepDustTimerMs = 0;
          this.spawnDustBurst(this.trex.xPos + 12, this.world.groundY - 2, 1);
        }
      }

      // 2. Horizon scrolling
      const groundDx = Physics.stepHorizontalDisplacement(this.currentSpeed, dtFrames, legacy);
      for (const seg of this.horizonSegments) {
        seg.x -= groundDx;
      }
      if (this.horizonSegments[0].x <= -this.horizonSegments[0].width) {
        const first = this.horizonSegments.shift();
        first.x = this.horizonSegments[0].x + this.horizonSegments[0].width;
        this.horizonSegments.push(first);
      }

      // 3. Clouds parallax
      const cloudDx = CONFIG.CLOUD_CONFIG.speedFactor * this.currentSpeed * dtFrames * 0.25;
      for (const c of this.clouds) {
        c.x -= cloudDx;
      }
      this.clouds = this.clouds.filter((c) => c.x + CONFIG.CLOUD_CONFIG.width > -10);
      const lastCloud = this.clouds[this.clouds.length - 1];
      if (
        this.clouds.length < CONFIG.CLOUD_CONFIG.maxClouds &&
        (!lastCloud || this.world.width - lastCloud.x > lastCloud.gap) &&
        Math.random() < CONFIG.CLOUD_CONFIG.frequency * dtFrames * 0.08
      ) {
        this.clouds.push({
          x: this.world.width + 20,
          y: randomInt(CONFIG.CLOUD_CONFIG.minSkyY, CONFIG.CLOUD_CONFIG.maxSkyY),
          gap: randomInt(CONFIG.CLOUD_CONFIG.minGap, CONFIG.CLOUD_CONFIG.maxGap),
        });
      }

      // 4. Particles (true delta-time)
      for (const p of this.particles) {
        p.lifeMs += dtMs;
        p.x += p.vx * dtFrames;
        p.y += p.vy * dtFrames;
        p.vy += 0.08 * dtFrames;
      }
      this.particles = this.particles.filter((p) => p.lifeMs < p.maxLifeMs);

      // 5. Obstacles
      const hasObstacles = this.runningTimeMs > mode.clearTime;
      if (hasObstacles) {
        for (const ob of this.obstacles) {
          const obSpeed = this.currentSpeed + ob.speedOffset;
          ob.xPos -= Physics.stepHorizontalDisplacement(obSpeed, dtFrames, legacy);
          if (ob.typeDef.numFrames) {
            ob.animTimerMs += dtMs;
            if (ob.animTimerMs >= ob.typeDef.frameRateMs) {
              ob.animTimerMs -= ob.typeDef.frameRateMs;
              ob.animFrame = (ob.animFrame + 1) % ob.typeDef.numFrames;
            }
          }
        }
        this.obstacles = this.obstacles.filter((ob) => ob.xPos + ob.width > -20);

        if (this.obstacles.length === 0) {
          this.addNewObstacle();
        } else {
          const lastOb = this.obstacles[this.obstacles.length - 1];
          if (!lastOb.followingCreated && lastOb.xPos + lastOb.width + lastOb.gap < this.world.width) {
            this.addNewObstacle();
            lastOb.followingCreated = true;
          }
        }
      }

      // 6. Audio cue proximity alert (log10 speed compensation)
      const firstObstacle = this.obstacles[0];
      if (this.settings.audioCues && hasObstacles && firstObstacle && !firstObstacle.jumpAlerted) {
        const baseThresh = mode.audiocueProximityThreshold;
        const speedRatio = Math.max(1, this.currentSpeed / Math.max(0.1, mode.speed));
        const adjThresh = baseThresh + baseThresh * Math.log10(speedRatio);
        if (firstObstacle.xPos < adjThresh) {
          this.sound.playAudioCueJumpAlert();
          firstObstacle.jumpAlerted = true;
        }
      }

      // 7. Two-phase collision check
      this.lastCollisionDebug = null;
      let crashed = false;
      if (hasObstacles && firstObstacle) {
        const tRexWidth = this.trex.ducking
          ? CONFIG.TREX_CONFIG.widthDuck
          : CONFIG.TREX_CONFIG.width;
        const tRexRect = {
          x: this.trex.xPos,
          y: this.trex.yPos,
          width: tRexWidth,
          height: CONFIG.TREX_CONFIG.height,
        };
        const tRexBoxes = this.trex.ducking
          ? CONFIG.TREX_COLLISION_BOXES.ducking
          : CONFIG.TREX_COLLISION_BOXES.running;
        const obRect = {
          x: firstObstacle.xPos,
          y: firstObstacle.yPos,
          width: firstObstacle.width,
          height: firstObstacle.height,
        };

        const check = Physics.checkTwoPhaseCollision(
          tRexRect,
          tRexBoxes,
          obRect,
          firstObstacle.collisionBoxes
        );
        this.lastCollisionDebug = check;
        if (check.collided && !this.settings.godMode) {
          crashed = true;
        }
      }

      if (crashed) {
        this.handleGameOver();
        return;
      }

      // 8. Distance & speed ramp (acceleration scaled by dtFrames: refresh-rate independent)
      this.distanceRan += this.currentSpeed * dtFrames;
      this.currentSpeed = Physics.stepSpeed(
        this.currentSpeed,
        mode.maxSpeed,
        mode.acceleration,
        dtFrames,
        legacy
      );

      // 9. Milestones (every 100 pts)
      const score = this.getScore();
      const milestone = Math.floor(score / CONFIG.DISTANCE_CONFIG.achievementDistance);
      if (milestone > this.lastMilestone && score > 0) {
        this.lastMilestone = milestone;
        this.achievementActive = true;
        this.achievementScore = milestone * CONFIG.DISTANCE_CONFIG.achievementDistance;
        this.achievementFlashTimer = 0;
        this.achievementFlashCount = 0;
        if (!this.settings.audioCues) {
          this.sound.playScoreMilestone();
        }
      }
      if (this.achievementActive) {
        this.achievementFlashTimer += dtMs;
        if (this.achievementFlashTimer >= CONFIG.DISTANCE_CONFIG.flashDurationMs * 2) {
          this.achievementFlashTimer = 0;
          this.achievementFlashCount++;
          if (this.achievementFlashCount >= CONFIG.DISTANCE_CONFIG.flashIterations) {
            this.achievementActive = false;
          }
        }
      }

      // 10. Day / Night cycle (every 700 pts, lasts 12s)
      if (this.settings.themeMode === 'auto') {
        if (this.nightActive) {
          this.nightTimerMs += dtMs;
          if (this.nightTimerMs >= mode.invertFadeDuration) {
            this.nightActive = false;
            this.nightTimerMs = 0;
          }
        } else if (score > 0) {
          const cycle = Math.floor(score / mode.invertDistance);
          if (cycle > this.lastInvertCycle) {
            this.lastInvertCycle = cycle;
            this.nightActive = true;
            this.nightTimerMs = 0;
            this.moonPhase = (this.moonPhase + 1) % CONFIG.NIGHT_CONFIG.moonPhases;
          }
        }
      } else {
        this.nightActive = this.settings.themeMode === 'night';
      }

      this.updateNightVisuals(dtFrames, legacy);
    }

    updateNightVisuals(dtFrames, legacy) {
      this.nightOpacity = Physics.stepNightOpacity(
        this.nightOpacity,
        this.nightActive,
        CONFIG.NIGHT_CONFIG.fadeSpeedPerFrame60,
        dtFrames,
        legacy
      );

      if (this.nightOpacity > 0.01) {
        const moonStep = legacy
          ? CONFIG.NIGHT_CONFIG.moonSpeedPerFrame60
          : CONFIG.NIGHT_CONFIG.moonSpeedPerFrame60 * dtFrames;
        const starStep = legacy
          ? CONFIG.NIGHT_CONFIG.starSpeedPerFrame60
          : CONFIG.NIGHT_CONFIG.starSpeedPerFrame60 * dtFrames;

        this.moonX -= moonStep;
        if (this.moonX < -40) this.moonX = this.world.width + 20;

        for (const s of this.stars) {
          s.x -= starStep;
          if (s.x < -12) s.x = this.world.width + 12;
        }
      }
    }

    handleGameOver() {
      this.status = 'CRASHED';
      this.crashedAt = this.now();
      this.sound.stopAll();
      this.sound.playHit();
      const score = this.getScore();
      this.lastRunAssisted = this.runAssisted;
      this.lastRunNewRecord = !this.runAssisted && score > this.highestScore && score > 0;
      // Practice runs (invincible / slow / custom physics) never touch the high score (L8)
      if (!this.runAssisted && score > this.highestScore) {
        this.saveHighScore(score);
      }
      this.callbacks.onStatusChange?.(this.status);
      this.callbacks.onAnnounce?.(
        this.runAssisted
          ? `游戏结束，得分 ${score}，练习局不计最高分`
          : `游戏结束，得分 ${score}，最高分 ${this.highestScore}`
      );
    }

    resetHighScore() {
      this.saveHighScore(0);
      this.hiFlashing = false;
    }

    getThemeKeys() {
      return { day: this.systemDarkMode ? 'dayDark' : 'day', night: 'night' };
    }

    ensureAtlases() {
      if (!this.dpr) this.setupCanvasHiDPI();
      const keys = this.getThemeKeys();
      if (!this.atlasDay) this.atlasDay = Sprites.createAtlas(CONFIG.THEME[keys.day], this.dpr);
      if (!this.atlasNight) this.atlasNight = Sprites.createAtlas(CONFIG.THEME[keys.night], this.dpr);
    }

    getPalette() {
      // Day (warm sand, or dark sand in the system dark theme) blends into the deep-blue
      // night via nightOpacity. No colour inversion in either theme (V20).
      const keys = this.getThemeKeys();
      const a = CONFIG.THEME[keys.day];
      const b = CONFIG.THEME[keys.night];
      const t = this.nightOpacity;
      if (t <= 0.001) return a;
      if (t >= 0.999) return b;
      const mix = (k) => lerpColor(a[k], b[k], t);
      return {
        ...(t < 0.5 ? a : b),
        bg: mix('bg'),
        ground: mix('ground'),
        ink: mix('ink'),
        line: mix('line'),
        muted: mix('muted'),
        cloud: mix('cloud'),
        card: mix('card'),
        cardBorder: mix('cardBorder'),
        text2: mix('text2'),
      };
    }

    snap(val) {
      return this.settings.subpixelSmooth ? val : Math.round(val);
    }

    /** Logical font size so canvas text is never smaller than minCssPx on screen (B3). */
    fontPx(logicalPx, minCssPx) {
      const scale = this.cssScale > 0 ? this.cssScale : 1;
      return Math.max(logicalPx, minCssPx / scale);
    }

    /** Draw a sprite from the day and/or night atlas, cross-fading during the transition. */
    drawThemed(ctx, fn) {
      const t = this.nightOpacity;
      if (t <= 0.01) {
        fn(this.atlasDay);
      } else if (t >= 0.99) {
        fn(this.atlasNight);
      } else {
        const prev = ctx.globalAlpha;
        ctx.globalAlpha = prev * (1 - t);
        fn(this.atlasDay);
        ctx.globalAlpha = prev * t;
        fn(this.atlasNight);
        ctx.globalAlpha = prev;
      }
    }

    render() {
      const ctx = this.ctx;
      const w = this.world.width;
      const h = this.world.height;
      this.ensureAtlases();
      const palette = this.getPalette();
      const lineY = this.world.horizonLineY;

      // Sky + sand ground band
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = palette.ground;
      ctx.fillRect(0, lineY + 2, w, h - lineY - 2);

      // 1. Night stars & moon
      if (this.nightOpacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = this.nightOpacity * 0.9;
        for (const s of this.stars) {
          Sprites.drawStar(ctx, this.snap(s.x), s.y, s.variant, palette.star);
        }
        Sprites.drawMoon(ctx, this.moonPhase, this.snap(this.moonX), 26, palette.moon, palette.bg);
        ctx.restore();
      }

      // 2. Clouds
      for (const c of this.clouds) {
        const cx = this.snap(c.x);
        this.drawThemed(ctx, (atlas) => Sprites.drawCloud(ctx, atlas, cx, c.y));
      }

      // 3. Horizon line + soft dune ridges and pebbles
      ctx.fillStyle = palette.line;
      ctx.fillRect(0, lineY, w, 2);
      for (const seg of this.horizonSegments) {
        for (const b of seg.bumps) {
          const bx = this.snap(seg.x + b.offset);
          if (bx < -24 || bx > w + 24) continue;
          if (b.kind === 'ridge') {
            ctx.fillStyle = palette.line;
            ctx.beginPath();
            ctx.roundRect(bx, lineY - b.h + 1, b.w + 6, b.h + 1, [b.h, b.h, 0, 0]);
            ctx.fill();
          } else {
            ctx.fillStyle = palette.muted;
            ctx.beginPath();
            ctx.roundRect(bx, lineY + b.yOff, b.w, 3, 1.5);
            ctx.fill();
          }
        }
      }

      // 4. Particles
      if (this.settings.particlesEnabled && this.particles.length) {
        ctx.save();
        ctx.fillStyle = palette.line;
        for (const p of this.particles) {
          ctx.globalAlpha = Math.max(0, 1 - p.lifeMs / p.maxLifeMs) * 0.5;
          ctx.fillRect(this.snap(p.x), this.snap(p.y), p.size, p.size);
        }
        ctx.restore();
      }

      // 5. Obstacles
      for (const ob of this.obstacles) {
        const ox = this.snap(ob.xPos);
        const oy = this.snap(ob.yPos);
        if (ob.type === 'flyer') {
          this.drawThemed(ctx, (atlas) => Sprites.drawFlyer(ctx, atlas, ob.animFrame, ox, oy));
        } else {
          this.drawThemed(ctx, (atlas) => Sprites.drawRocks(ctx, atlas, ob.type, ob.size, ox, oy));
        }
      }

      // 6. Runner
      let pose = 'IDLE';
      if (this.status === 'CRASHED') {
        pose = 'CRASHED';
      } else if (this.status === 'WAITING') {
        pose = this.trex.blinking ? 'BLINK' : 'IDLE';
      } else if (this.trex.jumping) {
        pose = 'IDLE';
      } else if (this.trex.ducking) {
        pose = this.trex.animFrame === 0 ? 'DUCK1' : 'DUCK2';
      } else {
        pose = this.trex.animFrame === 0 ? 'RUN1' : 'RUN2';
      }

      ctx.save();
      if (this.settings.godMode && this.status === 'PLAYING') {
        ctx.globalAlpha = 0.6;
      }
      const tx = this.snap(this.trex.xPos);
      const ty = this.snap(this.trex.yPos);
      this.drawThemed(ctx, (atlas) => Sprites.drawRunner(ctx, atlas, pose, tx, ty));
      ctx.restore();

      // 7. Collision box overlay (developer option, B key)
      if (this.settings.showHitboxes) {
        this.renderHitboxDebug(ctx);
      }

      // 8. Score & HI
      this.renderScoreboard(ctx, palette);

      // 9. Overlays (WAITING / PAUSED / CRASHED)
      const touch = this.inputHint === 'touch';
      if (this.status === 'CRASHED') {
        this.renderGameOverOverlay(ctx, palette);
      } else if (this.status === 'PAUSED' && this.resumeCountdownMs > 0) {
        const step = CONFIG.RESUME_COUNTDOWN_MS / 3;
        const n = Math.min(3, Math.max(1, Math.ceil(this.resumeCountdownMs / step)));
        this.renderCenteredBanner(ctx, `${n}`, palette);
      } else if (this.status === 'PAUSED') {
        this.renderCenteredBanner(ctx, touch ? '已暂停 · 轻触继续' : '已暂停 · 按空格继续', palette);
      } else if (this.status === 'WAITING') {
        this.renderCenteredBanner(ctx, touch ? '轻触画面开始' : '按空格或 ↑ 开始', palette, 94);
      }
    }

    renderHitboxDebug(ctx) {
      ctx.save();
      // Always render runner boxes even when no obstacles yet
      const tRexW = this.trex.ducking ? CONFIG.TREX_CONFIG.widthDuck : CONFIG.TREX_CONFIG.width;
      const tRexOuter = {
        x: this.trex.xPos + 1,
        y: this.trex.yPos + 1,
        width: tRexW - 2,
        height: CONFIG.TREX_CONFIG.height - 2,
      };
      const tRexBoxes = this.trex.ducking
        ? CONFIG.TREX_COLLISION_BOXES.ducking
        : CONFIG.TREX_COLLISION_BOXES.running;

      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
      ctx.strokeRect(tRexOuter.x, tRexOuter.y, tRexOuter.width, tRexOuter.height);

      ctx.setLineDash([]);
      ctx.strokeStyle = '#ef4444';
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      for (const b of tRexBoxes) {
        const bx = tRexOuter.x + b.x;
        const by = tRexOuter.y + b.y;
        ctx.fillRect(bx, by, b.width, b.height);
        ctx.strokeRect(bx, by, b.width, b.height);
      }

      for (const ob of this.obstacles) {
        const obOuter = {
          x: ob.xPos + 1,
          y: ob.yPos + 1,
          width: ob.width - 2,
          height: ob.height - 2,
        };
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
        ctx.strokeRect(obOuter.x, obOuter.y, obOuter.width, obOuter.height);

        ctx.setLineDash([]);
        ctx.strokeStyle = '#10b981';
        ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
        for (const b of ob.collisionBoxes) {
          const bx = obOuter.x + b.x;
          const by = obOuter.y + b.y;
          ctx.fillRect(bx, by, b.width, b.height);
          ctx.strokeRect(bx, by, b.width, b.height);
        }
      }

      // Highlight colliding pair on impact
      if (this.lastCollisionDebug?.hitPair) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        for (const hb of this.lastCollisionDebug.hitPair) {
          ctx.strokeRect(hb.x, hb.y, hb.width, hb.height);
        }
      }
      ctx.restore();
    }

    renderScoreboard(ctx, palette) {
      const score = this.achievementActive ? this.achievementScore : this.getScore();
      const digits = Math.max(CONFIG.DISTANCE_CONFIG.minDigits, String(score).length);
      const scoreText = String(score).padStart(digits, '0');
      const hiText = `HI ${String(this.highestScore).padStart(digits, '0')}`;
      const fs = this.fontPx(18, 14);

      ctx.save();
      ctx.font = `700 ${fs}px ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'right';

      const rightX = this.world.width - 16;
      const topY = 12;
      const scoreWidth = ctx.measureText(scoreText).width;
      const gap = fs;
      const hiWidth = this.highestScore > 0 ? ctx.measureText(hiText).width : 0;
      let leftEdge = rightX - scoreWidth - (hiWidth ? gap + hiWidth : 0);

      // Practice-run tag
      const showPractice = this.runAssisted && (this.status === 'PLAYING' || this.status === 'PAUSED');
      let tagFs = 0;
      let tagW = 0;
      if (showPractice) {
        tagFs = this.fontPx(12, 12);
        ctx.font = `600 ${tagFs}px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
        tagW = ctx.measureText('练习局').width;
        leftEdge -= tagW + gap;
        ctx.font = `700 ${fs}px ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace`;
      }

      // Soft backing so the moon / clouds never collide with the digits at night
      if (this.nightOpacity > 0.01) {
        ctx.globalAlpha = 0.85 * this.nightOpacity;
        ctx.fillStyle = palette.bg;
        ctx.beginPath();
        ctx.roundRect(leftEdge - 8, topY - 5, rightX - leftEdge + 16, fs + 10, 8);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      const hideScore =
        this.achievementActive &&
        this.achievementFlashTimer < CONFIG.DISTANCE_CONFIG.flashDurationMs;
      if (!hideScore) {
        ctx.fillStyle = palette.ink;
        ctx.fillText(scoreText, rightX, topY);
      }

      if (this.highestScore > 0) {
        const hiRightX = rightX - scoreWidth - gap;
        this.hiBounds = {
          x: hiRightX - hiWidth - 6,
          y: topY - 6,
          width: hiWidth + 12,
          height: fs + 12,
        };
        const hideHi = this.hiFlashing && this.hiFlashCount % 2 === 1;
        if (!hideHi) {
          ctx.globalAlpha = 0.7;
          ctx.fillStyle = palette.ink;
          ctx.fillText(hiText, hiRightX, topY);
          ctx.globalAlpha = 1;
        }
      } else {
        this.hiBounds = { x: 0, y: 0, width: 0, height: 0 };
      }

      if (showPractice) {
        ctx.font = `600 ${tagFs}px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillStyle = palette.player;
        ctx.fillText('练习局', leftEdge, topY + (fs - tagFs) / 2);
      }
      ctx.restore();
    }

    /** B4-style result card drawn on the canvas: rounded 16, title, one line, hint. */
    renderGameOverOverlay(ctx, palette) {
      const score = this.getScore();
      const touch = this.inputHint === 'touch';
      const titleFs = this.fontPx(22, 18);
      const textFs = this.fontPx(14, 13);
      const sans = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      const title = '撞上啦';
      const line = this.lastRunAssisted
        ? `本局 ${score} 分 · 练习局不计最高分`
        : this.lastRunNewRecord
          ? `本局 ${score} 分 · 新纪录！`
          : `本局 ${score} 分 · 最高 ${this.highestScore}`;
      const ready = this.canRestartFromJump();
      const hint = touch ? '轻触再来一局' : '按空格再来一局';

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${titleFs}px ${sans}`;
      const titleW = ctx.measureText(title).width;
      ctx.font = `400 ${textFs}px ${sans}`;
      const lineW = ctx.measureText(line).width;
      const hintW = ctx.measureText(hint).width;

      const pad = this.fontPx(20, 14);
      const gap = textFs * 0.6;
      const cardW = Math.min(this.world.width - 24, Math.max(titleW, lineW, hintW) + pad * 2);
      const cardH = pad * 2 + titleFs + gap + textFs + gap + textFs;
      const cx = this.world.width / 2;
      const top = Math.max(8, (this.world.horizonLineY - cardH) / 2);

      ctx.fillStyle = palette.card;
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - cardW / 2, top, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      let y = top + pad + titleFs / 2;
      ctx.fillStyle = palette.ink;
      ctx.font = `700 ${titleFs}px ${sans}`;
      ctx.fillText(title, cx, y);

      y += titleFs / 2 + gap + textFs / 2;
      ctx.fillStyle = palette.text2;
      ctx.font = `400 ${textFs}px ${sans}`;
      ctx.fillText(line, cx, y);

      y += textFs + gap;
      ctx.fillStyle = palette.player;
      ctx.font = `600 ${textFs}px ${sans}`;
      ctx.globalAlpha = ready ? 1 : 0.35;
      ctx.fillText(hint, cx, y);
      ctx.restore();
    }

    renderCenteredBanner(ctx, text, palette, y = 104) {
      const fs = this.fontPx(15, 13);
      ctx.save();
      ctx.font = `600 ${fs}px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(text).width;
      const bw = tw + fs * 1.6;
      const bh = fs * 2.1;
      const cx = this.world.width / 2;
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = palette.card;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, y - bh / 2, bw, bh, bh / 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.ink;
      ctx.fillText(text, cx, y);
      ctx.restore();
    }

    startLoop() {
      if (typeof root.requestAnimationFrame !== 'function') return; // node tests: no loop
      this.lastFrameTs = performance.now();
      this.lastRenderedTs = this.lastFrameTs;
      this.nextFrameDueTs = 0;

      const tick = (now) => {
        this.rafId = requestAnimationFrame(tick);

        // Phase-locked frame-rate cap (accurate 60 FPS across 60/120/144/240Hz monitors)
        if (this.settings.fpsCap > 0) {
          const minInterval = 1000 / this.settings.fpsCap;
          if (!this.nextFrameDueTs) this.nextFrameDueTs = now;
          if (now + 1.6 < this.nextFrameDueTs) {
            return;
          }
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
          const instantFps = 1000 / rawDt;
          this.fpsSmoothed = this.fpsSmoothed ? lerp(this.fpsSmoothed, instantFps, 0.12) : instantFps;
          this.frameTimes.push(rawDt);
          if (this.frameTimes.length > this.maxFrameHistory) {
            this.frameTimes.shift();
          }
        }

        this.pollGamepad();
        this.stepSimulation(rawDt);
        this.render();
        this.callbacks.onFrame?.({
          fps: this.fpsSmoothed,
          frameTimeMs: this.lastDtMs,
          speed: this.currentSpeed,
          score: this.getScore(),
          highScore: this.highestScore,
          frameTimes: this.frameTimes,
          legacyBugMode: this.settings.legacyBugMode,
        });
      };

      this.rafId = requestAnimationFrame(tick);
    }
  }

  ns.HighFpsDinoRunner = HighFpsDinoRunner;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HighFpsDinoRunner;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
