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
const D = PJ.DATA;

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
  while (game.queue.length > 0 && guard < (maxSteps || 250)) {
    game.api.update(0.2, 0.2);
    guard++;
  }
}

function makeCard(id, rank, suit, extra) {
  return Object.assign(
    { id, masterId: id, rank, suit, enhancement: null, edition: null, seal: null, extraChips: 0 },
    extra || {}
  );
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

test('确定性种子引擎 (PJ.RNG): 同种子复现完整发牌/Boss/优惠券/商店，不同种子产生差异', () => {
  assert.strictEqual(PJ.RNG.normalizeSeed('ab-cd 1234!@#'), 'ABCD1234');
  assert.strictEqual(PJ.RNG.formatSeed('TEST2026'), 'TEST-2026');

  // State snapshot/restore reproducibility
  const r1 = PJ.RNG.createRng('SEED1234');
  r1.next();
  r1.next();
  const snap = r1.getState();
  const seqA = [r1.next(), r1.next(), r1.next()];
  const r2 = PJ.RNG.createRng(snap);
  const seqB = [r2.next(), r2.next(), r2.next()];
  assert.deepStrictEqual(seqA, seqB);

  function runSnapshot(seed) {
    const g = PJ.GAME.createGame();
    g._storage = makeMemoryStorage();
    g._profileStorage = makeMemoryStorage();
    g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed });
    const boss = g.anteBossId;
    const voucher = g.anteVoucherId;
    const tags = g.blindTags.slice();
    g.api.startBlind(0);
    flushQueue(g);
    const hand = g.hand.map((c) => c.rank + c.suit);
    g.roundScore = g.targetScore + 1000;
    g.api.toggleCard(g.hand[0].id);
    g.api.playSelected();
    g.api.skipScoring();
    g.api.claimCashout();
    const shopIds = g.shopItems.map((it) => it.kind + ':' + it.id);
    const packIds = g.shopPacks.map((p) => p.id);
    return { seed: g.seed, seeded: g.seeded, boss, voucher, tags, hand, shopIds, packIds };
  }

  const runA = runSnapshot('TEST2026');
  const runB = runSnapshot('TEST-2026');
  const runC = runSnapshot('DIFF9999');

  assert.strictEqual(runA.seed, 'TEST2026');
  assert.strictEqual(runA.seeded, true);
  assert.deepStrictEqual(runA, runB, 'Identical seeds must produce identical runs');
  assert.notDeepStrictEqual(runA.hand, runC.hand, 'Different seeds should deal different opening hands');
});

test('8 套差异化起始牌组: 红/蓝/黄/黑/方格/鬼魂/遗弃/等离子开局规则与等离子平衡算分', () => {
  assert.strictEqual(D.DECKS.length, 8);

  const mk = (deckId) => {
    const g = PJ.GAME.createGame();
    g._storage = makeMemoryStorage();
    g._profileStorage = makeMemoryStorage();
    g.api.startNewRun({ deckId, stakeId: 'white', seed: 'DECKTEST' });
    return g;
  };

  const gRed = mk('red');
  assert.strictEqual(gRed.discardsLeft, 4, 'Red deck gives +1 discard');
  assert.strictEqual(gRed.handsLeft, 4);

  const gBlue = mk('blue');
  assert.strictEqual(gBlue.handsLeft, 5, 'Blue deck gives +1 hand');
  assert.strictEqual(gBlue.discardsLeft, 3);

  const gYellow = mk('yellow');
  assert.strictEqual(gYellow.money, 14, 'Yellow deck starts with $14');

  const gBlack = mk('black');
  assert.strictEqual(gBlack.api.getMaxJokers(), 6, 'Black deck gives 6 joker slots');
  assert.strictEqual(gBlack.handsLeft, 3, 'Black deck has -1 hand');

  const gCheck = mk('checkered');
  assert.strictEqual(gCheck.masterDeck.length, 52);
  assert.strictEqual(gCheck.masterDeck.filter((c) => c.suit === 'S').length, 26);
  assert.strictEqual(gCheck.masterDeck.filter((c) => c.suit === 'H').length, 26);
  assert.ok(gCheck.masterDeck.every((c) => c.suit === 'S' || c.suit === 'H'));

  const gGhost = mk('ghost');
  assert.strictEqual(gGhost.consumables.length, 1);
  assert.strictEqual(gGhost.consumables[0].kind, 'spectral');
  assert.strictEqual(gGhost.consumables[0].id, 'aura');

  const gAband = mk('abandoned');
  assert.strictEqual(gAband.masterDeck.length, 40);
  assert.ok(gAband.masterDeck.every((c) => c.rank < 11 || c.rank > 13), 'Abandoned deck has no J/Q/K');

  const gPlasma = mk('plasma');
  assert.strictEqual(gPlasma.api.getBlindInfo(0).target, 600, 'Plasma deck doubles blind target');

  // Plasma scoring balance: 100 chips x 2 mult -> mean 51 -> 51*51 = 2601
  const played = [makeCard(1, 14, 'S', { enhancement: 'stone' }), makeCard(2, 10, 'H', { enhancement: 'bonus' })];
  const normalRes = PJ.POKER.computeScore(played, [], { deckId: 'red' });
  const plasmaRes = PJ.POKER.computeScore(played, [], { deckId: 'plasma' });
  assert.ok(plasmaRes.events.some((e) => e.kind === 'balance'), 'Plasma emits balance event');
  assert.strictEqual(plasmaRes.chips, plasmaRes.mult);
  assert.ok(plasmaRes.total > normalRes.total * 4, `Expected Plasma balance boost (${plasmaRes.total} vs ${normalRes.total})`);
});

test('6 级筹码难度阶梯与 3 种小丑贴纸: 永恒禁卖/易腐5关失效/租借每关-$3', () => {
  assert.strictEqual(D.STAKES.length, 6);

  const mk = (stakeId, deckId) => {
    const g = PJ.GAME.createGame();
    g._storage = makeMemoryStorage();
    g._profileStorage = makeMemoryStorage();
    g.api.startNewRun({ deckId: deckId || 'red', stakeId, seed: 'STAKETST' });
    return g;
  };

  // Red stake: Small Blind reward = $0
  const gRedStake = mk('red');
  assert.strictEqual(gRedStake.api.getBlindInfo(0).reward, 0);
  assert.strictEqual(gRedStake.api.getBlindInfo(1).reward, 4);

  // Target scaling at Ante 2: white (800) < green (1000) < gold (1200)
  const gWhite = mk('white');
  const gGreen = mk('green');
  const gGold = mk('gold');
  gWhite.ante = 2;
  gGreen.ante = 2;
  gGold.ante = 2;
  assert.ok(gWhite.api.getBlindInfo(0).target < gGreen.api.getBlindInfo(0).target);
  assert.ok(gGreen.api.getBlindInfo(0).target < gGold.api.getBlindInfo(0).target);

  // Blue stake: -1 discard (red deck 4 -> 3; blue deck 3 -> 2)
  const gBlueStake = mk('blue', 'blue');
  assert.strictEqual(gBlueStake.discardsLeft, 2);

  // Eternal sticker: cannot be sold
  const gBlackStake = mk('black');
  gBlackStake.jokers.push({ id: 'joker', edition: null, state: {}, sellBonus: 0, stickers: ['eternal'], perishRounds: 0, debuffed: false, x: 0, tx: 0 });
  gBlackStake.api.selectOwnedJoker(0);
  assert.strictEqual(gBlackStake.api.sellOwnedJoker(), false, 'Eternal joker cannot be sold');
  assert.strictEqual(gBlackStake.jokers.length, 1);

  // Perishable sticker: ticks 1 -> 0 -> debuffed & skipped by computeScore + resolveCopyInfo
  const gPerish = mk('blue');
  gPerish.jokers.push({ id: 'joker', edition: null, state: {}, sellBonus: 0, stickers: ['perishable'], perishRounds: 1, debuffed: false, x: 0, tx: 0 });
  gPerish.api.startBlind(0);
  flushQueue(gPerish);
  gPerish.roundScore = gPerish.targetScore + 100;
  gPerish.api.toggleCard(gPerish.hand[0].id);
  gPerish.api.playSelected();
  gPerish.api.skipScoring();
  assert.strictEqual(gPerish.jokers[0].perishRounds, 0);
  assert.strictEqual(gPerish.jokers[0].debuffed, true);

  const scoreWithDebuffed = PJ.POKER.computeScore([makeCard(1, 14, 'S')], gPerish.jokers, {});
  const scoreWithoutJoker = PJ.POKER.computeScore([makeCard(1, 14, 'S')], [], {});
  assert.strictEqual(scoreWithDebuffed.total, scoreWithoutJoker.total, 'Debuffed joker must contribute nothing');
  const copyDebuffed = PJ.POKER.resolveCopyInfo(['blueprint', gPerish.jokers[0]], 0);
  assert.strictEqual(copyDebuffed.active, false);
  assert.strictEqual(copyDebuffed.reason, 'debuffed');

  // Rental sticker: sell value $1 and -$3 rental fee on cashout
  const gRent = mk('gold');
  const rentJk = { id: 'blueprint', edition: null, state: {}, sellBonus: 0, stickers: ['rental'], perishRounds: 0, debuffed: false, x: 0, tx: 0 };
  gRent.jokers.push(rentJk);
  assert.strictEqual(gRent.api.getJokerSellValue(rentJk), 1, 'Rental joker base sell value is $1');
  gRent.api.startBlind(0);
  flushQueue(gRent);
  gRent.roundScore = gRent.targetScore + 100;
  gRent.api.toggleCard(gRent.hand[0].id);
  gRent.api.playSelected();
  gRent.api.skipScoring();
  assert.strictEqual(gRent.cashoutInfo.rentalFee, 3, 'Rental joker deducts $3 in cashout');
});

test('6 个新增 Boss (含底注 8 终局 Boss) 与传奇奇科封印效果', () => {
  assert.strictEqual(D.BOSSES.length, 19);

  const mkBossGame = (bossId, ante) => {
    const g = PJ.GAME.createGame();
    g._storage = makeMemoryStorage();
    g._profileStorage = makeMemoryStorage();
    g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'BOSSTEST' });
    g.ante = ante || 2;
    g.blindIdx = 2;
    g.anteBossId = bossId;
    return g;
  };

  // Tooth: -$1 per played card
  const gTooth = mkBossGame('tooth', 2);
  gTooth.money = 10;
  gTooth.api.startBlind(2);
  flushQueue(gTooth);
  gTooth.api.toggleCard(gTooth.hand[0].id);
  gTooth.api.toggleCard(gTooth.hand[1].id);
  gTooth.api.toggleCard(gTooth.hand[2].id);
  gTooth.api.playSelected();
  assert.strictEqual(gTooth.money, 7, 'Tooth boss deducts $1 per played card');

  // Arm: downgrades played hand level by 1 (min 1)
  const gArm = mkBossGame('arm', 2);
  gArm.levels.HIGH = 3;
  gArm.api.startBlind(2);
  flushQueue(gArm);
  gArm.api.toggleCard(gArm.hand[0].id);
  gArm.api.playSelected();
  assert.strictEqual(gArm.levels.HIGH, 2, 'Arm boss downgrades played hand level');

  // Hook: discards up to 2 held cards on play
  const gHook = mkBossGame('hook', 2);
  gHook.api.startBlind(2);
  flushQueue(gHook);
  const beforeLen = gHook.hand.length;
  gHook.api.toggleCard(gHook.hand[0].id);
  gHook.api.playSelected();
  assert.strictEqual(gHook.hand.length, beforeLen - 3, 'Hook discards 2 additional held cards immediately on play');

  // Crimson Heart (Finisher): disables 1 joker
  const gHeart = mkBossGame('crimson_heart', 8);
  gHeart.jokers.push(
    { id: 'joker', edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, bossDisabled: false, x: 0, tx: 0 },
    { id: 'photo', edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, bossDisabled: false, x: 0, tx: 0 }
  );
  gHeart.api.startBlind(2);
  assert.ok(gHeart.bossDisabledJokerIdx >= 0);
  assert.strictEqual(gHeart.jokers.filter((j) => j.bossDisabled).length, 1);

  // Violet Vessel (Finisher): 6x base target; Chicot drops it to 2x & nullifies activeBoss()
  const gVessel = mkBossGame('violet_vessel', 8);
  const vesselRawTarget = gVessel.api.getBlindInfo(2).target;
  gVessel.jokers.push({ id: 'chicot', edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, bossDisabled: false, x: 0, tx: 0 });
  const vesselChicotTarget = gVessel.api.getBlindInfo(2).target;
  assert.strictEqual(gVessel.api.activeBoss(), null, 'Chicot nullifies activeBoss()');
  assert.strictEqual(vesselRawTarget, vesselChicotTarget * 3, 'Chicot reduces Violet Vessel 6x target to 2x');

  // Chicot nullifies boss in computeScore (e.g. heart_wall suit debuff)
  const heartCard = [makeCard(1, 14, 'H')];
  const debuffedRes = PJ.POKER.computeScore(heartCard, [], { boss: D.BOSS_MAP.heart_wall });
  const chicotRes = PJ.POKER.computeScore(heartCard, ['chicot'], { boss: D.BOSS_MAP.heart_wall });
  assert.ok(chicotRes.total > debuffedRes.total, 'Chicot prevents Heart Wall debuff in computeScore');

  // Amber Acorn (Finisher): shuffles jokers at blind start
  const gAcorn = mkBossGame('amber_acorn', 8);
  const origOrder = ['joker', 'photo', 'baron', 'mime', 'dna', 'blueprint'];
  origOrder.forEach((id) => {
    gAcorn.jokers.push({ id, edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, bossDisabled: false, x: 0, tx: 0 });
  });
  gAcorn.api.startBlind(2);
  assert.notDeepStrictEqual(gAcorn.jokers.map((j) => j.id), origOrder, 'Amber Acorn shuffles owned jokers');

  // Advancing from Ante 7 Boss to Ante 8 must pick a Finisher Boss
  const gFin = PJ.GAME.createGame();
  gFin._storage = makeMemoryStorage();
  gFin._profileStorage = makeMemoryStorage();
  gFin.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'FINISHER' });
  gFin.ante = 7;
  gFin.blindIdx = 2;
  gFin.state = 'cashout';
  gFin.cashoutInfo = { blindName: 'Boss', blindKind: 'heart_wall', reward: 5, handsBonus: 0, interest: 0, extraBonus: 0, rentalFee: 0, total: 5 };
  gFin.api.claimCashout();
  assert.strictEqual(gFin.ante, 8);
  assert.strictEqual(D.BOSS_MAP[gFin.anteBossId].finisher, true, `Ante 8 must select finisher boss, got ${gFin.anteBossId}`);
});

test('10 张二阶进化优惠券: 前置解锁门控 / 4格货架 / 5折清盘 / $20利息 / 天文台 ×1.5', () => {
  assert.strictEqual(D.VOUCHERS.length, 20);

  const g = PJ.GAME.createGame();
  g._storage = makeMemoryStorage();
  g._profileStorage = makeMemoryStorage();
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'VOUCHERS' });

  // Fresh run with no vouchers must roll a Tier-1 voucher
  assert.ok(!D.VOUCHER_MAP[g.anteVoucherId].requires, 'Initial ante voucher must be Tier-1');

  // Overstock + Overstock Plus -> 4 shop slots; Liquidation -> 50% discount; Money Tree -> $20 max interest
  g.vouchers.add('overstock');
  g.vouchers.add('overstock_plus');
  g.vouchers.add('clearance');
  g.vouchers.add('liquidation');
  g.vouchers.add('seed_money');
  g.vouchers.add('money_tree');
  g.vouchers.add('grabber');
  g.vouchers.add('nacho_tong');
  g.vouchers.add('wasteful');
  g.vouchers.add('recyclomancy');
  g.vouchers.add('reroll_surplus');
  g.vouchers.add('reroll_glut');
  assert.strictEqual(g.api.getMaxInterest(), 20);

  // Enter shop via cashout
  g.state = 'cashout';
  g.cashoutInfo = { blindName: '小盲注', blindKind: 'small', reward: 3, handsBonus: 0, interest: 0, extraBonus: 0, rentalFee: 0, total: 3 };
  g.api.claimCashout();
  assert.strictEqual(g.state, 'shop');
  assert.strictEqual(g.shopItems.length, 4, 'Overstock Plus expands shop top shelf to 4 items');
  assert.strictEqual(g.rerollCost, 1, 'Reroll Surplus + Reroll Glut drops reroll cost to $1');
  if (g.shopVoucher) {
    assert.strictEqual(g.shopVoucher.cost, 5, 'Liquidation halves $10 voucher to $5');
  }

  // Observatory: held matching planets grant x1.5 each in computeScore
  const hand = [makeCard(1, 14, 'S'), makeCard(2, 14, 'H')]; // PAIR
  const basePair = PJ.POKER.computeScore(hand, [], {});
  const obsPair = PJ.POKER.computeScore(hand, [], {
    vouchers: new Set(['observatory']),
    consumables: [
      { kind: 'planet', id: 'PAIR', negative: false },
      { kind: 'planet', id: 'PAIR', negative: true }
    ]
  });
  assert.strictEqual(obsPair.events.filter((e) => e.kind === 'consumable').length, 2);
  assert.strictEqual(obsPair.mult, Math.round(basePair.mult * 1.5 * 1.5 * 100) / 100);
});

test('全六概率翻倍、灵魂幻灵与 5 张传奇小丑 (特里布莱/约里克/卡尼奥/奇科/佩尔科)', () => {
  assert.strictEqual(D.JOKERS.length, 68);
  assert.strictEqual(D.LEGENDARY_JOKERS.length, 5);

  // Oops! All 6s doubles Glass shatter probability (0.25 -> 0.50) & Lucky trigger probability
  const glassCard = [makeCard(1, 14, 'S', { enhancement: 'glass' })];
  const noOops = PJ.POKER.computeScore(glassCard, [], { rng: () => 0.35 });
  const withOops = PJ.POKER.computeScore(glassCard, ['oops_all_6s'], { rng: () => 0.35 });
  assert.strictEqual(noOops.shatterCardIds.length, 0, '0.35 >= 0.25 does not shatter without Oops');
  assert.strictEqual(withOops.shatterCardIds.length, 1, '0.35 < 0.50 shatters with Oops! All 6s');

  // Triboulet: K and Q trigger x2 each
  const kqPair = [makeCard(1, 13, 'S'), makeCard(2, 13, 'H')];
  const baseK = PJ.POKER.computeScore(kqPair, [], {});
  const tribK = PJ.POKER.computeScore(kqPair, ['triboulet'], {});
  assert.strictEqual(tribK.mult, baseK.mult * 4, 'Triboulet grants x2 per scoring King/Queen');

  // Soul spectral summons a Legendary Joker
  const g = PJ.GAME.createGame();
  g._storage = makeMemoryStorage();
  g._profileStorage = makeMemoryStorage();
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'SOULTEST' });
  assert.strictEqual(g.api.addConsumable('spectral', 'soul'), true);
  g.api.selectConsumable(0);
  assert.strictEqual(g.api.useSelectedConsumable(), true);
  assert.strictEqual(g.jokers.length, 1);
  assert.strictEqual(D.JOKER_MAP[g.jokers[0].id].rarity, 'legendary');

  // Yorick: discarding 23 cards increments xmult from 1 -> 2
  const gY = PJ.GAME.createGame();
  gY._storage = makeMemoryStorage();
  gY._profileStorage = makeMemoryStorage();
  gY.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'YORICK23' });
  gY.jokers.push({ id: 'yorick', edition: null, state: { xmult: 1, left: 3 }, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, x: 0, tx: 0 });
  gY.api.startBlind(0);
  flushQueue(gY);
  gY.api.toggleCard(gY.hand[0].id);
  gY.api.toggleCard(gY.hand[1].id);
  gY.api.toggleCard(gY.hand[2].id);
  gY.api.discardSelected();
  assert.strictEqual(gY.jokers[0].state.xmult, 2, 'Yorick gains +1x on hitting 0 remaining discards');
  assert.strictEqual(gY.jokers[0].state.left, 23);

  // Canio: destroying a face card via Hanged Man increments xmult from 1 -> 2
  const gC = PJ.GAME.createGame();
  gC._storage = makeMemoryStorage();
  gC._profileStorage = makeMemoryStorage();
  gC.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'CANIO001' });
  gC.jokers.push({ id: 'canio', edition: null, state: { xmult: 1 }, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, x: 0, tx: 0 });
  gC.api.startBlind(0);
  flushQueue(gC);
  gC.hand[0].rank = 13; // Force King
  const master0 = gC.masterDeck.find((m) => m.masterId === gC.hand[0].masterId);
  if (master0) master0.rank = 13;
  gC.api.addConsumable('tarot', 'hanged_man');
  gC.api.selectConsumable(0);
  gC.api.toggleCard(gC.hand[0].id);
  assert.strictEqual(gC.api.useSelectedConsumable(), true);
  assert.strictEqual(gC.jokers[0].state.xmult, 2, 'Canio gains +1x when a face card is destroyed');

  // Perkeo: leaving shop duplicates 1 random consumable with negative: true (expanding consumable cap)
  const gP = PJ.GAME.createGame();
  gP._storage = makeMemoryStorage();
  gP._profileStorage = makeMemoryStorage();
  gP.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'PERKEO99' });
  gP.jokers.push({ id: 'perkeo', edition: null, state: {}, sellBonus: 0, stickers: [], perishRounds: 0, debuffed: false, x: 0, tx: 0 });
  gP.api.addConsumable('tarot', 'death');
  gP.api.addConsumable('tarot', 'hermit');
  gP.state = 'shop';
  gP.api.leaveShop();
  assert.strictEqual(gP.consumables.length, 3, 'Perkeo clones a consumable beyond base 2 cap');
  assert.strictEqual(gP.consumables[2].negative, true);
  assert.strictEqual(gP.api.getMaxConsumables(), 3);
});

test('存档 v1→v2 无缝迁移、生涯图鉴 (PJ.PROFILE)、无尽指数曲线与科学计数法', () => {
  // v1 save transparent migration to v2
  const store = makeMemoryStorage();
  const legacyV1 = {
    version: 1,
    savedAt: 1700000000000,
    state: 'blindSelect',
    ante: 4,
    blindIdx: 1,
    anteBossId: 'heart_wall',
    money: 28,
    masterDeck: [{ masterId: 1, rank: 14, suit: 'S' }],
    deck: [],
    hand: [],
    jokers: [{ id: 'joker', edition: null, state: {}, sellBonus: 0 }],
    consumables: [{ uid: 1, kind: 'tarot', id: 'death' }]
  };
  store.setItem(PJ.SAVE.SAVE_KEY, JSON.stringify(legacyV1));
  const migrated = PJ.SAVE.loadRun(store);
  assert.ok(migrated, 'Legacy v1 save must load cleanly');
  assert.strictEqual(migrated.version, 2);
  assert.strictEqual(migrated.deckId, 'red');
  assert.strictEqual(migrated.stakeId, 'white');
  assert.ok(Array.isArray(migrated.jokers[0].stickers));
  assert.strictEqual(migrated.consumables[0].negative, false);

  // PJ.PROFILE: discovery works in seeded runs, but seeded runs do NOT award medals or career win stats
  const profStore = makeMemoryStorage();
  PJ.PROFILE.recordDiscovery('jokers', 'triboulet', profStore);
  PJ.PROFILE.recordDiscovery('jokers', 'triboulet', profStore); // dedup
  const prog = PJ.PROFILE.getDiscoveryProgress(profStore);
  assert.strictEqual(prog.counts.jokers.found, 1);
  assert.strictEqual(prog.counts.jokers.total, 68);

  PJ.PROFILE.recordRunStart(true, profStore);
  const seededEnd = PJ.PROFILE.recordRunEnd({ seeded: true, deckId: 'plasma', stakeId: 'gold', bestHand: 999999, ante: 8 }, true, profStore);
  assert.strictEqual(seededEnd.newMedal, false);
  assert.strictEqual(PJ.PROFILE.load(profStore).stats.runsPlayed, 0);
  assert.strictEqual(PJ.PROFILE.load(profStore).stats.runsWon, 0);

  PJ.PROFILE.recordRunStart(false, profStore);
  PJ.PROFILE.recordHandPlayed('FLUSH', 55000, 8, false, profStore);
  const realEnd = PJ.PROFILE.recordRunEnd({ seeded: false, deckId: 'plasma', stakeId: 'gold', bestHand: 55000, ante: 8 }, true, profStore);
  assert.strictEqual(realEnd.newMedal, true);
  assert.strictEqual(realEnd.stakeIdx, 5);
  const pLoaded = PJ.PROFILE.load(profStore);
  assert.strictEqual(pLoaded.deckWins.plasma, 5);
  assert.strictEqual(PJ.PROFILE.getMostPlayedHand(pLoaded).id, 'FLUSH');

  // Dynamic Build Title
  const titleObj = PJ.PROFILE.computeBuildTitle({ jokers: [{ id: 'photo' }, { id: 'hanging_chad' }], masterDeck: [] });
  assert.strictEqual(titleObj.title, '照片悬挂宗师');

  // Exponential Endless scaling & Scientific notation formatting
  assert.ok(D.getAnteBase(12) >= 3e8, 'Ante 12 scales exponentially');
  assert.ok(D.getAnteBase(16) >= 8e20, 'Ante 16 reaches 1e20+');
  assert.strictEqual(PJ.RENDER.formatNum(1.24e11), '1.24e11');
  assert.strictEqual(PJ.RENDER.formatNum(15400000), '15.4M');
  assert.strictEqual(PJ.RENDER.formatNum(12345), '12,345');
});

console.log(`\nAll ${passed} Phase 3 meta & endgame tests passed!`);
