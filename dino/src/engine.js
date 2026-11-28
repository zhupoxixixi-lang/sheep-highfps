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

  class HighFpsDinoRunner {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.callbacks = callbacks;
      this.sound = new SoundEngine();

      this.world = CONFIG.WORLD;
      this.groundYPos = this.world.groundY - CONFIG.TREX_CONFIG.height;

      // Runtime mod/settings state
      this.settings = {
        legacyBugMode: false,
        fpsCap: 60, // Default locked 60 FPS for steady pacing & low power (unlockable in workbench)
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

      this.systemDarkMode =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;

      // Game state
      this.status = 'WAITING'; // 'WAITING' | 'PLAYING' | 'PAUSED' | 'CRASHED'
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
      this.moonX = this.world.width - 140;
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
      this.clouds = [
        { x: 260, y: 54, gap: randomInt(140, 320) },
        { x: 640, y: 40, gap: randomInt(140, 320) },
      ];
    }

    setupCanvasHiDPI() {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.canvas.width = Math.round(this.world.width * dpr);
      this.canvas.height = Math.round(this.world.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }

    bindSystemEvents() {
      this._onResize = () => this.setupCanvasHiDPI();
      window.addEventListener('resize', this._onResize);

      this._onVisibility = () => {
        if (document.hidden && this.status === 'PLAYING') {
          this.setPaused(true);
        }
      };
      document.addEventListener('visibilitychange', this._onVisibility);

      this._onBlur = () => {
        if (this.status === 'PLAYING') {
          this.setPaused(true);
        }
      };
      window.addEventListener('blur', this._onBlur);

      // Follow modern-web-guidance dark-mode rule: listen to change events on matchMedia
      if (typeof window.matchMedia === 'function') {
        this._darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
        this._onDarkChange = (e) => {
          this.systemDarkMode = e.matches;
        };
        if (typeof this._darkMedia.addEventListener === 'function') {
          this._darkMedia.addEventListener('change', this._onDarkChange);
        } else if (typeof this._darkMedia.addListener === 'function') {
          this._darkMedia.addListener(this._onDarkChange);
        }
      }

      window.addEventListener('gamepadconnected', () => {
        this.gamepadConnected = true;
        this.callbacks.onGamepadChange?.(true);
      });
      window.addEventListener('gamepaddisconnected', () => {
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

    updateSettings(patch) {
      Object.assign(this.settings, patch);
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
        const val = Number(localStorage.getItem(CONFIG.HIGH_SCORE_STORAGE_KEY));
        return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
      } catch {
        return 0;
      }
    }

    saveHighScore(score) {
      this.highestScore = Math.max(0, Math.floor(score));
      try {
        localStorage.setItem(CONFIG.HIGH_SCORE_STORAGE_KEY, String(this.highestScore));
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
        this.restart();
        return;
      }
      if (this.status === 'PLAYING' && !this.trex.jumping && !this.trex.ducking) {
        this.beginJump();
      }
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
      if (paused && this.status === 'PLAYING') {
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
      else if (this.status === 'PAUSED') this.setPaused(false);
    }

    handleCanvasClick(offsetX, offsetY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = (offsetX / rect.width) * this.world.width;
      const y = (offsetY / rect.height) * this.world.height;

      // Chrome's HI double-click reset Easter egg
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

      if (this.status !== 'PLAYING') {
        return;
      }

      this.runningTimeMs += dtMs;

      // 1. T-Rex Jump Physics (exact midpoint integration vs Chrome legacy round)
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

      // 6. Audio Cues proximity alert (Chrome's exact log10 speed compensation)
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

      // 8. Distance & Speed Ramp (THE Chrome 144Hz acceleration bug fix!)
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
      this.sound.stopAll();
      this.sound.playHit();
      const score = this.getScore();
      if (score > this.highestScore) {
        this.saveHighScore(score);
      }
      this.callbacks.onStatusChange?.(this.status);
      this.callbacks.onAnnounce?.(`游戏结束，得分 ${score}，最高分 ${this.highestScore}`);
    }

    getPalette() {
      // Combine system dark mode with in-game Night Mode smoothly via nightOpacity
      const baseBg = this.systemDarkMode ? '#191c22' : '#f7f7f7';
      const baseInk = this.systemDarkMode ? '#d8dee9' : '#535353';
      const invBg = this.systemDarkMode ? '#f2f3f5' : '#181a1f';
      const invInk = this.systemDarkMode ? '#434343' : '#e6e8ec';

      const t = this.nightOpacity;
      return {
        bg: lerpColor(baseBg, invBg, t),
        ink: lerpColor(baseInk, invInk, t),
        muted: lerpColor(this.systemDarkMode ? '#525b6c' : '#b8bec8', this.systemDarkMode ? '#a5acb8' : '#5f6777', t),
      };
    }

    snap(val) {
      return this.settings.subpixelSmooth ? val : Math.round(val);
    }

    render() {
      const ctx = this.ctx;
      const w = this.world.width;
      const h = this.world.height;
      const palette = this.getPalette();

      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, w, h);

      // 1. Night stars & moon
      if (this.nightOpacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = this.nightOpacity * 0.9;
        for (const s of this.stars) {
          Sprites.drawStar(ctx, this.snap(s.x), s.y, s.variant, palette.muted);
        }
        Sprites.drawMoon(ctx, this.moonPhase, this.snap(this.moonX), 26, palette.ink, palette.bg);
        ctx.restore();
      }

      // 2. Clouds
      for (const c of this.clouds) {
        Sprites.drawCloud(ctx, this.snap(c.x), c.y, palette.muted);
      }

      // 3. Horizon ground line + procedural bumps
      ctx.fillStyle = palette.ink;
      ctx.fillRect(0, this.world.horizonLineY, w, 2);
      for (const seg of this.horizonSegments) {
        for (const b of seg.bumps) {
          const bx = this.snap(seg.x + b.offset);
          if (bx < -24 || bx > w + 24) continue;
          if (b.kind === 'ridge') {
            ctx.fillStyle = palette.bg;
            ctx.fillRect(bx, this.world.horizonLineY, b.w, 2);
            ctx.fillStyle = palette.ink;
            ctx.fillRect(bx, this.world.horizonLineY - b.h, b.w, 2);
            ctx.fillRect(bx, this.world.horizonLineY - b.h, 2, b.h + 2);
            ctx.fillRect(bx + b.w - 2, this.world.horizonLineY - b.h, 2, b.h + 2);
          } else {
            ctx.fillStyle = palette.muted;
            ctx.fillRect(bx, this.world.horizonLineY + b.yOff, b.w, 2);
          }
        }
      }

      // 4. Particles
      if (this.settings.particlesEnabled) {
        for (const p of this.particles) {
          const alpha = Math.max(0, 1 - p.lifeMs / p.maxLifeMs) * 0.55;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = palette.ink;
          ctx.fillRect(this.snap(p.x), this.snap(p.y), p.size, p.size);
          ctx.restore();
        }
      }

      // 5. Obstacles
      for (const ob of this.obstacles) {
        const ox = this.snap(ob.xPos);
        const oy = this.snap(ob.yPos);
        if (ob.type === 'pterodactyl') {
          Sprites.drawPterodactyl(ctx, ob.animFrame, ox, oy, palette.ink, palette.bg);
        } else {
          Sprites.drawCactus(ctx, ob.type, ob.size, ox, oy, palette.ink, palette.bg);
        }
      }

      // 6. T-Rex
      let trexPose = 'IDLE';
      if (this.status === 'CRASHED') {
        trexPose = 'CRASHED';
      } else if (this.status === 'WAITING') {
        trexPose = this.trex.blinking ? 'BLINK' : 'IDLE';
      } else if (this.trex.jumping) {
        trexPose = 'IDLE';
      } else if (this.trex.ducking) {
        trexPose = this.trex.animFrame === 0 ? 'DUCK1' : 'DUCK2';
      } else {
        trexPose = this.trex.animFrame === 0 ? 'RUN1' : 'RUN2';
      }

      ctx.save();
      if (this.settings.godMode && this.status === 'PLAYING') {
        ctx.globalAlpha = 0.85;
      }
      Sprites.drawTrex(
        ctx,
        trexPose,
        this.snap(this.trex.xPos),
        this.snap(this.trex.yPos),
        palette.ink,
        palette.bg
      );
      ctx.restore();

      // 7. Two-phase Hitbox Debugger overlay (B key)
      if (this.settings.showHitboxes) {
        this.renderHitboxDebug(ctx);
      }

      // 8. DistanceMeter & HI score
      this.renderScoreboard(ctx, palette);

      // 9. Overlays (WAITING / PAUSED / CRASHED)
      if (this.status === 'CRASHED') {
        this.renderGameOverOverlay(ctx, palette);
      } else if (this.status === 'PAUSED') {
        this.renderCenteredBanner(ctx, 'PAUSED · 按 P 或 空格继续', palette);
      } else if (this.status === 'WAITING') {
        this.renderCenteredBanner(ctx, 'PRESS SPACE / ↑ TO RUN', palette, 94);
      }
    }

    renderHitboxDebug(ctx) {
      ctx.save();
      // Always render T-Rex boxes even when no obstacles yet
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

      ctx.save();
      ctx.font = '700 18px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'right';

      const rightX = this.world.width - 18;
      const topY = 14;

      const hideScore =
        this.achievementActive &&
        this.achievementFlashTimer < CONFIG.DISTANCE_CONFIG.flashDurationMs;
      if (!hideScore) {
        ctx.fillStyle = palette.ink;
        ctx.fillText(scoreText, rightX, topY);
      }

      if (this.highestScore > 0) {
        const scoreWidth = ctx.measureText(scoreText).width;
        const hiRightX = rightX - scoreWidth - 18;
        const hiWidth = ctx.measureText(hiText).width;
        this.hiBounds = {
          x: hiRightX - hiWidth - 6,
          y: topY - 4,
          width: hiWidth + 12,
          height: 26,
        };

        const hideHi = this.hiFlashing && this.hiFlashCount % 2 === 1;
        if (!hideHi) {
          ctx.globalAlpha = 0.72;
          ctx.fillStyle = palette.ink;
          ctx.fillText(hiText, hiRightX, topY);
        }
      }
      ctx.restore();
    }

    renderGameOverOverlay(ctx, palette) {
      ctx.save();
      ctx.fillStyle = palette.ink;
      ctx.font = '800 22px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('G A M E   O V E R', this.world.width / 2, 76);

      Sprites.drawRestartIcon(ctx, this.world.width / 2, 122, palette.ink, palette.bg);
      ctx.restore();
    }

    renderCenteredBanner(ctx, text, palette, y = 104) {
      ctx.save();
      ctx.fillStyle = palette.muted;
      ctx.font = '700 14px ui-monospace, SFMono-Regular, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, this.world.width / 2, y);
      ctx.restore();
    }

    startLoop() {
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
})(typeof globalThis !== 'undefined' ? globalThis : window);
