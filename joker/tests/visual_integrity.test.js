const assert = require('assert');
require('../js/data.js');
require('../js/poker.js');
require('../js/audio.js');
require('../js/layout.js');
require('../js/art.js');
require('../js/fx_data.js');
require('../js/fx.js');
require('../js/vfx.js');
require('../js/game.js');

const PJ = globalThis.PJ;
const D = PJ.DATA;
const L = PJ.LAYOUT;
const A = PJ.ART;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function assertInCanvas(r, label) {
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= L.W && r.y + r.h <= L.H,
    `${label} out of canvas bounds: ${JSON.stringify(r)}`);
}

function validateBitmap(name, rows, expectedW, expectedH, paletteKeys) {
  assert.strictEqual(rows.length, expectedH, `${name} height expected ${expectedH}, got ${rows.length}`);
  for (let r = 0; r < rows.length; r++) {
    assert.strictEqual(rows[r].length, expectedW,
      `${name} row ${r} width expected ${expectedW}, got ${rows[r].length} ("${rows[r]}")`);
    if (paletteKeys) {
      for (let c = 0; c < rows[r].length; c++) {
        const ch = rows[r][c];
        if (ch === '.' || ch === ' ') continue;
        assert.ok(paletteKeys.has(ch), `${name} row ${r} col ${c} unknown char "${ch}"`);
      }
    }
  }
}

test('全部 26 张小丑牌拥有唯一 16x16 像素矩阵且调色板无缺失', () => {
  const seen = new Set();
  assert.strictEqual(D.JOKERS.length, 26);
  D.JOKERS.forEach((j) => {
    const art = A.JOKER_ART[j.id];
    assert.ok(art, `Missing JOKER_ART for ${j.id}`);
    validateBitmap(`joker:${j.id}`, art.sprite, 16, 16, new Set(Object.keys(art.palette)));
    const sig = art.sprite.join('\n');
    assert.ok(!seen.has(sig), `Duplicate joker sprite detected for ${j.id}`);
    seen.add(sig);
  });
});

test('全部 9 颗星球牌拥有唯一 16x16 像素矩阵且调色板无缺失', () => {
  const seen = new Set();
  D.HAND_ORDER.forEach((hid) => {
    const art = A.PLANET_ART[hid];
    assert.ok(art, `Missing PLANET_ART for ${hid}`);
    validateBitmap(`planet:${hid}`, art.sprite, 16, 16, new Set(Object.keys(art.palette)));
    const sig = art.sprite.join('\n');
    assert.ok(!seen.has(sig), `Duplicate planet sprite for ${hid}`);
    seen.add(sig);
  });
});

test('大小盲注与全部 10 个 Boss 拥有唯一 14x14 像素徽章', () => {
  const keys = ['small', 'big'].concat(D.BOSSES.map((b) => b.id));
  const seen = new Set();
  keys.forEach((k) => {
    const art = A.BLIND_EMBLEMS[k];
    assert.ok(art, `Missing BLIND_EMBLEMS for ${k}`);
    validateBitmap(`blind:${k}`, art.sprite, 14, 14, new Set(Object.keys(art.palette)));
    const sig = art.sprite.join('\n');
    assert.ok(!seen.has(sig), `Duplicate blind emblem for ${k}`);
    seen.add(sig);
  });
});

test('花色图标 (7x7 / 13x13) 与 J/Q/K 皇家肖像 (16x20) 矩阵尺寸严格对齐', () => {
  D.SUITS.forEach((s) => {
    validateBitmap(`suit_small:${s}`, A.SUIT_SMALL[s], 7, 7, new Set(['X']));
    validateBitmap(`suit_large:${s}`, A.SUIT_LARGE[s], 13, 13, new Set(['X', 'h', 'd']));
  });
  const royalKeys = new Set(['o', 'g', 'h', 's', 'e', 'p', 'q', 'w']);
  ['J', 'Q', 'K'].forEach((r) => {
    validateBitmap(`royal:${r}`, A.ROYAL_PORTRAITS[r], 16, 20, royalKeys);
  });
});

test('960x540 布局无越界、顶栏无重叠、小丑锚定条无遮挡', () => {
  assertInCanvas(L.SIDEBAR, 'SIDEBAR');
  assertInCanvas(L.JOKER_BAR, 'JOKER_BAR');
  assertInCanvas(L.PLAYED_STAGE, 'PLAYED_STAGE');
  assertInCanvas(L.HAND_AREA, 'HAND_AREA');
  assertInCanvas(L.DECK_RECT, 'DECK_RECT');
  assertInCanvas(L.SHOP_PANEL, 'SHOP_PANEL');
  assertInCanvas(L.CASHOUT_PANEL, 'CASHOUT_PANEL');
  assertInCanvas(L.END_PANEL, 'END_PANEL');
  assertInCanvas(L.HAND_TABLE_MODAL, 'HAND_TABLE_MODAL');
  assertInCanvas(L.PAUSE_MODAL, 'PAUSE_MODAL');

  assert.ok(!rectsOverlap(L.SIDEBAR, L.JOKER_BAR), 'SIDEBAR overlaps JOKER_BAR');
  assert.ok(!rectsOverlap(L.JOKER_BAR, L.TOP_CONTROLS.speed), 'JOKER_BAR overlaps Speed button');
  assert.ok(!rectsOverlap(L.HAND_AREA, L.DECK_RECT), 'HAND_AREA overlaps DECK_RECT');

  for (let i = 0; i < 5; i++) {
    const s = L.jokerSlotPos(i);
    assert.ok(s.x >= L.JOKER_BAR.x && s.x + s.w <= L.JOKER_BAR.x + L.JOKER_BAR.w, `joker slot ${i} outside bar`);
    if (i > 0) {
      assert.ok(!rectsOverlap(L.jokerSlotPos(i - 1), s), `joker slot ${i - 1} overlaps ${i}`);
    }
    const bar = L.jokerActionBarRect(i);
    assertInCanvas(bar, `jokerActionBar(${i})`);
    assert.ok(bar.y + bar.h <= L.PLAYED_STAGE.y, `jokerActionBar(${i}) overlaps PLAYED_STAGE`);
  }

  for (let n = 1; n <= 8; n++) {
    for (let i = 0; i < n; i++) {
      const p = L.handCardLayout(i, n, i % 2 === 0);
      const r = { x: p.tx, y: p.ty, w: L.CARD_W, h: L.CARD_H };
      assertInCanvas(r, `handCard(${i}/${n})`);
      assert.ok(!rectsOverlap(r, L.SIDEBAR), `handCard(${i}/${n}) overlaps SIDEBAR`);
      assert.ok(!rectsOverlap(r, L.DECK_RECT), `handCard(${i}/${n}) overlaps DECK_RECT`);
    }
  }

  const bRects = [0, 1, 2].map((i) => L.blindCardRect(i));
  bRects.forEach((r, i) => assertInCanvas(r, `blindCard(${i})`));
  assert.ok(!rectsOverlap(bRects[0], bRects[1]) && !rectsOverlap(bRects[1], bRects[2]), 'Blind cards overlap');

  const sRects = [L.shopJokerRect(0), L.shopJokerRect(1), L.shopPlanetRect()];
  sRects.forEach((r, i) => assertInCanvas(r, `shopCard(${i})`));
  assert.ok(!rectsOverlap(sRects[0], sRects[1]) && !rectsOverlap(sRects[1], sRects[2]), 'Shop booths overlap');
});

test('FX 5层管线与循环火焰 Tag 停止平滑淡出正常', () => {
  ['under', 'sidebar', 'cards-under', 'cards-over', 'over'].forEach((layer) => {
    assert.ok(PJ.FX.VALID_LAYERS.has(layer), `Missing FX layer ${layer}`);
  });
  const dummy = { fx: [] };
  PJ.FX.spawn(dummy, 'flame-pillar', 100, 100, {
    layer: 'sidebar',
    loop: true,
    tag: 'onfire',
    from: 20,
    to: 60
  });
  assert.strictEqual(dummy.fx.length, 1);
  // Advance 5 seconds: looping FX must remain alive
  for (let i = 0; i < 100; i++) PJ.FX.update(dummy, 0.05, 0.05);
  assert.strictEqual(dummy.fx.length, 1);
  // Stop by tag: fades out and removes cleanly within 0.35s
  PJ.FX.stopTag(dummy, 'onfire');
  for (let i = 0; i < 10; i++) PJ.FX.update(dummy, 0.05, 0.05);
  assert.strictEqual(dummy.fx.length, 0);
});

test('VFX WCAG 2.3.1 闪光硬限流 (每秒 <= 3次) 与粒子池上限保护', () => {
  const vfx = PJ.VFX.createVFX();
  let triggered = 0;
  // Attempt 20 flashes over 1.0s (0.05s steps, simulating x8 rapid scoring)
  for (let i = 0; i < 20; i++) {
    if (PJ.VFX.flash(vfx, '#ffffff', 0.2, 0.15, false)) triggered++;
    PJ.VFX.update(vfx, { state: 'play', speed: 8, settings: { reducedMotion: false } }, 0.4, 0.05);
  }
  assert.ok(triggered <= 3, `Expected <= 3 flashes/sec (WCAG 2.3.1), got ${triggered}`);

  // Reduced motion strictly blocks flash, shake, hitstop
  vfx.flashCooldown = 0;
  assert.strictEqual(PJ.VFX.flash(vfx, '#ffffff', 0.2, 0.15, true), false);
  PJ.VFX.shake(vfx, 8, 0.3, true);
  assert.strictEqual(vfx.shakeAmp, 0);

  // Particle pool capped at MAX_PARTICLES
  for (let i = 0; i < 30; i++) PJ.VFX.burstMult(vfx, 300, 200, true);
  assert.ok(vfx.particles.length <= PJ.VFX.MAX_PARTICLES,
    `Particle pool exceeded MAX_PARTICLES: ${vfx.particles.length}`);
});

test('端到端游戏状态机烟雾测试 (选盲注 -> 发牌 -> 出牌 -> 过关结算 -> 商店购买/换位/卖出)', () => {
  const g = PJ.GAME.createGame();
  g.api.startNewRun();
  assert.strictEqual(g.state, 'blindSelect');

  g.api.startBlind(0);
  assert.strictEqual(g.state, 'play');
  // Step through initial deal
  for (let i = 0; i < 40; i++) g.api.update(0.05, 0.05);
  assert.strictEqual(g.phase, 'select');
  assert.strictEqual(g.hand.length, 8);

  // Select first card and verify previewScoringIds populated
  g.api.toggleCard(g.hand[0].id);
  assert.strictEqual(g.previewScoringIds.size, 1);

  // Force enough round score to pass on next hand and play
  g.roundScore = g.targetScore;
  g.api.playSelected();
  assert.strictEqual(g.phase, 'busy');
  g.api.skipScoring();
  assert.strictEqual(g.state, 'cashout');

  g.api.claimCashout();
  assert.strictEqual(g.state, 'shop');
  // Verify sidebar stats reset cleanly for upcoming Big Blind (target 450, score 0)
  assert.strictEqual(g.blindIdx, 1);
  assert.strictEqual(g.targetScore, 450);
  assert.strictEqual(g.displayRoundScore, 0);
  assert.strictEqual(g.displayHandName, '--');
  g.money = 50;
  g.api.buyShopJoker(0);
  g.api.buyShopJoker(1);
  assert.strictEqual(g.jokers.length, 2);
  g.api.selectOwnedJoker(0);
  g.api.moveOwnedJoker(1);
  assert.strictEqual(g.selectedJokerIdx, 1);
  g.api.sellOwnedJoker();
  assert.strictEqual(g.jokers.length, 1);
  g.api.buyShopPlanet();
  g.api.rerollShop();
  g.api.leaveShop();
  assert.strictEqual(g.state, 'blindSelect');
});

console.log(`\n全部 ${passed} 项视觉/布局/特效完整性测试 PASS`);
