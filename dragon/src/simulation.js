(function (root) {
  'use strict';

  const ns = (root.DragonHighFPS = root.DragonHighFPS || {});
  const CONFIG = ns.CONFIG || (typeof require === 'function' ? require('./config.js') : null);

  function createRng(seed) {
    let a = (seed >>> 0) || 0x1a2b3c4d;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function damp(cur, target, lambda, dtSec) {
    return lerp(cur, target, 1 - Math.exp(-lambda * dtSec));
  }

  function angleDiff(from, to) {
    let d = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function dampAngle(cur, target, lambda, dtSec) {
    return cur + angleDiff(cur, target) * (1 - Math.exp(-lambda * dtSec));
  }

  function getTier(level) {
    const idx = clamp(Math.round(level) - 1, 0, CONFIG.TIERS.length - 1);
    return CONFIG.TIERS[idx];
  }

  /**
   * Pure deltaTime headless simulation for Summon the Dragon (Dynamic Expanding Pond Edition).
   * World coordinates are centered at (0, 0) spanning [-worldSize/2, +worldSize/2].
   * As player evolves Lv.1 -> Lv.10, playable pond expands smoothly from 1080x1080 to 4800x4800
   * and camera smoothly pulls back from 1.56x to 0.42x!
   */
  class DragonGameState {
    constructor(options = {}) {
      this.modeId = options.modeId || 'fair';
      this.customConfig = options.customConfig || null;
      this.unlimitedSkills = Boolean(options.unlimitedSkills);
      this.noDowngrade = Boolean(options.noDowngrade);
      this.seed = options.seed ?? ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
      this.rng = createRng(this.seed);
      this.nextEntityId = 1;

      this.reset(this.modeId, this.customConfig, this.seed);
    }

    getModeConfig(modeId, customConfig) {
      const base = CONFIG.MODE_PRESETS[modeId] || CONFIG.MODE_PRESETS.fair;
      if (modeId === 'custom' && customConfig) {
        return {
          ...base,
          ...customConfig,
          id: 'custom',
          label: '自定义池',
        };
      }
      return { ...base };
    }

    reset(modeId = this.modeId, customConfig = this.customConfig, seed = null) {
      this.modeId = modeId;
      this.customConfig = customConfig;
      this.modeConfig = this.getModeConfig(modeId, customConfig);
      if (seed !== null && seed !== undefined) {
        this.seed = seed >>> 0;
      } else {
        this.seed = ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
      }
      this.rng = createRng(this.seed);
      this.nextEntityId = 1;

      const startTier = getTier(1);

      this.status = 'PLAYING'; // PLAYING | WON | LOST
      this.endlessAfterWin = false;
      this.practiceRun = false; // 用过直跳形态的局：不弹胜利结算
      this.openingGuardUsed = false; // 开局护身（R1）：前 openingGuardSec 秒内第一次被天敌碰到只弹开
      this.elapsedSec = 0;
      this.score = 0;
      this.eatenCount = 0;
      this.maxLevelReached = 1;
      this.comboCount = 0;
      this.comboTimer = 0;

      // Dynamic expanding pond arena size centered at (0, 0)
      this.worldSize = startTier.worldSize;
      this.targetWorldSize = startTier.worldSize;

      // Player starts at pond center (0, 0)
      this.player = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        speed: 0,
        level: 1,
        radius: startTier.radius,
        swimPhase: 0,
        invulnTimer: 1.5,
        dashTimer: 0,
        dashCooldown: 0,
        shieldTimer: 0,
        magnetTimer: 0,
        hitFlash: 0,
        evolveFlash: 0,
        eatPop: 0,
        trail: [],
      };

      this.buddies = {};
      for (let lv = 1; lv <= CONFIG.MAX_LEVEL; lv++) {
        this.buddies[lv] = 0;
      }

      const initSkills = this.modeConfig.initialSkills || { dash: 2, shield: 1, magnet: 1 };
      this.skills = {
        dash: initSkills.dash,
        shield: initSkills.shield,
        magnet: initSkills.magnet,
      };
      this.skillRechargeTimer = 0;

      this.input = {
        hasTarget: false,
        targetX: 0,
        targetY: 0,
        dirX: 0,
        dirY: 0,
        useDir: false,
      };

      this.camera = {
        x: 0,
        y: 0,
        zoom: startTier.camZoom,
      };

      this.entities = [];
      this.events = [];
      this.spawnTimer = 0;
      this.pendingRebalance = false;
      this.lastAiVector = { x: 0, y: 0, targetId: null, threatCount: 0, reason: '' };

      this.populateInitialPond();
      this.seedTrail();
    }

    getArenaHalf() {
      return this.worldSize * 0.5;
    }

    getPlayableLimit() {
      return Math.max(200, this.worldSize * 0.5 - CONFIG.WORLD.margin);
    }

    getEffectiveMaxEntities() {
      const tier = getTier(this.player.level);
      return this.modeConfig.maxEntities + (tier.extraEntities || 0);
    }

    seedTrail() {
      this.player.trail = [];
      for (let i = 0; i < 48; i++) {
        this.player.trail.push({
          x: this.player.x,
          y: this.player.y + i * 6,
          angle: this.player.angle,
        });
      }
    }

    drainEvents() {
      const out = this.events;
      this.events = [];
      return out;
    }

    emitEvent(type, payload = {}) {
      this.events.push({ type, ...payload });
    }

    /**
     * 进化所需“同阶数量”（含玩家自己）。随等级递增，各模式可调：
     * need(L) = base + floor((L - 1) / every) * step
     */
    getEvolveNeed(level = this.player.level) {
      const rule = this.modeConfig.evolveNeed || { base: 2, step: 1, every: 3 };
      return rule.base + Math.floor((clamp(level, 1, CONFIG.MAX_LEVEL) - 1) / rule.every) * rule.step;
    }

    /** 低阶随从合成上一阶随从所需数量（各模式可调，默认 3） */
    getMergeCount() {
      return this.modeConfig.mergeCount || CONFIG.PHYSICS.MERGE_COUNT;
    }

    getEvolutionProgress() {
      if (this.player.level >= CONFIG.MAX_LEVEL) return 1;
      const lv = this.player.level;
      const need = this.getEvolveNeed(lv);
      const sameBuddies = this.buddies[lv] || 0;
      const prevBuddies = lv > 1 ? this.buddies[lv - 1] || 0 : 0;
      const subFrac = clamp((sameBuddies + prevBuddies / this.getMergeCount()) / Math.max(1, need - 1), 0, 0.999);
      return clamp((lv - 1 + subFrac) / (CONFIG.MAX_LEVEL - 1), 0, 1);
    }

    getTierProgress() {
      const lv = this.player.level;
      const same = this.buddies[lv] || 0;
      const prev = lv > 1 ? this.buddies[lv - 1] || 0 : 0;
      return {
        level: lv,
        sameCount: 1 + same,
        needed: this.getEvolveNeed(lv),
        prevLevel: lv > 1 ? lv - 1 : 0,
        prevCount: prev,
        mergeCount: this.getMergeCount(),
      };
    }

    getVisualBuddies() {
      const list = [];
      for (let lv = this.player.level; lv >= Math.max(1, this.player.level - 2); lv--) {
        const count = this.buddies[lv] || 0;
        for (let i = 0; i < count; i++) {
          list.push({ level: lv, slot: list.length });
        }
      }
      return list;
    }

    setPlayerLevel(targetLevel) {
      const lv = clamp(Math.round(targetLevel), 1, CONFIG.MAX_LEVEL);
      const oldSize = Math.round(this.targetWorldSize);
      const nextTier = getTier(lv);

      this.player.level = lv;
      this.player.radius = nextTier.radius;
      this.player.invulnTimer = Math.max(this.player.invulnTimer, 1.1);
      this.player.evolveFlash = 1.0;
      this.maxLevelReached = Math.max(this.maxLevelReached, lv);
      this.targetWorldSize = nextTier.worldSize;

      for (let k = 1; k <= CONFIG.MAX_LEVEL; k++) {
        this.buddies[k] = 0;
      }
      if (nextTier.worldSize > oldSize) {
        this.emitEvent('arenaExpand', {
          oldSize,
          newSize: nextTier.worldSize,
          newLevel: lv,
          tierName: nextTier.name,
        });
      }
      // 直跳是调试/练习功能：本局标记为练习局，不触发胜利结算；从胜利画面跳回低阶时恢复游戏
      this.practiceRun = true;
      this.endlessAfterWin = true;
      if (this.status === 'WON') {
        this.status = 'PLAYING';
      }
      this.rebalancePondAroundLevel();
    }

    continueEndless() {
      if (this.status === 'WON') {
        this.status = 'PLAYING';
        this.endlessAfterWin = true;
      }
    }

    ingestPrey(preyLevel, worldX, worldY) {
      const p = this.player;
      const lv = p.level;
      // 只有 L-2..L 阶的猎物计入随从；更低阶的只加分（不再被“上调”为 L-2 阶随从）
      const countsAsBuddy = preyLevel >= Math.max(1, lv - 2) && preyLevel <= lv;
      const effectiveTier = preyLevel;

      this.eatenCount += 1;
      this.comboCount = this.comboTimer > 0 ? this.comboCount + 1 : 1;
      this.comboTimer = 2.8;
      p.eatPop = 1.0;
      this.score += Math.round(10 * Math.pow(2, preyLevel - 1) * (1 + Math.min(this.comboCount - 1, 8) * 0.1));

      this.emitEvent('eat', {
        x: worldX,
        y: worldY,
        preyLevel,
        combo: this.comboCount,
      });

      if (lv >= CONFIG.MAX_LEVEL || !countsAsBuddy) {
        return { evolved: false, cascaded: false };
      }

      this.buddies[effectiveTier] = (this.buddies[effectiveTier] || 0) + 1;

      let cascaded = false;
      let evolved = false;

      const mergeCount = this.getMergeCount();
      for (let k = Math.max(1, lv - 2); k < lv; k++) {
        while ((this.buddies[k] || 0) >= mergeCount) {
          this.buddies[k] -= mergeCount;
          this.buddies[k + 1] = (this.buddies[k + 1] || 0) + 1;
          cascaded = true;
          this.emitEvent('cascade', {
            x: p.x,
            y: p.y,
            fromLevel: k,
            toLevel: k + 1,
          });
        }
      }

      while (p.level < CONFIG.MAX_LEVEL && (this.buddies[p.level] || 0) >= this.getEvolveNeed(p.level) - 1) {
        this.buddies[p.level] -= this.getEvolveNeed(p.level) - 1;
        const oldSize = Math.round(this.targetWorldSize);
        p.level += 1;
        const nextTier = getTier(p.level);
        p.radius = nextTier.radius;
        p.invulnTimer = Math.max(p.invulnTimer, CONFIG.PHYSICS.EVOLVE_INVULN_SEC);
        p.evolveFlash = 1.0;
        this.maxLevelReached = Math.max(this.maxLevelReached, p.level);
        this.targetWorldSize = Math.max(this.targetWorldSize, nextTier.worldSize);
        this.score += p.level * 120;
        evolved = true;

        for (let oldLv = 1; oldLv < p.level - 2; oldLv++) {
          this.buddies[oldLv] = 0;
        }

        if (p.level % 2 === 0) {
          this.skills.dash = Math.min(5, this.skills.dash + 1);
        }
        if (p.level === 5 || p.level === 8) {
          this.skills.shield = Math.min(3, this.skills.shield + 1);
          this.skills.magnet = Math.min(3, this.skills.magnet + 1);
        }

        this.emitEvent('evolve', {
          x: p.x,
          y: p.y,
          newLevel: p.level,
          tierName: nextTier.name,
          oldWorldSize: oldSize,
          newWorldSize: this.targetWorldSize,
        });

        if (this.targetWorldSize > oldSize) {
          this.emitEvent('arenaExpand', {
            oldSize,
            newSize: this.targetWorldSize,
            newLevel: p.level,
            tierName: nextTier.name,
          });
        }

        if (p.level >= CONFIG.MAX_LEVEL && !this.endlessAfterWin) {
          this.status = 'WON';
          this.emitEvent('win', { x: p.x, y: p.y });
          break;
        }
      }

      if (evolved) {
        this.pendingRebalance = true;
      }

      return { evolved, cascaded };
    }

    handlePredatorHit(predator) {
      const p = this.player;
      if (p.invulnTimer > 0) return { outcome: 'invulnerable' };

      const dx = p.x - predator.x;
      const dy = p.y - predator.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      p.vx = nx * 380;
      p.vy = ny * 380;

      if (p.shieldTimer > 0) {
        p.shieldTimer = 0;
        p.invulnTimer = CONFIG.PHYSICS.INVULN_SEC;
        p.hitFlash = 0.7;
        this.emitEvent('shieldBreak', { x: p.x, y: p.y });
        return { outcome: 'shielded' };
      }

      if (this.isOpeningGuardActive()) {
        this.openingGuardUsed = true;
        p.invulnTimer = CONFIG.PHYSICS.INVULN_SEC;
        p.hitFlash = 0.6;
        this.emitEvent('shieldBreak', { x: p.x, y: p.y, opening: true });
        return { outcome: 'guarded' };
      }

      if (this.noDowngrade) {
        p.invulnTimer = CONFIG.PHYSICS.INVULN_SEC;
        p.hitFlash = 0.6;
        this.emitEvent('shieldBreak', { x: p.x, y: p.y });
        return { outcome: 'protected' };
      }

      if (this.modeConfig.downgradeOnHit && (p.level > 1 || (this.buddies[1] || 0) > 0)) {
        if ((this.buddies[p.level] || 0) > 0) {
          this.buddies[p.level] -= 1;
          p.invulnTimer = CONFIG.PHYSICS.INVULN_SEC;
          p.hitFlash = 1.0;
          this.comboCount = 0;
          this.emitEvent('downgrade', {
            x: p.x,
            y: p.y,
            newLevel: p.level,
            lostBuddyOnly: true,
          });
          return { outcome: 'lost-buddy' };
        }
        if (p.level > 1) {
          p.level -= 1;
          const prevTier = getTier(p.level);
          p.radius = prevTier.radius;
          for (let k = p.level + 1; k <= CONFIG.MAX_LEVEL; k++) {
            this.buddies[k] = 0;
          }
          // 降级后新等级的同阶进度清零：避免 HUD 显示已满却不进化、吃一只立刻回升
          this.buddies[p.level] = 0;
          p.invulnTimer = CONFIG.PHYSICS.INVULN_SEC;
          p.hitFlash = 1.0;
          this.comboCount = 0;
          this.emitEvent('downgrade', {
            x: p.x,
            y: p.y,
            newLevel: p.level,
            lostBuddyOnly: false,
          });
          return { outcome: 'downgraded' };
        }
      }

      p.hitFlash = 1.0;
      this.status = 'LOST';
      this.emitEvent('lose', {
        x: p.x,
        y: p.y,
        predatorLevel: predator.level,
      });
      return { outcome: 'lost' };
    }

    /** 开局护身是否仍有效（只在开局 openingGuardSec 秒内、且还没用掉时） */
    isOpeningGuardActive() {
      return !this.openingGuardUsed && this.elapsedSec < (this.modeConfig.openingGuardSec || 0);
    }

    useDash() {
      if (this.status !== 'PLAYING') return false;
      const p = this.player;
      if (p.dashTimer > 0 || p.dashCooldown > 0) return false;
      if (!this.unlimitedSkills && this.skills.dash <= 0) return false;
      if (!this.unlimitedSkills) this.skills.dash -= 1;
      p.dashTimer = CONFIG.PHYSICS.DASH_DURATION;
      p.dashCooldown = CONFIG.PHYSICS.DASH_COOLDOWN;
      this.emitEvent('skill', { skill: 'dash', x: p.x, y: p.y });
      return true;
    }

    useShield() {
      if (this.status !== 'PLAYING') return false;
      const p = this.player;
      if (p.shieldTimer > 2.0) return false;
      if (!this.unlimitedSkills && this.skills.shield <= 0) return false;
      if (!this.unlimitedSkills) this.skills.shield -= 1;
      p.shieldTimer = CONFIG.PHYSICS.SHIELD_DURATION;
      this.emitEvent('skill', { skill: 'shield', x: p.x, y: p.y });
      return true;
    }

    useMagnet() {
      if (this.status !== 'PLAYING') return false;
      const p = this.player;
      if (p.magnetTimer > 1.5) return false;
      if (!this.unlimitedSkills && this.skills.magnet <= 0) return false;
      if (!this.unlimitedSkills) this.skills.magnet -= 1;
      p.magnetTimer = CONFIG.PHYSICS.MAGNET_DURATION;
      this.emitEvent('skill', { skill: 'magnet', x: p.x, y: p.y });
      return true;
    }

    setTargetPoint(worldX, worldY) {
      const lim = this.getPlayableLimit();
      this.input.hasTarget = true;
      this.input.useDir = false;
      this.input.targetX = clamp(worldX, -lim, lim);
      this.input.targetY = clamp(worldY, -lim, lim);
    }

    setDirectionVector(dx, dy) {
      const mag = Math.hypot(dx, dy);
      if (mag > 0.01) {
        this.input.useDir = true;
        this.input.hasTarget = false;
        this.input.dirX = dx / mag;
        this.input.dirY = dy / mag;
      } else {
        this.input.useDir = false;
      }
    }

    clearInput() {
      this.input.hasTarget = false;
      this.input.useDir = false;
    }

    getVisibleHalfExtents() {
      const zoom = Math.max(0.32, this.camera.zoom);
      return {
        halfW: (CONFIG.CANVAS_LAYOUT.width / 2) / zoom,
        halfH: (CONFIG.CANVAS_LAYOUT.height / 2) / zoom,
      };
    }

    getSafeSpawnDistance(entityLevel) {
      const p = this.player;
      const tier = getTier(entityLevel);
      const isPredator = entityLevel > p.level;
      if (this.modeConfig.director === 'fair') {
        const vis = this.getVisibleHalfExtents();
        const baseVis = Math.max(vis.halfW, vis.halfH);
        return isPredator
          ? Math.max(300, Math.min(this.getPlayableLimit() * 0.72, baseVis * 0.92 + tier.radius * 2))
          : Math.max(150, p.radius * 4 + tier.radius);
      }
      return isPredator ? Math.max(210, p.radius * 5 + tier.radius * 2) : Math.max(120, p.radius * 3);
    }

    pickSpawnLevel() {
      const pLv = this.player.level;
      const isFair = this.modeConfig.director === 'fair';
      const predRatio = clamp(this.modeConfig.predatorRatio, 0, 0.75);

      let edibleCount = 0;
      let sameLevelCount = 0;
      let predatorCount = 0;
      for (const e of this.entities) {
        if (e.level <= pLv) {
          edibleCount++;
          if (e.level === pLv) sameLevelCount++;
        } else {
          predatorCount++;
        }
      }
      const total = this.entities.length;

      if (isFair) {
        const floor = this.modeConfig.sameTierFloor || [2, 1];
        const sameFloor = pLv >= 6 ? floor[1] : floor[0];
        if (sameLevelCount < sameFloor) return pLv;
        if (total > 0 && edibleCount / total < 0.56) {
          return this.rng() < 0.6 ? pLv : Math.max(1, pLv - 1);
        }
        if (pLv < CONFIG.MAX_LEVEL && total > 0 && predatorCount / total < predRatio) {
          const r = this.rng();
          if (r < 0.55) return Math.min(CONFIG.MAX_LEVEL, pLv + 1);
          if (r < 0.85) return Math.min(CONFIG.MAX_LEVEL, pLv + 2);
          return Math.min(CONFIG.MAX_LEVEL, pLv + 3);
        }
      }

      const r = this.rng();
      if (pLv < CONFIG.MAX_LEVEL && r < predRatio) {
        const pr = this.rng();
        if (pr < 0.5) return Math.min(CONFIG.MAX_LEVEL, pLv + 1);
        if (pr < 0.82) return Math.min(CONFIG.MAX_LEVEL, pLv + 2);
        return Math.min(CONFIG.MAX_LEVEL, pLv + 3);
      }

      const er = this.rng();
      if (pLv === 1) return 1;
      if (er < 0.55) return pLv;
      if (er < 0.86) return Math.max(1, pLv - 1);
      return Math.max(1, pLv - 2);
    }

    spawnEntity(options = {}) {
      const p = this.player;
      const lim = this.getPlayableLimit();
      const level = options.level ?? this.pickSpawnLevel();
      const tier = getTier(level);
      const isPredator = level > p.level;
      const safeDist = this.getSafeSpawnDistance(level);

      const vis = this.getVisibleHalfExtents();
      const minRing = options.initial ? safeDist : Math.max(safeDist, Math.hypot(vis.halfW, vis.halfH) * 0.78);
      const maxRing = Math.max(minRing + 220, Math.min(lim * 1.4, Math.hypot(vis.halfW, vis.halfH) * 1.55));

      let x = 0;
      let y = 0;
      let placed = false;

      for (let attempt = 0; attempt < 24; attempt++) {
        const theta = this.rng() * Math.PI * 2;
        const dist = minRing + this.rng() * Math.max(60, maxRing - minRing);
        const cx = p.x + Math.cos(theta) * dist;
        const cy = p.y + Math.sin(theta) * dist;
        if (cx < -lim || cx > lim || cy < -lim || cy > lim) continue;
        if (Math.hypot(cx - p.x, cy - p.y) < safeDist) continue;
        x = cx;
        y = cy;
        placed = true;
        break;
      }

      if (!placed) {
        const angle = Math.atan2(-p.y, -p.x) + (this.rng() - 0.5) * 2.2;
        x = clamp(p.x + Math.cos(angle) * safeDist * 1.2, -lim, lim);
        y = clamp(p.y + Math.sin(angle) * safeDist * 1.2, -lim, lim);
      }

      let heading = this.rng() * Math.PI * 2;
      const toPlayerAngle = Math.atan2(p.y - y, p.x - x);
      if (isPredator && this.modeConfig.director === 'fair') {
        const diff = Math.abs(angleDiff(heading, toPlayerAngle));
        if (diff < 0.65) {
          heading = toPlayerAngle + (this.rng() < 0.5 ? 1 : -1) * (0.75 + this.rng() * 0.85);
        }
      } else if (!isPredator && !options.initial) {
        // 猎物大致朝玩家方向游入视野的程度由模式决定（preyHoming 0..1），新手更“喂食”，经典完全随机
        const homing = clamp(this.modeConfig.preyHoming ?? 0, 0, 1);
        if (this.rng() < homing) heading = toPlayerAngle + (this.rng() - 0.5) * 1.6;
      }

      const baseSpeed = tier.speed * (isPredator ? 0.54 : 0.46) * this.modeConfig.enemySpeedScale;
      const speed = baseSpeed * (0.85 + this.rng() * 0.3);

      const entity = {
        id: this.nextEntityId++,
        level,
        x,
        y,
        vx: Math.cos(heading) * speed,
        vy: Math.sin(heading) * speed,
        angle: heading,
        speed,
        radius: tier.radius,
        turnRate: (this.rng() - 0.5) * 0.55,
        wanderTimer: 1.5 + this.rng() * 3.0,
        swimPhase: this.rng() * Math.PI * 2,
        spawnAlpha: options.initial ? 1 : 0,
      };

      this.entities.push(entity);
      return entity;
    }

    populateInitialPond() {
      this.entities = [];
      const target = this.getEffectiveMaxEntities();
      for (let i = 0; i < target; i++) {
        const forcedLv = i < 7 ? 1 : undefined;
        this.spawnEntity({ initial: true, level: forcedLv });
      }
    }

    rebalancePondAroundLevel() {
      const pLv = this.player.level;
      const vis = this.getVisibleHalfExtents();
      const visRadius = Math.hypot(vis.halfW, vis.halfH) * 1.05;
      this.entities = this.entities.filter((e) => {
        if (e.level < pLv - 2) {
          return Math.hypot(e.x - this.player.x, e.y - this.player.y) < visRadius;
        }
        return true;
      });
    }

    recommendDirection() {
      const p = this.player;
      const lim = this.getPlayableLimit();
      let fx = 0;
      let fy = 0;
      let bestPrey = null;
      let bestPreyScore = -Infinity;
      let threatCount = 0;
      let closestThreatDist = Infinity;

      for (const e of this.entities) {
        if (e.level <= p.level) continue;
        const px = e.x + e.vx * 0.35;
        const py = e.y + e.vy * 0.35;
        const dx = p.x - px;
        const dy = p.y - py;
        const dist = Math.hypot(dx, dy);
        const safeZone = p.radius + e.radius + 175 + (e.level - p.level) * 20;

        if (dist < safeZone) {
          threatCount++;
          closestThreatDist = Math.min(closestThreatDist, dist);
          const safeDist = Math.max(12, dist - (p.radius + e.radius) * 0.65);
          const weight = Math.pow(safeZone / safeDist, 2.3) * 1.65;
          fx += (dx / Math.max(1, dist)) * weight;
          fy += (dy / Math.max(1, dist)) * weight;
        }
      }

      const searchRange = Math.max(900, this.worldSize * 0.42);
      for (const e of this.entities) {
        if (e.level > p.level) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > searchRange) continue;

        let dangerPenalty = 0;
        for (const pred of this.entities) {
          if (pred.level <= p.level) continue;
          const pd = Math.hypot(e.x - pred.x, e.y - pred.y);
          const guard = pred.radius + p.radius + 125;
          if (pd < guard) {
            dangerPenalty += ((guard - pd) / guard) * 4.5;
          }
        }

        const tierBonus = e.level === p.level ? 2.85 : e.level === p.level - 1 ? 1.45 : 0.75;
        const score = (tierBonus * 260) / (dist + 65) - dangerPenalty;
        if (score > bestPreyScore) {
          bestPreyScore = score;
          bestPrey = e;
        }
      }

      if (bestPrey) {
        const dx = bestPrey.x - p.x;
        const dy = bestPrey.y - p.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const attractScale = threatCount > 0 ? 1.15 : 2.4;
        fx += (dx / dist) * attractScale;
        fy += (dy / dist) * attractScale;
      } else {
        const cd = Math.max(1, Math.hypot(-p.x, -p.y));
        fx += (-p.x / cd) * 0.8;
        fy += (-p.y / cd) * 0.8;
      }

      // Soft repulsion from current dynamic pond boundary
      const edgePad = Math.min(200, lim * 0.28);
      if (p.x < -lim + edgePad) fx += ((-lim + edgePad - p.x) / edgePad) * 3.0;
      if (p.x > lim - edgePad) fx -= ((p.x - (lim - edgePad)) / edgePad) * 3.0;
      if (p.y < -lim + edgePad) fy += ((-lim + edgePad - p.y) / edgePad) * 3.0;
      if (p.y > lim - edgePad) fy -= ((p.y - (lim - edgePad)) / edgePad) * 3.0;

      const mag = Math.hypot(fx, fy) || 1;
      const nx = fx / mag;
      const ny = fy / mag;

      let reason = '四处游动，寻找同阶生物';
      if (threatCount > 0 && closestThreatDist < p.radius + 170) {
        reason = `附近有 ${threatCount} 只天敌，先躲开`;
      } else if (bestPrey) {
        const tInfo = getTier(bestPrey.level);
        reason =
          bestPrey.level === p.level
            ? `去吃同阶的${tInfo.name}，离进化更近一步`
            : `去吃较小的${tInfo.name}，攒随从`;
      }

      const rec = {
        x: nx,
        y: ny,
        targetId: bestPrey ? bestPrey.id : null,
        targetEntity: bestPrey,
        threatCount,
        closestThreatDist,
        reason,
      };
      this.lastAiVector = rec;
      return rec;
    }

    getOffscreenThreats() {
      const p = this.player;
      const vis = this.getVisibleHalfExtents();
      const threats = [];
      for (const e of this.entities) {
        if (e.level <= p.level) continue;
        const dx = e.x - this.camera.x;
        const dy = e.y - this.camera.y;
        const offscreen = Math.abs(dx) > vis.halfW + e.radius * 0.4 || Math.abs(dy) > vis.halfH + e.radius * 0.4;
        if (!offscreen) continue;
        const dist = Math.hypot(e.x - p.x, e.y - p.y);
        const maxWarnDist = Math.hypot(vis.halfW, vis.halfH) * 1.48;
        if (dist > maxWarnDist) continue;
        const towardDot = (p.x - e.x) * e.vx + (p.y - e.y) * e.vy;
        if (towardDot <= 0) continue;
        threats.push({
          id: e.id,
          level: e.level,
          angle: Math.atan2(dy, dx),
          urgency: clamp(1 - (dist - Math.min(vis.halfW, vis.halfH)) / (maxWarnDist * 0.7), 0.15, 1),
        });
      }
      return threats;
    }

    step(dtSec, options = {}) {
      const clampedDt = clamp(dtSec, 0, CONFIG.PHYSICS.MAX_DT_MS / 1000);
      if (clampedDt <= 0) return;

      const p = this.player;
      const P = CONFIG.PHYSICS;
      const tier = getTier(p.level);

      // Smoothly expand pond boundary & pull back camera zoom!
      this.worldSize = damp(this.worldSize, this.targetWorldSize, P.WORLD_DAMP, clampedDt);
      this.camera.zoom = damp(this.camera.zoom, tier.camZoom, P.ZOOM_DAMP, clampedDt);
      this.camera.x = damp(this.camera.x, p.x, P.CAM_DAMP, clampedDt);
      this.camera.y = damp(this.camera.y, p.y, P.CAM_DAMP, clampedDt);

      // Gently frame camera with a thin outer-water buffer so pond walls are always visibly readable!
      const halfArena = this.getArenaHalf() + 90;
      const vis = this.getVisibleHalfExtents();
      if (vis.halfW < halfArena) {
        this.camera.x = clamp(this.camera.x, -(halfArena - vis.halfW), halfArena - vis.halfW);
      } else {
        this.camera.x = 0;
      }
      if (vis.halfH < halfArena) {
        this.camera.y = clamp(this.camera.y, -(halfArena - vis.halfH), halfArena - vis.halfH);
      } else {
        this.camera.y = 0;
      }

      if (this.status !== 'PLAYING') {
        p.swimPhase += clampedDt * 4.5;
        return;
      }

      this.elapsedSec += clampedDt;

      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - clampedDt);
      if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - clampedDt);
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - clampedDt);
      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - clampedDt);
      if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - clampedDt);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - clampedDt * 2.4);
      if (p.evolveFlash > 0) p.evolveFlash = Math.max(0, p.evolveFlash - clampedDt * 1.4);
      if (p.eatPop > 0) p.eatPop = Math.max(0, p.eatPop - clampedDt * 5.2);
      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - clampedDt);
        if (this.comboTimer === 0) this.comboCount = 0;
      }

      if (!this.unlimitedSkills && this.skills.dash === 0) {
        this.skillRechargeTimer += clampedDt;
        if (this.skillRechargeTimer >= 16) {
          this.skillRechargeTimer = 0;
          this.skills.dash = 1;
        }
      } else {
        this.skillRechargeTimer = 0;
      }

      let desiredVx = 0;
      let desiredVy = 0;
      const speedMult = p.dashTimer > 0 ? P.DASH_SPEED_MULT : 1.0;
      const maxSpeed = tier.speed * speedMult;

      if (options.autoPlay) {
        const rec = this.recommendDirection();
        desiredVx = rec.x * maxSpeed;
        desiredVy = rec.y * maxSpeed;
        if (rec.threatCount > 0 && rec.closestThreatDist < p.radius + 95) {
          this.useDash();
        }
      } else if (this.input.useDir) {
        desiredVx = this.input.dirX * maxSpeed;
        desiredVy = this.input.dirY * maxSpeed;
      } else if (this.input.hasTarget) {
        const dx = this.input.targetX - p.x;
        const dy = this.input.targetY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          const slowRadius = Math.max(44, p.radius * 1.9);
          const throttle = clamp(dist / slowRadius, 0.25, 1.0);
          desiredVx = (dx / dist) * maxSpeed * throttle;
          desiredVy = (dy / dist) * maxSpeed * throttle;
        }
      }

      p.vx = damp(p.vx, desiredVx, P.STEER_DAMP, clampedDt);
      p.vy = damp(p.vy, desiredVy, P.STEER_DAMP, clampedDt);
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;

      // Clamp smoothly to current dynamic pond walls
      const lim = this.getPlayableLimit() - p.radius * 0.45;
      if (p.x < -lim) {
        p.x = -lim;
        if (p.vx < 0) p.vx = 0;
      } else if (p.x > lim) {
        p.x = lim;
        if (p.vx > 0) p.vx = 0;
      }
      if (p.y < -lim) {
        p.y = -lim;
        if (p.vy < 0) p.vy = 0;
      } else if (p.y > lim) {
        p.y = lim;
        if (p.vy > 0) p.vy = 0;
      }

      p.speed = Math.hypot(p.vx, p.vy);
      if (p.speed > 10) {
        const targetAngle = Math.atan2(p.vy, p.vx);
        p.angle = dampAngle(p.angle, targetAngle, 15.0, clampedDt);
      }
      p.swimPhase += clampedDt * (4.5 + (p.speed / Math.max(120, tier.speed)) * 9.5);

      this.updatePlayerTrail();

      const magnetActive = p.magnetTimer > 0;
      const chase = clamp(this.modeConfig.predatorChase || 0, 0, 1);
      const chaseRange = 200 + p.radius * 3;
      // 开局宽限（R1）：前 chaseGraceSec 秒、或还是没吃过东西的 Lv.1 时，天敌不追
      const chaseGrace = this.elapsedSec < (this.modeConfig.chaseGraceSec ?? 8) || p.level < (this.modeConfig.chaseMinLevel ?? 1) || (p.level === 1 && this.eatenCount === 0);
      const canChase = chase > 0 && !chaseGrace && p.invulnTimer <= 0 && p.shieldTimer <= 0;
      const despawnRadius = Math.max(1050, Math.hypot(vis.halfW, vis.halfH) * 2.25);

      for (let i = this.entities.length - 1; i >= 0; i--) {
        const e = this.entities[i];
        if (!e) continue;
        e.spawnAlpha = Math.min(1, e.spawnAlpha + clampedDt * 2.8);

        e.wanderTimer -= clampedDt;
        if (e.wanderTimer <= 0) {
          e.wanderTimer = 1.6 + this.rng() * 3.2;
          e.turnRate = (this.rng() - 0.5) * 0.72;
        }
        e.angle += e.turnRate * clampedDt;

        const padLim = Math.max(120, this.getPlayableLimit() - e.radius);
        if (e.x < -padLim) e.angle = dampAngle(e.angle, 0, 4.5, clampedDt);
        else if (e.x > padLim) e.angle = dampAngle(e.angle, Math.PI, 4.5, clampedDt);
        if (e.y < -padLim) e.angle = dampAngle(e.angle, Math.PI * 0.5, 4.5, clampedDt);
        else if (e.y > padLim) e.angle = dampAngle(e.angle, -Math.PI * 0.5, 4.5, clampedDt);

        // 天敌追击（L2/R1）：转向速率与强度成正比（chase × 20 rad/s，0.03 → 0.6/s），
        // 只有进入追击圈才转向并略微加速；开局宽限、护盾或无敌期间不追
        let chaseBoost = 1;
        if (canChase && e.level > p.level) {
          const cdx = p.x - e.x;
          const cdy = p.y - e.y;
          const cd = Math.hypot(cdx, cdy);
          if (cd < chaseRange + e.radius * 2) {
            e.angle = dampAngle(e.angle, Math.atan2(cdy, cdx), chase * 20, clampedDt);
            chaseBoost = 1 + chase * 0.32;
          }
        }
        let evx = Math.cos(e.angle) * e.speed * chaseBoost;
        let evy = Math.sin(e.angle) * e.speed * chaseBoost;

        if (magnetActive && e.level <= p.level) {
          const dx = p.x - e.x;
          const dy = p.y - e.y;
          const dist = Math.hypot(dx, dy);
          const magRange = P.MAGNET_RANGE + p.radius * 3.2;
          if (dist > 1 && dist < magRange) {
            const pull = (1 - dist / magRange) * P.MAGNET_PULL_SPEED + 140;
            evx += (dx / dist) * pull;
            evy += (dy / dist) * pull;
            e.angle = Math.atan2(evy, evx);
          }
        }

        e.vx = evx;
        e.vy = evy;
        e.x += e.vx * clampedDt;
        e.y += e.vy * clampedDt;
        e.swimPhase += clampedDt * (4.0 + (Math.hypot(e.vx, e.vy) / 160) * 6.0);

        const dist = Math.hypot(e.x - p.x, e.y - p.y);
        if (e.level <= p.level) {
          const eatDist = (p.radius + e.radius * 0.78) * P.EAT_RADIUS_MULT;
          if (dist <= eatDist) {
            const eatenX = e.x;
            const eatenY = e.y;
            const eatenLv = e.level;
            this.entities.splice(i, 1);
            this.ingestPrey(eatenLv, eatenX, eatenY);
            if (this.status !== 'PLAYING') break;
            continue;
          }
        } else {
          const lethalDist = p.radius * 0.78 + e.radius * P.PREDATOR_HIT_MULT;
          if (dist <= lethalDist) {
            this.handlePredatorHit(e);
            if (this.status !== 'PLAYING') break;
          }
        }

        if (dist > despawnRadius) {
          this.entities.splice(i, 1);
        }
      }

      if (this.pendingRebalance) {
        this.pendingRebalance = false;
        this.rebalancePondAroundLevel();
      }

      const targetCap = this.getEffectiveMaxEntities();
      this.spawnTimer -= clampedDt;
      if (this.entities.length < targetCap && this.spawnTimer <= 0) {
        const deficit = targetCap - this.entities.length;
        const burst = Math.min(deficit, 2);
        for (let b = 0; b < burst; b++) {
          this.spawnEntity();
        }
        // 补充速度（L2）：越大越慢，决定吞噬节奏上限
        this.spawnTimer = this.modeConfig.respawnInterval ?? 0.2;
      }

      if (options.computeAi && !options.autoPlay) {
        this.recommendDirection();
      }
    }

    updatePlayerTrail() {
      const p = this.player;
      const segSpacing = Math.max(6, p.radius * 0.24);
      if (p.trail.length === 0) {
        p.trail.push({ x: p.x, y: p.y, angle: p.angle });
        return;
      }
      const head = p.trail[0];
      const dist = Math.hypot(p.x - head.x, p.y - head.y);
      if (dist >= segSpacing) {
        const steps = Math.min(8, Math.floor(dist / segSpacing));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          p.trail.unshift({
            x: lerp(head.x, p.x, t),
            y: lerp(head.y, p.y, t),
            angle: p.angle,
          });
        }
        if (p.trail.length > 72) {
          p.trail.length = 72;
        }
      }
    }

    getSummaryState() {
      const tier = getTier(this.player.level);
      const prog = this.getTierProgress();
      return {
        modeId: this.modeId,
        modeConfig: this.modeConfig,
        status: this.status,
        level: this.player.level,
        tierName: tier.name,
        tierShort: tier.short,
        worldSize: Math.round(this.worldSize),
        targetWorldSize: Math.round(this.targetWorldSize),
        progressPct: Math.round(this.getEvolutionProgress() * 100),
        tierProgress: prog,
        score: this.score,
        eatenCount: this.eatenCount,
        maxLevelReached: this.maxLevelReached,
        entityCount: this.entities.length,
        skills: { ...this.skills },
        unlimitedSkills: this.unlimitedSkills,
        noDowngrade: this.noDowngrade,
        dashActive: this.player.dashTimer > 0,
        dashCooldown: this.player.dashCooldown,
        practiceRun: this.practiceRun,
        openingGuard: this.isOpeningGuardActive(),
        shieldActive: this.player.shieldTimer > 0,
        magnetActive: this.player.magnetTimer > 0,
        elapsedSec: this.elapsedSec,
      };
    }
  }

  const Simulation = {
    createRng,
    clamp,
    lerp,
    damp,
    angleDiff,
    dampAngle,
    getTier,
    DragonGameState,
  };

  ns.Simulation = Simulation;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Simulation;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
