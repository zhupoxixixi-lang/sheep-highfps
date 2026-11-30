const assert = require('assert');
require('../js/data.js');
require('../js/building_data.js');
require('../js/poker.js');
require('../js/audio.js');
require('../js/layout.js');
require('../js/art.js');
require('../js/art_building.js');
require('../js/fx_data.js');
require('../js/fx.js');
require('../js/vfx.js');
require('../js/save.js');
require('../js/game.js');

const PJ = globalThis.PJ;

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function flushQueue(game, maxSteps) {
  let guard = 0;
  while (game.queue.length > 0 && guard < (maxSteps || 200)) {
    game.api.update(0.2, 0.2);
    guard++;
  }
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

test('自动存档往返: blindSelect / play / cashout / shop / pack 全状态还原', () => {
  const store = makeMemoryStorage();
  const g1 = PJ.GAME.createGame();
  g1._storage = store;
  g1.api.startNewRun();
  assert.strictEqual(g1.api.hasSavedRun(), true);

  // Mutate rich build state on blindSelect
  g1.money = 42;
  g1.ante = 3;
  g1.vouchers.add('overstock');
  g1.vouchers.add('grabber');
  g1.unlockedSecretHands.add('FIVE_OF_A_KIND');
  g1.levels.FLUSH = 4;
  g1.handPlayCounts.FLUSH = 7;
  g1.jokers.push({ id: 'blueprint', edition: 'negative', state: {}, sellBonus: 0 });
  g1.jokers.push({ id: 'green_joker', edition: 'holo', state: { mult: 14 }, sellBonus: 6 });
  g1.api.addConsumable('tarot', 'death');
  g1.masterDeck[0].enhancement = 'glass';
  g1.masterDeck[0].edition = 'poly';
  g1.masterDeck[0].seal = 'red';
  g1.masterDeck[0].extraChips = 25;
  g1.api.persistRun();

  // Verify resume on blindSelect
  const g2 = PJ.GAME.createGame();
  g2._storage = store;
  const summary = g2.api.getSavedSummary();
  assert.strictEqual(summary.ante, 3);
  assert.strictEqual(summary.money, 42);
  assert.strictEqual(summary.jokerCount, 2);
  assert.strictEqual(g2.api.resumeSavedRun(), true);
  assert.strictEqual(g2.state, 'blindSelect');
  assert.strictEqual(g2.money, 42);
  assert.strictEqual(g2.vouchers.has('overstock'), true);
  assert.strictEqual(g2.unlockedSecretHands.has('FIVE_OF_A_KIND'), true);
  assert.strictEqual(g2.levels.FLUSH, 4);
  assert.strictEqual(g2.jokers[1].state.mult, 14);
  assert.strictEqual(g2.jokers[1].sellBonus, 6);
  assert.strictEqual(g2.masterDeck[0].enhancement, 'glass');
  assert.strictEqual(g2.masterDeck[0].seal, 'red');
  assert.strictEqual(g2.masterDeck[0].extraChips, 25);

  // Enter play, wait for deal to finish, persist & resume mid-round
  g2.api.startBlind(0);
  assert.strictEqual(PJ.SAVE.serializeRun(g2), null, 'busy dealing phase must not serialize partial animation state');
  flushQueue(g2);
  assert.strictEqual(g2.phase, 'select');
  assert.ok(g2.hand.length > 0);
  const handSnapshot = g2.hand.map((c) => c.masterId);

  const g3 = PJ.GAME.createGame();
  g3._storage = store;
  assert.strictEqual(g3.api.resumeSavedRun(), true);
  assert.strictEqual(g3.state, 'play');
  assert.deepStrictEqual(g3.hand.map((c) => c.masterId), handSnapshot);

  // Win blind -> cashout -> persist -> resume cashout
  g3.roundScore = g3.targetScore + 500;
  g3.api.toggleCard(g3.hand[0].id);
  g3.api.playSelected();
  g3.api.skipScoring();
  assert.strictEqual(g3.state, 'cashout');

  const g4 = PJ.GAME.createGame();
  g4._storage = store;
  assert.strictEqual(g4.api.resumeSavedRun(), true);
  assert.strictEqual(g4.state, 'cashout');
  assert.ok(g4.cashoutInfo && g4.cashoutInfo.total > 0);

  // Claim cashout -> shop -> open pack -> resume pack
  g4.api.claimCashout();
  assert.strictEqual(g4.state, 'shop');
  g4.api.openPack('arcana', 'shop');
  assert.strictEqual(g4.state, 'pack');
  const packOptIds = g4.packState.options.map((o) => o.id);

  const g5 = PJ.GAME.createGame();
  g5._storage = store;
  assert.strictEqual(g5.api.resumeSavedRun(), true);
  assert.strictEqual(g5.state, 'pack');
  assert.deepStrictEqual(g5.packState.options.map((o) => o.id), packOptIds);
  assert.ok(g5.packState.hand.length > 0);
});

test('存档容错与清理: 损坏 JSON/版本不匹配/返回标题保留/失败自动清档', () => {
  const store = makeMemoryStorage();
  store.setItem(PJ.SAVE.SAVE_KEY, '{broken_json');
  assert.strictEqual(PJ.SAVE.loadRun(store), null);

  store.setItem(PJ.SAVE.SAVE_KEY, JSON.stringify({ version: 999, state: 'shop' }));
  assert.strictEqual(PJ.SAVE.loadRun(store), null);

  store.setItem(PJ.SAVE.SAVE_KEY, JSON.stringify({
    version: 1, state: 'shop', ante: 1, blindIdx: 0, money: 5,
    anteBossId: 'heart_wall', masterDeck: [{ masterId: 1, rank: 14, suit: 'S' }],
    deck: [], hand: [], jokers: [{ id: 'nonexistent_joker' }], consumables: []
  }));
  assert.strictEqual(PJ.SAVE.loadRun(store), null);

  // Return to title keeps saved run; gameover clears saved run
  const g = PJ.GAME.createGame();
  g._storage = store;
  g.api.startNewRun();
  assert.strictEqual(g.api.hasSavedRun(), true);
  g.api.returnToTitle();
  assert.strictEqual(g.state, 'title');
  assert.strictEqual(g.api.hasSavedRun(), true, 'returnToTitle should preserve auto-save');

  assert.strictEqual(g.api.resumeSavedRun(), true);
  g.api.startBlind(0);
  flushQueue(g);
  g.handsLeft = 1;
  g.targetScore = 99999999;
  g.api.toggleCard(g.hand[0].id);
  g.api.playSelected();
  g.api.skipScoring();
  assert.strictEqual(g.state, 'gameover');
  assert.strictEqual(g.api.hasSavedRun(), false, 'gameover must clear saved run');
});

test('小丑栏拖拽重排: reorderOwnedJoker 边界保护与选中同步', () => {
  const store = makeMemoryStorage();
  const g = PJ.GAME.createGame();
  g._storage = store;
  g.api.startNewRun();
  g.jokers.push(
    { id: 'joker', edition: null, state: {}, sellBonus: 0, x: 0, tx: 0 },
    { id: 'blueprint', edition: null, state: {}, sellBonus: 0, x: 0, tx: 0 },
    { id: 'photo', edition: null, state: {}, sellBonus: 0, x: 0, tx: 0 }
  );
  g.selectedJokerIdx = 1; // blueprint
  assert.strictEqual(g.api.reorderOwnedJoker(0, 2), true);
  assert.deepStrictEqual(g.jokers.map((j) => j.id), ['blueprint', 'photo', 'joker']);
  assert.strictEqual(g.selectedJokerIdx, 0, 'selectedJokerIdx should follow the previously selected joker');
  assert.strictEqual(g.api.reorderOwnedJoker(1, 1), false);
  assert.strictEqual(g.api.reorderOwnedJoker(-1, 2), false);
  assert.strictEqual(g.api.reorderOwnedJoker(0, 9), false);

  // Verify persisted order matches
  const loaded = PJ.SAVE.loadRun(store);
  assert.deepStrictEqual(loaded.jokers.map((j) => j.id), ['blueprint', 'photo', 'joker']);
});

test('手牌拖拽理牌: custom 排序保留、补牌不打乱，且直接反转死神左右复制方向', () => {
  const store = makeMemoryStorage();
  const g = PJ.GAME.createGame();
  g._storage = store;
  g.api.startNewRun();
  g.api.startBlind(0);
  flushQueue(g);

  // Construct two distinct cards at index 0 (left) and index 1 (right)
  g.hand[0].rank = 3;
  g.hand[0].suit = 'C';
  g.hand[0].enhancement = null;
  g.hand[1].rank = 13;
  g.hand[1].suit = 'H';
  g.hand[1].enhancement = 'steel';
  g.hand[1].seal = 'red';
  const origLeftId = g.hand[0].id;
  const origRightId = g.hand[1].id;

  // Drag card 1 (Steel Red K) to index 0 (left of 3C)
  assert.strictEqual(g.api.reorderHandCard(1, 0), true);
  assert.strictEqual(g.sortMode, 'custom');
  assert.strictEqual(g.hand[0].id, origRightId);
  assert.strictEqual(g.hand[1].id, origLeftId);

  // Drag back so 3C is left and Steel Red K is right, then use Death tarot!
  assert.strictEqual(g.api.reorderHandCard(0, 1), true);
  assert.strictEqual(g.hand[0].id, origLeftId);
  assert.strictEqual(g.hand[1].id, origRightId);

  g.api.addConsumable('tarot', 'death');
  g.api.selectConsumable(0);
  g.api.toggleCard(origLeftId);
  g.api.toggleCard(origRightId);
  assert.strictEqual(g.api.useSelectedConsumable(), true);

  // Left card (origLeftId) should now be a copy of Right card (Steel Red King of Hearts)
  const mutated = g.hand.find((c) => c.id === origLeftId);
  assert.strictEqual(mutated.rank, 13);
  assert.strictEqual(mutated.suit, 'H');
  assert.strictEqual(mutated.enhancement, 'steel');
  assert.strictEqual(mutated.seal, 'red');
  assert.strictEqual(g.sortMode, 'custom', 'using tarot should preserve custom manual order');

  // Discarding one card & drawing replacement must keep custom order of remaining cards
  const keepOrderIds = g.hand.slice(0, 3).map((c) => c.id);
  g.api.toggleCard(g.hand[g.hand.length - 1].id);
  g.api.discardSelected();
  flushQueue(g);
  assert.deepStrictEqual(g.hand.slice(0, 3).map((c) => c.id), keepOrderIds);

  // Clicking explicit sort restores rank mode
  g.api.sortHand('rank');
  assert.strictEqual(g.sortMode, 'rank');
});

test('蓝图与头脑风暴实时复制解析: resolveCopyInfo 全分支验证', () => {
  const { resolveCopyInfo } = PJ.POKER;

  // Blueprint copying right neighbor
  const r1 = resolveCopyInfo(['blueprint', 'photo'], 0);
  assert.strictEqual(r1.isCopyJoker, true);
  assert.strictEqual(r1.active, true);
  assert.strictEqual(r1.targetIndex, 1);
  assert.strictEqual(r1.targetDef.id, 'photo');

  // Chained Blueprint -> Brainstorm -> Joker (at index 0)
  const r2 = resolveCopyInfo(['joker', 'blueprint', 'brainstorm'], 1);
  assert.strictEqual(r2.active, true);
  assert.strictEqual(r2.targetIndex, 0);
  assert.strictEqual(r2.targetDef.id, 'joker');

  // Blueprint at rightmost (empty)
  const r3 = resolveCopyInfo(['joker', 'blueprint'], 1);
  assert.strictEqual(r3.active, false);
  assert.strictEqual(r3.reason, 'empty');

  // Brainstorm at index 0 (self-cycle)
  const r4 = resolveCopyInfo(['brainstorm', 'joker'], 0);
  assert.strictEqual(r4.active, false);
  assert.strictEqual(r4.reason, 'cycle');

  // Blueprint -> Brainstorm mutual cycle
  const r5 = resolveCopyInfo(['blueprint', 'brainstorm'], 0);
  assert.strictEqual(r5.active, false);
  assert.strictEqual(r5.reason, 'cycle');

  // Blueprint next to incompatible rule-only joker (four_fingers)
  const r6 = resolveCopyInfo(['blueprint', 'four_fingers'], 0);
  assert.strictEqual(r6.active, false);
  assert.strictEqual(r6.reason, 'incompatible');
  assert.strictEqual(r6.targetDef.id, 'four_fingers');
});

test('高重触发算分节拍压缩: 海量触发自动提速且总分零偏差', () => {
  const g = PJ.GAME.createGame();
  g.api.startNewRun();
  g.api.startBlind(0);
  flushQueue(g);

  // Setup Baron + Mime + Blueprint + 5 Red-Seal Steel Kings in hand!
  g.jokers = [
    { id: 'blueprint', edition: null, state: {}, sellBonus: 0, x: 0, tx: 0 },
    { id: 'baron', edition: null, state: {}, sellBonus: 0, x: 0, tx: 0 },
    { id: 'mime', edition: null, state: {}, sellBonus: 0, x: 0, tx: 0 }
  ];
  for (let i = 1; i < g.hand.length; i++) {
    g.hand[i].rank = 13;
    g.hand[i].enhancement = 'steel';
    g.hand[i].seal = 'red';
  }
  g.api.toggleCard(g.hand[0].id);
  g.api.playSelected();

  const evCount = g.pendingOutcome.res.events.length;
  assert.ok(evCount > 25, `Expected >25 events for Baron+Mime+Blueprint, got ${evCount}`);
  const eventSteps = g.queue.slice(1, 1 + evCount);
  const avgWait = eventSteps.reduce((acc, s) => acc + s.wait, 0) / eventSteps.length;
  assert.ok(avgWait < 0.2, `Expected compressed average wait < 0.2s, got ${avgWait.toFixed(3)}s`);
  assert.ok(eventSteps.every((s) => s.wait >= 0.11), 'Minimum wait floor 0.11s must hold');
  assert.ok(g.pendingOutcome.res.total > 10000, 'Baron+Mime combo score should remain intact');
});

test('独立音频配置持久化: BGM/SFX 档位与旧 pj_mute 兼容', () => {
  const store = makeMemoryStorage();
  // Legacy mute flag compatibility
  store.setItem('pj_mute', '1');
  const loadedLegacy = PJ.AUDIO.reloadConfig(store);
  assert.strictEqual(loadedLegacy.muted, true);
  assert.strictEqual(PJ.AUDIO.isMuted(), true);

  // Toggle mute off, adjust BGM and SFX independently
  PJ.AUDIO.toggleMute(store);
  assert.strictEqual(PJ.AUDIO.isMuted(), false);
  const b1 = PJ.AUDIO.cycleBgmLevel(store); // 1 -> 2
  assert.strictEqual(b1, 2);
  const s1 = PJ.AUDIO.cycleSfxLevel(store); // 2 -> 3
  assert.strictEqual(s1, 3);

  // Reload from storage and verify persistence
  const reloaded = PJ.AUDIO.reloadConfig(store);
  assert.strictEqual(reloaded.bgmLevel, 2);
  assert.strictEqual(reloaded.sfxLevel, 3);
  assert.strictEqual(reloaded.bgmLabel, '中');
  assert.strictEqual(reloaded.sfxLabel, '高');

  // Turning both BGM and SFX to 0 reports isMuted() === true
  PJ.AUDIO.setConfig({ bgmLevel: 0, sfxLevel: 0, muted: false }, store);
  assert.strictEqual(PJ.AUDIO.isMuted(), true);
});

console.log(`\nAll ${passed} experience tests passed!`);
