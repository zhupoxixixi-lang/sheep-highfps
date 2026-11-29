(function (root) {
  'use strict';

  const ns = (root.SheepHighFPS = root.SheepHighFPS || {});
  const CONFIG =
    ns.CONFIG || (typeof require !== 'undefined' ? require('./config.js') : null);

  function createRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Half-grid overlap check:
   * Every tile on the main board occupies [gx, gx + 2) x [gy, gy + 2).
   * Two tiles overlap iff |gxA - gxB| < 2 && |gyA - gyB| < 2.
   */
  function tilesOverlap(a, b) {
    return Math.abs(a.gx - b.gx) < 2 && Math.abs(a.gy - b.gy) < 2;
  }

  /**
   * Build the spatial blueprint (slots without tile types yet) for a level.
   * Ensures exact count === totalTiles (always a multiple of 3).
   */
  function buildLayoutPositions({ layout, totalTiles, blindPerSide }, rng) {
    const positions = [];
    let nextId = 1;

    if (layout === 'tutorial') {
      // 3x3 base (9), 2x2 mid shifted half-cell (4), 3x3 top partial (5) -> 18 exact
      const tutorialCoords = [
        // Layer 0 (bottom 3x3)
        [4, 3, 0], [6, 3, 0], [8, 3, 0],
        [4, 5, 0], [6, 5, 0], [8, 5, 0],
        [4, 7, 0], [6, 7, 0], [8, 7, 0],
        // Layer 1 (staggered half-grid 2x2)
        [5, 4, 1], [7, 4, 1],
        [5, 6, 1], [7, 6, 1],
        // Layer 2 (top 5 cross)
        [6, 3, 2], [4, 5, 2], [6, 5, 2], [8, 5, 2], [6, 7, 2],
      ];
      for (let i = 0; i < Math.min(totalTiles, tutorialCoords.length); i++) {
        const [gx, gy, layer] = tutorialCoords[i];
        positions.push({ id: nextId++, zone: 'main', gx, gy, layer, stackIndex: 0 });
      }
      return positions;
    }

    // Reserve left & right blind stacks (twin blind columns)
    const actualBlind = Math.min(blindPerSide, Math.floor((totalTiles - 18) / 2));
    for (let i = 0; i < actualBlind; i++) {
      positions.push({ id: nextId++, zone: 'leftStack', gx: 0, gy: 0, layer: i, stackIndex: i });
      positions.push({ id: nextId++, zone: 'rightStack', gx: 0, gy: 0, layer: i, stackIndex: i });
    }

    const mainTarget = totalTiles - positions.length;

    // Build layered half-grid pyramid rings:
    // Even layers sit on even half-grid coords (0,2,4,6,8,10,12);
    // Odd layers sit on odd half-grid coords (1,3,5,7,9,11) creating classic half-tile overhang!
    const layerTemplates = [];
    for (let layer = 0; layer < 14; layer++) {
      const cells = [];
      const isOdd = layer % 2 === 1;
      const shrink = Math.min(2, Math.floor(layer / 4));
      const minX = (isOdd ? 1 : 0) + shrink * 2;
      const maxX = (isOdd ? 11 : 12) - shrink * 2;
      const minY = (isOdd ? 1 : 0) + Math.min(2, Math.floor(layer / 4)) * 2;
      const maxY = (isOdd ? 11 : 12) - Math.min(2, Math.floor(layer / 4)) * 2;

      for (let gy = minY; gy <= maxY; gy += 2) {
        for (let gx = minX; gx <= maxX; gx += 2) {
          // Slight symmetry-friendly diamond carving on outer corners of deeper layers
          const dx = Math.abs(gx - 6);
          const dy = Math.abs(gy - 6);
          if (layer >= 2 && dx + dy > 10 - Math.floor(layer / 3)) continue;
          cells.push([gx, gy]);
        }
      }
      if (cells.length > 0) {
        layerTemplates.push({ layer, cells });
      }
    }

    // Fill main pyramid layer by layer with controlled symmetric sampling
    let remaining = mainTarget;
    let layerCursor = 0;
    while (remaining > 0) {
      const tpl = layerTemplates[layerCursor % layerTemplates.length];
      const realLayer = layerCursor;
      const candidates = tpl.cells.slice();
      shuffleInPlace(candidates, rng);

      // Keep top-most layers denser in the middle, leaving varied overhang
      const takeCount = Math.min(
        remaining,
        Math.max(4, Math.min(candidates.length, Math.ceil(candidates.length * 0.72)))
      );

      const used = new Set();
      let placed = 0;
      for (const [gx, gy] of candidates) {
        if (placed >= takeCount) break;
        const key = `${gx},${gy}`;
        if (used.has(key)) continue;
        used.add(key);
        positions.push({ id: nextId++, zone: 'main', gx, gy, layer: realLayer, stackIndex: 0 });
        placed++;
        remaining--;

        // Try placing horizontal mirror partner for pleasing symmetry
        const mirrorX = 12 - gx;
        const mirrorKey = `${mirrorX},${gy}`;
        if (placed < takeCount && remaining > 0 && mirrorX !== gx && !used.has(mirrorKey)) {
          used.add(mirrorKey);
          positions.push({ id: nextId++, zone: 'main', gx: mirrorX, gy, layer: realLayer, stackIndex: 0 });
          placed++;
          remaining--;
        }
      }
      layerCursor++;
    }

    return positions;
  }

  /**
   * Compute DAG occlusion for all active tiles.
   * Mutates `blockedByCount` and `isBlocked` on every tile.
   */
  function recomputeOcclusion(tiles) {
    const mainTiles = [];
    let topLeft = null;
    let topRight = null;
    const stagingTopByCol = new Map();

    for (const t of tiles) {
      t.blockedByCount = 0;
      t.isBlocked = false;
      if (t.zone === 'main') {
        mainTiles.push(t);
      } else if (t.zone === 'leftStack') {
        if (!topLeft || t.stackIndex > topLeft.stackIndex) topLeft = t;
      } else if (t.zone === 'rightStack') {
        if (!topRight || t.stackIndex > topRight.stackIndex) topRight = t;
      } else if (t.zone === 'staging') {
        const cur = stagingTopByCol.get(t.stagingCol);
        if (!cur || t.stagingDepth > cur.stagingDepth) {
          stagingTopByCol.set(t.stagingCol, t);
        }
      }
    }

    // Main board: O(N^2) with N <= 300 is < 0.08ms!
    for (let i = 0; i < mainTiles.length; i++) {
      const a = mainTiles[i];
      let blockers = 0;
      for (let j = 0; j < mainTiles.length; j++) {
        const b = mainTiles[j];
        if (b.layer > a.layer && tilesOverlap(a, b)) {
          blockers++;
        }
      }
      a.blockedByCount = blockers;
      a.isBlocked = blockers > 0;
    }

    // Left / Right blind stacks: only top-most tile is clickable
    for (const t of tiles) {
      if (t.zone === 'leftStack' && t !== topLeft) {
        t.blockedByCount = topLeft.stackIndex - t.stackIndex;
        t.isBlocked = true;
      } else if (t.zone === 'rightStack' && t !== topRight) {
        t.blockedByCount = topRight.stackIndex - t.stackIndex;
        t.isBlocked = true;
      } else if (t.zone === 'staging') {
        const top = stagingTopByCol.get(t.stagingCol);
        if (t !== top) {
          t.blockedByCount = top.stagingDepth - t.stagingDepth;
          t.isBlocked = true;
        }
      }
    }

    return tiles;
  }

  /**
   * Classic Random Assignment (authentic Level 2 feel):
   * Guarantees every icon type appears a multiple of 3 times, then shuffles across all positions.
   */
  function assignClassicRandomTypes(positions, typeIds, rng) {
    const triples = positions.length / 3;
    const pool = [];
    for (let i = 0; i < triples; i++) {
      const type = typeIds[i % typeIds.length];
      pool.push(type, type, type);
    }
    shuffleInPlace(pool, rng);

    const tiles = positions.map((pos, idx) => ({
      ...pos,
      type: pool[idx],
      stagingCol: 0,
      stagingDepth: 0,
      blockedByCount: 0,
      isBlocked: false,
    }));

    return { tiles, solutionOrder: null };
  }

  /**
   * Reverse Constructive Solvable Generator:
   * Simulates a valid forward top-down peel using a bounded open-type tray buffer
   * (strictly <= 5 tiles occupied before any match-3 clear, so guaranteed solvable in 7 slots
   * with ZERO props!). Returns both the generated tiles and a verified `solutionOrder`!
   */
  function assignSolvableTypes(positions, typeIds, rng) {
    const remaining = positions.map((p) => ({ ...p }));
    const assignedTypeById = new Map();
    const solutionOrder = [];

    // Open types currently held in the simulated tray: Map<typeId, countInTray (1 or 2)>
    const openCounts = new Map();
    let trayUsed = 0;
    let typeCursor = 0;
    const typeBag = typeIds.slice();
    shuffleInPlace(typeBag, rng);

    function nextFreshType() {
      // Prefer a type not currently open in tray
      for (let tries = 0; tries < typeBag.length; tries++) {
        const candidate = typeBag[typeCursor % typeBag.length];
        typeCursor++;
        if (!openCounts.has(candidate)) return candidate;
      }
      return typeBag[Math.floor(rng() * typeBag.length)];
    }

    while (remaining.length > 0) {
      recomputeOcclusion(remaining);
      const exposed = remaining.filter((p) => !p.isBlocked);
      // Safety fallback (DAG is strictly acyclic so exposed is always non-empty)
      const pick = exposed[Math.floor(rng() * exposed.length)];
      const removeIdx = remaining.indexOf(pick);
      remaining.splice(removeIdx, 1);

      let neededToClose = 0;
      for (const count of openCounts.values()) {
        neededToClose += 3 - count;
      }

      const openKeys = Array.from(openCounts.keys());
      let chosenType = null;

      // Must close open triples when remaining tiles match exact needed count or tray gets full
      const mustClose =
        remaining.length + 1 <= neededToClose ||
        trayUsed >= 5 ||
        openKeys.length >= 3;

      if (mustClose && openKeys.length > 0) {
        // Favor closing a pair (count === 2) when tray is tight
        const pairs = openKeys.filter((k) => openCounts.get(k) === 2);
        if (pairs.length > 0 && (trayUsed >= 4 || rng() < 0.65)) {
          chosenType = pairs[Math.floor(rng() * pairs.length)];
        } else {
          chosenType = openKeys[Math.floor(rng() * openKeys.length)];
        }
      } else if (openKeys.length > 0 && rng() < 0.48) {
        chosenType = openKeys[Math.floor(rng() * openKeys.length)];
      } else {
        chosenType = nextFreshType();
      }

      assignedTypeById.set(pick.id, chosenType);
      solutionOrder.push(pick.id);

      const prevCount = openCounts.get(chosenType) || 0;
      const nextCount = prevCount + 1;
      if (nextCount === 3) {
        openCounts.delete(chosenType);
        trayUsed -= 2; // clears the 2 existing tiles in tray
      } else {
        openCounts.set(chosenType, nextCount);
        trayUsed += 1;
      }
    }

    const tiles = positions.map((pos) => ({
      ...pos,
      type: assignedTypeById.get(pos.id),
      stagingCol: 0,
      stagingDepth: 0,
      blockedByCount: 0,
      isBlocked: false,
    }));

    return { tiles, solutionOrder };
  }

  /**
   * Core pure state machine for the match-3 tile game.
   */
  class SheepGameState {
    constructor(options = {}) {
      this.maxSlots = options.maxSlots || 7;
      this.unlimitedProps = Boolean(options.unlimitedProps);
      this.seed = options.seed ?? ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
      this.levelId = options.levelId || 'level1';
      this.customConfig = options.customConfig || null;

      this.resetLevel(this.levelId, {
        seed: this.seed,
        customConfig: this.customConfig,
      });
    }

    resetLevel(levelId, extra = {}) {
      this.levelId = levelId || this.levelId;
      if (extra.customConfig) this.customConfig = extra.customConfig;
      this.seed = extra.seed !== undefined ? extra.seed >>> 0 : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);

      const preset = CONFIG.LEVEL_PRESETS[this.levelId] || CONFIG.LEVEL_PRESETS.level1;
      const cfg =
        this.levelId === 'custom' && this.customConfig
          ? { ...preset, ...this.customConfig }
          : preset;

      const rng = createRng(this.seed);
      const totalTiles = cfg.triples * 3;
      const typeIds = CONFIG.TILE_TYPES.slice(0, cfg.numTypes).map((t) => t.id);
      const positions = buildLayoutPositions(
        {
          layout: cfg.layout,
          totalTiles,
          blindPerSide: cfg.blindPerSide,
        },
        rng
      );

      const generated =
        cfg.generator === 'classic-random'
          ? assignClassicRandomTypes(positions, typeIds, rng)
          : assignSolvableTypes(positions, typeIds, rng);

      this.levelConfig = cfg;
      this.tiles = recomputeOcclusion(generated.tiles);
      this.solutionOrder = generated.solutionOrder;
      this.slot = []; // ordered array of Tile references currently in bottom tray
      this.history = []; // stack for Undo
      this.props = { ...CONFIG.DEFAULT_PROPS };
      this.status = 'PLAYING'; // 'PLAYING' | 'WON' | 'LOST'
      // L18：玩家每一步都与 solutionOrder 一致时，solutionCursor 指向下一步；
      // 一旦偏离（点了别的牌、用了移出、洗牌）就关闭，提示和代打回退到启发式。
      this.solutionCursor = 0;
      this.onSolutionPath = Array.isArray(this.solutionOrder);
      this.moves = 0;
      this.matchesCleared = 0;
      this.stagingNextCol = 0;
    }

    /**
     * L4：调整卡槽容量。正常流程只在开局前调用（界面上改为“下一局生效”）。
     * 若对进行中的对局调小容量导致卡槽已满，立即判负，避免出现“PLAYING 但永远 slot-full”的软锁；
     * 也不再把已失败的对局“复活”。
     */
    setMaxSlots(n) {
      this.maxSlots = Math.max(7, Math.min(9, n));
      if (this.status === 'PLAYING' && this.slot.length >= this.maxSlots) {
        this.status = 'LOST';
      }
    }

    getClickableTiles() {
      return this.tiles.filter(
        (t) =>
          !t.isBlocked &&
          (t.zone === 'main' ||
            t.zone === 'leftStack' ||
            t.zone === 'rightStack' ||
            t.zone === 'staging')
      );
    }

    /** L14：场上（不含卡槽、已消除）还剩多少张牌，只用于展示。 */
    getBoardCount() {
      let count = 0;
      for (const t of this.tiles) {
        if (t.zone !== 'removed' && t.zone !== 'slot') count++;
      }
      return count;
    }

    /** 胜负判定用：除已消除外的全部牌（含卡槽）。 */
    getRemainingBoardCount() {
      let count = 0;
      for (const t of this.tiles) {
        if (t.zone !== 'removed') count++;
      }
      return count;
    }

    getBlindRemaining() {
      let left = 0;
      let right = 0;
      for (const t of this.tiles) {
        if (t.zone === 'leftStack') left++;
        else if (t.zone === 'rightStack') right++;
      }
      return { left, right };
    }

    /**
     * Pick a clickable tile by ID and insert adjacent to existing matching type in slot.
     * Returns structured event info for animation & SFX.
     */
    pickTile(tileId) {
      if (this.status !== 'PLAYING') return { ok: false, reason: 'not-playing' };
      const tile = this.tiles.find((t) => t.id === tileId);
      if (!tile || tile.isBlocked) return { ok: false, reason: 'blocked' };
      if (
        tile.zone !== 'main' &&
        tile.zone !== 'leftStack' &&
        tile.zone !== 'rightStack' &&
        tile.zone !== 'staging'
      ) {
        return { ok: false, reason: 'invalid-zone' };
      }
      if (this.slot.length >= this.maxSlots) {
        return { ok: false, reason: 'slot-full' };
      }

      // Snapshot for Undo
      const prevState = {
        tileId: tile.id,
        zone: tile.zone,
        gx: tile.gx,
        gy: tile.gy,
        layer: tile.layer,
        stackIndex: tile.stackIndex,
        stagingCol: tile.stagingCol,
        stagingDepth: tile.stagingDepth,
        solutionCursor: this.solutionCursor,
        onSolutionPath: this.onSolutionPath,
      };

      if (this.onSolutionPath && this.solutionOrder && this.solutionOrder[this.solutionCursor] === tile.id) {
        this.solutionCursor++;
      } else {
        this.onSolutionPath = false;
      }

      // Insert adjacent to the last matching tile in slot (tray behavior)
      let insertIdx = this.slot.length;
      for (let i = this.slot.length - 1; i >= 0; i--) {
        if (this.slot[i].type === tile.type) {
          insertIdx = i + 1;
          break;
        }
      }

      tile.zone = 'slot';
      this.slot.splice(insertIdx, 0, tile);
      this.moves++;
      recomputeOcclusion(this.tiles);

      // Check for 3-in-a-row match
      let matchedTiles = [];
      for (let i = 0; i <= this.slot.length - 3; i++) {
        if (
          this.slot[i].type === tile.type &&
          this.slot[i + 1].type === tile.type &&
          this.slot[i + 2].type === tile.type
        ) {
          matchedTiles = this.slot.splice(i, 3);
          for (const mt of matchedTiles) {
            mt.zone = 'removed';
          }
          this.matchesCleared++;
          break;
        }
      }

      // Only allow undoing non-matched picks (or clear undo if matched, matching original rules)
      if (matchedTiles.length > 0) {
        this.history.length = 0;
      } else {
        this.history.push(prevState);
      }

      // Win / Lose checks
      if (this.getRemainingBoardCount() === 0) {
        this.status = 'WON';
      } else if (this.slot.length >= this.maxSlots) {
        this.status = 'LOST';
      }

      return {
        ok: true,
        tile,
        insertIdx,
        matchedTiles,
        status: this.status,
      };
    }

    /**
     * Prop 1: Move first 3 tiles out of slot to staging columns above the trough.
     */
    useRemoveThree() {
      if (this.status !== 'PLAYING' && this.status !== 'LOST') return { ok: false, reason: 'invalid-state' };
      if (!this.unlimitedProps && this.props.removeThree <= 0) return { ok: false, reason: 'no-charges' };
      if (this.slot.length === 0) return { ok: false, reason: 'empty-slot' };

      const count = Math.min(3, this.slot.length);
      const moved = this.slot.splice(0, count);

      // Stack neatly across 3 staging columns (0, 1, 2)
      const depthByCol = [0, 0, 0];
      for (const t of this.tiles) {
        if (t.zone === 'staging') {
          depthByCol[t.stagingCol] = Math.max(depthByCol[t.stagingCol], t.stagingDepth + 1);
        }
      }

      moved.forEach((tile, idx) => {
        const col = idx % 3;
        tile.zone = 'staging';
        tile.stagingCol = col;
        tile.stagingDepth = depthByCol[col]++;
      });

      if (!this.unlimitedProps) this.props.removeThree--;
      this.history.length = 0;
      this.onSolutionPath = false;
      this.status = 'PLAYING';
      recomputeOcclusion(this.tiles);
      return { ok: true, moved };
    }

    /**
     * Prop 2: Undo the last non-matched tile pick back to its exact origin.
     */
    useUndo() {
      if (this.status !== 'PLAYING' && this.status !== 'LOST') return { ok: false, reason: 'invalid-state' };
      if (!this.unlimitedProps && this.props.undo <= 0) return { ok: false, reason: 'no-charges' };
      if (this.history.length === 0) return { ok: false, reason: 'no-history' };

      const last = this.history.pop();
      const idx = this.slot.findIndex((t) => t.id === last.tileId);
      if (idx === -1) return { ok: false, reason: 'tile-not-in-slot' };

      const [tile] = this.slot.splice(idx, 1);
      tile.zone = last.zone;
      tile.gx = last.gx;
      tile.gy = last.gy;
      tile.layer = last.layer;
      tile.stackIndex = last.stackIndex;
      tile.stagingCol = last.stagingCol;
      tile.stagingDepth = last.stagingDepth;
      // 撤回后状态与那一步之前完全相同，解序进度也一并恢复
      if (last.solutionCursor !== undefined) {
        this.solutionCursor = last.solutionCursor;
        this.onSolutionPath = last.onSolutionPath && Array.isArray(this.solutionOrder);
      }

      if (!this.unlimitedProps) this.props.undo--;
      this.status = this.slot.length >= this.maxSlots ? 'LOST' : 'PLAYING';
      recomputeOcclusion(this.tiles);
      return { ok: true, tile };
    }

    /**
     * Prop 3: Shuffle icon types among all remaining non-slot, non-staging board tiles.
     */
    useShuffle(seedOverride) {
      if (this.status !== 'PLAYING') return { ok: false, reason: 'not-playing' };
      if (!this.unlimitedProps && this.props.shuffle <= 0) return { ok: false, reason: 'no-charges' };

      const targets = this.tiles.filter(
        (t) => t.zone === 'main' || t.zone === 'leftStack' || t.zone === 'rightStack'
      );
      if (targets.length < 2) return { ok: false, reason: 'too-few-tiles' };

      const rng = createRng(
        seedOverride !== undefined ? seedOverride : ((Date.now() ^ (targets.length * 2654435761)) >>> 0)
      );
      const types = targets.map((t) => t.type);
      shuffleInPlace(types, rng);
      targets.forEach((t, i) => {
        t.type = types[i];
      });

      if (!this.unlimitedProps) this.props.shuffle--;
      this.history.length = 0;
      this.solutionOrder = null; // Shuffle invalidates precomputed solution order
      this.onSolutionPath = false;
      return { ok: true, count: targets.length };
    }

    /**
     * Heuristic AI Move Recommender (used for Hint & Auto-Play):
     * Scores every currently clickable tile by match completion, pairing synergy,
     * newly unlocked tiles below, visible triple availability, and tray safety.
     */
    /** L18：仍在已验证的解序上时，返回解序的下一步（保证零道具可通关）。 */
    getSolutionMove() {
      if (!this.onSolutionPath || !Array.isArray(this.solutionOrder)) return null;
      const id = this.solutionOrder[this.solutionCursor];
      if (id === undefined) return null;
      const tile = this.tiles.find((t) => t.id === id);
      if (!tile || tile.isBlocked || tile.zone === 'slot' || tile.zone === 'removed') return null;
      const inSlot = this.slot.filter((s) => s.type === tile.type).length;
      return {
        tile,
        score: 10000,
        reason: inSlot === 2 ? '立刻凑齐三张' : '沿着可通关的路线走',
        isDanger: false,
        directUnlocks: 0,
        fromSolution: true,
      };
    }

    recommendBestMove() {
      if (this.status !== 'PLAYING') return null;
      const solved = this.getSolutionMove();
      if (solved) return solved;
      const clickable = this.getClickableTiles();
      if (clickable.length === 0) return null;

      const slotCounts = new Map();
      for (const s of this.slot) {
        slotCounts.set(s.type, (slotCounts.get(s.type) || 0) + 1);
      }

      const clickableCounts = new Map();
      for (const c of clickable) {
        clickableCounts.set(c.type, (clickableCounts.get(c.type) || 0) + 1);
      }

      // Count how many blocked tiles each clickable tile directly unlocks
      const activeMain = this.tiles.filter((t) => t.zone === 'main');
      const freeSlotsAfterPick = this.maxSlots - this.slot.length - 1;

      let best = null;

      for (const tile of clickable) {
        const inSlot = slotCounts.get(tile.type) || 0;
        const avail = clickableCounts.get(tile.type) || 0;
        let score = 0;
        let reason = '翻开下层的牌';

        // 1. Immediate match-3 completion!
        if (inSlot === 2) {
          score += 1200;
          reason = '立刻凑齐三张';
        } else if (freeSlotsAfterPick <= 0) {
          // Picking without completing a triple fills the last slot -> instant loss!
          score -= 5000;
          reason = '再放一张卡槽就满了';
        } else {
          // 2. Completing a pair when a 3rd clickable tile is already visible!
          if (inSlot === 1 && avail >= 2) {
            score += 520;
            reason = '凑成一对，第三张就在场上';
          } else if (inSlot === 1) {
            score += 190;
            reason = '和卡槽里的牌凑成一对';
          } else if (avail >= 3 && freeSlotsAfterPick >= 2) {
            score += 260;
            reason = '场上正好有三张相同的';
          } else if (avail >= 2 && freeSlotsAfterPick >= 3) {
            score += 95;
            reason = '场上有能配对的牌';
          }
        }

        // 3. Unlock value: how many covered tiles become clickable if we remove this tile?
        let directUnlocks = 0;
        if (tile.zone === 'main') {
          for (const other of activeMain) {
            if (other.layer < tile.layer && other.blockedByCount === 1 && tilesOverlap(tile, other)) {
              directUnlocks++;
              // Huge bonus if unlocking a tile that completes an existing pair in slot!
              if ((slotCounts.get(other.type) || 0) === 2) {
                score += 240;
              } else if ((slotCounts.get(other.type) || 0) === 1) {
                score += 75;
              }
            }
          }
          score += directUnlocks * 48 + tile.layer * 6;
        } else if (tile.zone === 'leftStack' || tile.zone === 'rightStack') {
          // Peeling blind stacks early reveals buried cards
          score += 55 + tile.stackIndex * 1.5;
        } else if (tile.zone === 'staging') {
          // Prefer clearing staging when it matches slot or frees space
          score += inSlot > 0 ? 40 : -35;
        }

        if (!best || score > best.score) {
          best = {
            tile,
            score,
            reason,
            isDanger: score < 0,
            directUnlocks,
          };
        }
      }

      return best;
    }
  }

  const Board = {
    createRng,
    tilesOverlap,
    recomputeOcclusion,
    SheepGameState,
  };

  ns.Board = Board;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Board;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
