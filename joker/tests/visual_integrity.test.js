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

test('全部 68 张小丑牌拥有唯一 16x16 像素矩阵且调色板无缺失', () => {
  const seen = new Set();
  assert.strictEqual(D.JOKERS.length, 68);
  D.JOKERS.forEach((j) => {
    const art = A.JOKER_ART[j.id];
    assert.ok(art, `Missing JOKER_ART for ${j.id}`);
    validateBitmap(`joker:${j.id}`, art.sprite, 16, 16, new Set(Object.keys(art.palette)));
    const sig = art.sprite.join('\n');
    assert.ok(!seen.has(sig), `Duplicate joker sprite detected for ${j.id}`);
    seen.add(sig);
  });
});

test('全部 12 颗星球牌 (含 3 隐藏星球) 拥有唯一 16x16 像素矩阵', () => {
  const seen = new Set();
  assert.strictEqual(D.ALL_HAND_ORDER.length, 12);
  D.ALL_HAND_ORDER.forEach((hid) => {
    const art = A.PLANET_ART[hid];
    assert.ok(art, `Missing PLANET_ART for ${hid}`);
    validateBitmap(`planet:${hid}`, art.sprite, 16, 16, new Set(Object.keys(art.palette)));
    const sig = art.sprite.join('\n');
    assert.ok(!seen.has(sig), `Duplicate planet sprite for ${hid}`);
    seen.add(sig);
  });
});

test('全部 19 塔罗 + 11 幻灵 + 20 优惠券 + 8 牌组徽章 (14x14) 与 5 卡包 (16x16) / 10 标签 (12x12) 像素矩阵唯一对齐', () => {
  assert.strictEqual(D.TAROTS.length, 19);
  assert.strictEqual(D.SPECTRALS.length, 11);
  assert.strictEqual(D.VOUCHERS.length, 20);
  assert.strictEqual(D.DECKS.length, 8);
  const checkSet = (label, list, map, w, h) => {
    const seen = new Set();
    list.forEach((item) => {
      const art = map[item.id];
      assert.ok(art, `Missing ${label} art for ${item.id}`);
      validateBitmap(`${label}:${item.id}`, art.sprite, w, h, new Set(Object.keys(art.palette)));
      const sig = art.sprite.join('\n');
      assert.ok(!seen.has(sig), `Duplicate ${label} sprite for ${item.id}`);
      seen.add(sig);
    });
  };
  checkSet('tarot', D.TAROTS, A.TAROT_ART, 14, 14);
  checkSet('spectral', D.SPECTRALS, A.SPECTRAL_ART, 14, 14);
  checkSet('voucher', D.VOUCHERS, A.VOUCHER_ART, 14, 14);
  checkSet('deck', D.DECKS, A.DECK_ART, 14, 14);
  checkSet('pack', D.PACKS, A.PACK_ART, 16, 16);
  checkSet('tag', D.SKIP_TAGS, A.TAG_ART, 12, 12);
});

test('大小盲注与全部 19 个 Boss 拥有唯一 14x14 像素徽章，花色与皇家肖像对齐', () => {
  assert.strictEqual(D.BOSSES.length, 19);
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
  D.SUITS.forEach((s) => {
    validateBitmap(`suit_small:${s}`, A.SUIT_SMALL[s], 7, 7, new Set(['X']));
    validateBitmap(`suit_large:${s}`, A.SUIT_LARGE[s], 13, 13, new Set(['X', 'h', 'd']));
  });
  const royalKeys = new Set(['o', 'g', 'h', 's', 'e', 'p', 'q', 'w']);
  ['J', 'Q', 'K'].forEach((r) => validateBitmap(`royal:${r}`, A.ROYAL_PORTRAITS[r], 16, 20, royalKeys));
});

test('960x540 扩容布局: 消耗品栏(含佩尔科负片溢出)、负片多槽小丑、4格双层商店、开包与新弹窗均无越界无重叠', () => {
  assertInCanvas(L.SIDEBAR, 'SIDEBAR');
  assertInCanvas(L.JOKER_BAR, 'JOKER_BAR');
  assertInCanvas(L.CONSUMABLE_BAR, 'CONSUMABLE_BAR');
  assertInCanvas(L.SHOP_PANEL, 'SHOP_PANEL');
  assertInCanvas(L.PAUSE_MODAL, 'PAUSE_MODAL');
  assertInCanvas(L.RUN_SETUP_MODAL, 'RUN_SETUP_MODAL');
  assertInCanvas(L.COLLECTION_MODAL, 'COLLECTION_MODAL');
  assert.ok(!rectsOverlap(L.JOKER_BAR, L.CONSUMABLE_BAR), 'JOKER_BAR overlaps CONSUMABLE_BAR');
  assert.ok(!rectsOverlap(L.TOP_CONTROLS.speed, L.CONSUMABLE_BAR), 'TOP_CONTROLS overlaps CONSUMABLE_BAR');

  // Negative overflow jokers (up to 8 slots) remain strictly inside JOKER_BAR
  [5, 6, 7, 8].forEach((tot) => {
    for (let i = 0; i < tot; i++) {
      const s = L.jokerSlotPos(i, tot);
      assert.ok(s.x >= L.JOKER_BAR.x && s.x + s.w <= L.JOKER_BAR.x + L.JOKER_BAR.w, `joker(${i}/${tot}) outside bar`);
    }
  });

  // Consumable slots (2 and 3 no-overlap; 4-5 compressed via Perkeo negative overflow) strictly inside CONSUMABLE_BAR
  [2, 3, 4, 5].forEach((maxC) => {
    for (let i = 0; i < maxC; i++) {
      const c = L.consumableSlotPos(i, maxC);
      assert.ok(c.x >= L.CONSUMABLE_BAR.x && c.x + c.w <= L.CONSUMABLE_BAR.x + L.CONSUMABLE_BAR.w, `cons(${i}/${maxC}) outside bar`);
      if (maxC <= 3 && i > 0) assert.ok(!rectsOverlap(L.consumableSlotPos(i - 1, maxC), c), `cons slots overlap`);
      assertInCanvas(L.consumableActionBarRect(i, maxC), `consActionBar(${i})`);
    }
  });

  // 2-Row Shop (2-slot, 3-slot Overstock, 4-slot Overstock Plus + bottom controls + voucher + 2 packs)
  [2, 3, 4].forEach((n) => {
    const tops = [];
    for (let i = 0; i < n; i++) {
      const r = L.shopItemRect(i, n);
      assertInCanvas(r, `shopItem(${i}/${n})`);
      tops.push(r);
      if (i > 0) assert.ok(!rectsOverlap(tops[i - 1], r), `shop top items overlap`);
    }
    const bottom = [L.shopControlsRects().reroll, L.shopVoucherRect(), L.shopPackRect(0), L.shopPackRect(1)];
    bottom.forEach((b, bi) => {
      assertInCanvas(b, `shopBottom(${bi})`);
      tops.forEach((t, ti) => assert.ok(!rectsOverlap(t, b), `shopTop(${ti}) overlaps shopBottom(${bi})`));
    });
    assert.ok(!rectsOverlap(L.shopVoucherRect(), L.shopPackRect(0)), 'voucher overlaps pack0');
    assert.ok(!rectsOverlap(L.shopPackRect(0), L.shopPackRect(1)), 'pack0 overlaps pack1');
  });

  // Pack Opening options (2, 3, 5 choices) fit inside canvas with no overlap
  [2, 3, 5].forEach((n) => {
    for (let i = 0; i < n; i++) {
      const r = L.packOptionRect(i, n);
      assertInCanvas(r, `packOpt(${i}/${n})`);
      if (i > 0) assert.ok(!rectsOverlap(L.packOptionRect(i - 1, n), r), `pack options overlap`);
    }
  });
});

test('FX 5层管线与 WCAG 2.3.1 闪光限流保护正常', () => {
  const dummy = { fx: [] };
  PJ.FX.spawn(dummy, 'flame-pillar', 100, 100, { layer: 'sidebar', loop: true, tag: 'onfire', from: 20, to: 60 });
  for (let i = 0; i < 60; i++) PJ.FX.update(dummy, 0.05, 0.05);
  assert.strictEqual(dummy.fx.length, 1);
  PJ.FX.stopTag(dummy, 'onfire');
  for (let i = 0; i < 10; i++) PJ.FX.update(dummy, 0.05, 0.05);
  assert.strictEqual(dummy.fx.length, 0);

  const vfx = PJ.VFX.createVFX();
  let triggered = 0;
  for (let i = 0; i < 20; i++) {
    if (PJ.VFX.flash(vfx, '#ffffff', 0.2, 0.15, false)) triggered++;
    PJ.VFX.update(vfx, { state: 'play', speed: 8, settings: { reducedMotion: false } }, 0.4, 0.05);
  }
  assert.ok(triggered <= 3, `Expected <= 3 flashes/sec, got ${triggered}`);
});

console.log(`\n全部 ${passed} 项视觉/布局/特效完整性测试 PASS`);
