const assert = require('assert');
require('../js/data.js');
require('../js/building_data.js');
require('../js/rng.js');
require('../js/meta_data.js');
require('../js/profile.js');
require('../js/poker.js');
require('../js/audio.js');
require('../js/layout.js');
require('../js/art.js');
require('../js/art_building.js');
require('../js/art_meta.js');
require('../js/fx_data.js');
require('../js/fx.js');
require('../js/vfx.js');
require('../js/save.js');
require('../js/game.js');
require('../js/render.js');

const PJ = globalThis.PJ;
const L = PJ.LAYOUT;

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function assertInCanvas(r, label) {
  assert.ok(
    r.x >= 0 && r.y >= 0 && r.x + r.w <= L.W && r.y + r.h <= L.H,
    `${label} out of ${L.W}x${L.H} bounds: ${JSON.stringify(r)}`
  );
}

function assertNoPairwiseOverlap(rects, labels) {
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      assert.ok(
        !rectsOverlap(rects[i], rects[j]),
        `${labels[i]} overlaps ${labels[j]}: ${JSON.stringify(rects[i])} vs ${JSON.stringify(rects[j])}`
      );
    }
  }
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

test('方向切换 API: landscape (960x540) <-> portrait (540x960) 双向无损切换', () => {
  assert.strictEqual(L.getOrientation(), 'landscape');
  assert.strictEqual(L.W, 960);
  assert.strictEqual(L.H, 540);
  assert.strictEqual(L.setOrientation('portrait'), true);
  assert.strictEqual(L.isPortrait(), true);
  assert.strictEqual(L.W, 540);
  assert.strictEqual(L.H, 960);
  assert.strictEqual(L.setOrientation('portrait'), false);
  assert.strictEqual(L.setOrientation('landscape'), true);
  assert.strictEqual(L.W, 960);
  assert.strictEqual(L.H, 540);
});

test('竖屏 540x960 顶部 3 层 HUD、小丑栏、消耗品栏、牌库与操作区零越界零重叠', () => {
  L.setOrientation('portrait');

  [
    ['SIDEBAR', L.SIDEBAR],
    ['JOKER_BAR', L.JOKER_BAR],
    ['CONSUMABLE_BAR', L.CONSUMABLE_BAR],
    ['DECK_RECT', L.DECK_RECT],
    ['PLAYED_STAGE', L.PLAYED_STAGE],
    ['HAND_AREA', L.HAND_AREA],
    ['SHOP_PANEL', L.SHOP_PANEL],
    ['CASHOUT_PANEL', L.CASHOUT_PANEL],
    ['END_PANEL', L.END_PANEL],
    ['HAND_TABLE_MODAL', L.HAND_TABLE_MODAL],
    ['PAUSE_MODAL', L.PAUSE_MODAL],
    ['RUN_SETUP_MODAL', L.RUN_SETUP_MODAL],
    ['COLLECTION_MODAL', L.COLLECTION_MODAL],
    ['DECK_OVERLAY_MODAL', L.DECK_OVERLAY_MODAL]
  ].forEach(([name, rect]) => assertInCanvas(rect, name));

  // HUD inner controls non-overlapping
  const R = L.sidebarRects();
  const TC = L.TOP_CONTROLS;
  const hudRow1 = [R.topBar, R.handBtn, R.deckBtn, TC.speed, TC.audio, TC.menu];
  hudRow1.forEach((r, idx) => assertInCanvas(r, `hudRow1[${idx}]`));
  assertNoPairwiseOverlap(hudRow1, ['topBar', 'handBtn', 'deckBtn', 'speed', 'audio', 'menu']);

  assertNoPairwiseOverlap(
    [R.blindBox, R.scoreBox, R.handsBox, R.discardBox, R.moneyBox, R.infoBox],
    ['blindBox', 'scoreBox', 'handsBox', 'discardBox', 'moneyBox', 'infoBox']
  );

  // Main Play screen vertical bands non-overlapping
  const B = L.playButtons();
  assertNoPairwiseOverlap(
    [L.SIDEBAR, R.infoBox, L.JOKER_BAR, L.CONSUMABLE_BAR, L.DECK_RECT, L.PLAYED_STAGE, L.HAND_AREA, B.sortRank, B.sortSuit, B.clearSel, B.play, B.discard],
    ['SIDEBAR', 'infoBox', 'JOKER_BAR', 'CONSUMABLE_BAR', 'DECK_RECT', 'PLAYED_STAGE', 'HAND_AREA', 'sortRank', 'sortSuit', 'clearSel', 'play', 'discard']
  );
  [B.sortRank, B.sortSuit, B.clearSel, B.play, B.discard].forEach((r, idx) => assertInCanvas(r, `playBtn[${idx}]`));
});

test('竖屏多槽小丑 (5-8)、佩尔科负片消耗品 (2-6) 与手牌 (8-10张) 严格在画布内', () => {
  L.setOrientation('portrait');

  [5, 6, 7, 8].forEach((tot) => {
    for (let i = 0; i < tot; i++) {
      const s = L.jokerSlotPos(i, tot);
      assert.ok(s.x >= L.JOKER_BAR.x && s.x + s.w <= L.JOKER_BAR.x + L.JOKER_BAR.w, `portrait joker(${i}/${tot}) outside bar`);
      if (tot <= 5 && i > 0) assert.ok(!rectsOverlap(L.jokerSlotPos(i - 1, tot), s), '5 portrait jokers should not overlap');
      assertInCanvas(L.jokerActionBarRect(i, tot), `portrait jokerAction(${i}/${tot})`);
    }
  });

  // Up to 5 consumables fit with ZERO overlap in portrait!
  [2, 3, 4, 5, 6].forEach((maxC) => {
    for (let i = 0; i < maxC; i++) {
      const c = L.consumableSlotPos(i, maxC);
      assert.ok(c.x >= L.CONSUMABLE_BAR.x && c.x + c.w <= L.CONSUMABLE_BAR.x + L.CONSUMABLE_BAR.w, `portrait cons(${i}/${maxC}) outside bar`);
      if (maxC <= 5 && i > 0) assert.ok(!rectsOverlap(L.consumableSlotPos(i - 1, maxC), c), `portrait cons(${i}/${maxC}) should not overlap`);
      assertInCanvas(L.consumableActionBarRect(i, maxC), `portrait consAction(${i}/${maxC})`);
    }
  });

  // Hand cards (5, 8, 10) selected/unselected & played cards (5)
  [5, 8, 10].forEach((n) => {
    for (let i = 0; i < n; i++) {
      const u = L.handCardLayout(i, n, false);
      const s = L.handCardLayout(i, n, true);
      assertInCanvas({ x: u.tx, y: u.ty, w: L.CARD_W, h: L.CARD_H }, `handU(${i}/${n})`);
      assertInCanvas({ x: s.tx, y: s.ty, w: L.CARD_W, h: L.CARD_H }, `handS(${i}/${n})`);
    }
  });
  for (let i = 0; i < 5; i++) {
    const p = L.playedCardLayout(i, 5);
    assertInCanvas({ x: p.tx, y: p.ty, w: L.CARD_W, h: L.CARD_H }, `played(${i}/5)`);
  }
});

test('竖屏 3 盲注横幅、2/3/4 格商店 (2x2)、2/3/5 选项开包 (3+2) 与标题按钮全零重叠', () => {
  L.setOrientation('portrait');

  // 3 Blind horizontal banners
  const blinds = [L.blindCardRect(0), L.blindCardRect(1), L.blindCardRect(2)];
  blinds.forEach((b, i) => {
    assertInCanvas(b, `blind[${i}]`);
    assert.ok(b.y >= L.CONSUMABLE_BAR.y + L.CONSUMABLE_BAR.h, `blind[${i}] overlaps top strip`);
  });
  assertNoPairwiseOverlap(blinds, ['small', 'big', 'boss']);

  // 2, 3, 4 Shop items (2x2 top shelf + middle voucher/2 packs + bottom controls)
  [2, 3, 4].forEach((n) => {
    const all = [];
    const labels = [];
    for (let i = 0; i < n; i++) {
      const r = L.shopItemRect(i, n);
      assertInCanvas(r, `shopItem(${i}/${n})`);
      all.push(r);
      labels.push(`item${i}`);
    }
    const sc = L.shopControlsRects();
    const extra = [
      ['voucher', L.shopVoucherRect()],
      ['pack0', L.shopPackRect(0)],
      ['pack1', L.shopPackRect(1)],
      ['reroll', sc.reroll],
      ['nextRound', sc.nextRound],
      ['tagsStrip', sc.tagsStrip]
    ];
    extra.forEach(([lbl, rect]) => {
      assertInCanvas(rect, lbl);
      all.push(rect);
      labels.push(lbl);
    });
    assertNoPairwiseOverlap(all, labels);
  });

  // Pack options (2, 3, 5 choices); 5-choice row 2 must clear packCompact selected hand (y=718)
  [2, 3, 5].forEach((n) => {
    const opts = [];
    const labels = [];
    for (let i = 0; i < n; i++) {
      const r = L.packOptionRect(i, n);
      assertInCanvas(r, `packOpt(${i}/${n})`);
      opts.push(r);
      labels.push(`opt${i}`);
      if (n >= 4) {
        const handTop = L.handCardLayout(0, 8, true, { packCompact: true }).ty;
        assert.ok(r.y + r.h < handTop, `5-choice pack opt(${i}) bottom ${r.y + r.h} must sit above compact hand ${handTop}`);
      }
    }
    assertNoPairwiseOverlap(opts, labels);
  });

  // Title buttons with & without save
  const tbNoSave = L.titleButtons(false);
  assertInCanvas(tbNoSave.start, 'titleStart');
  const tbSave = L.titleButtons(true);
  assertInCanvas(tbSave.resume, 'titleResume');
  assertInCanvas(tbSave.newRun, 'titleNewRun');
  assert.ok(!rectsOverlap(tbSave.resume, tbSave.newRun), 'title resume overlaps newRun');
});

test('中局动态旋转与手动切换布局模式: 手牌/小丑实时重排且 swirlCanvas 同步翻转', () => {
  L.setOrientation('landscape');
  const g = PJ.GAME.createGame();
  g._storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  g._profileStorage = g._storage;
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'ROTATE01' });
  g.jokers.push(
    { id: 'joker', edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, x: 0, tx: 0 },
    { id: 'blueprint', edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, x: 0, tx: 0 },
    { id: 'photo', edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, x: 0, tx: 0 }
  );
  g.api.startBlind(0);
  let guard = 0;
  while (g.queue.length > 0 && guard++ < 200) g.api.update(0.2, 0.2);

  // Cycle layoutMode setting: auto -> portrait -> landscape -> auto
  assert.strictEqual(g.settings.layoutMode, 'auto');
  assert.strictEqual(g.api.cycleLayoutMode(), 'portrait');
  assert.strictEqual(g.api.cycleLayoutMode(), 'landscape');
  assert.strictEqual(g.api.cycleLayoutMode(), 'auto');

  // Switch mid-hand to portrait & verify every card + joker snaps cleanly inside 540x960
  L.setOrientation('portrait');
  const mockSwirl = { width: 192, height: 108 };
  const mockVfx = {
    swirlCanvas: mockSwirl,
    swirlCtx: { createImageData: (w, h) => ({ width: w, height: h }) },
    swirlImg: null,
    swirlDirty: false
  };
  g.vfx = mockVfx;
  g.api.onLayoutChanged();
  assert.strictEqual(mockSwirl.width, 108, 'Portrait swirl width must flip to 108');
  assert.strictEqual(mockSwirl.height, 192, 'Portrait swirl height must flip to 192');
  g.hand.forEach((c, idx) => {
    assertInCanvas({ x: c.x, y: c.y, w: L.CARD_W, h: L.CARD_H }, `rotatedHand[${idx}]`);
  });
  g.jokers.forEach((jk, idx) => {
    assert.ok(jk.x >= L.JOKER_BAR.x && jk.x + L.JOKER_W <= L.JOKER_BAR.x + L.JOKER_BAR.w, `rotatedJoker[${idx}] outside portrait bar`);
  });

  // Switch back to landscape & verify clean restoration
  L.setOrientation('landscape');
  g.api.onLayoutChanged();
  assert.strictEqual(mockSwirl.width, 192);
  assert.strictEqual(mockSwirl.height, 108);
  g.hand.forEach((c, idx) => {
    assertInCanvas({ x: c.x, y: c.y, w: L.CARD_W, h: L.CARD_H }, `restoredHand[${idx}]`);
  });
});

// Restore default landscape orientation at end of module
L.setOrientation('landscape');
console.log(`\nAll ${passed} portrait & dual-layout tests passed!`);
