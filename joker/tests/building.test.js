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
require('../js/game.js');

const PJ = globalThis.PJ;
const D = PJ.DATA;
const { evaluateHand, computeScore, resolveEffectiveJoker } = PJ.POKER;

let seq = 1;
function card(rank, suit, extra) {
  return Object.assign({ id: seq++, masterId: seq++, rank, suit, enhancement: null, edition: null, seal: null, extraChips: 0 }, extra || {});
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

test('隐藏牌型识别: 五条 / 同花葫芦 / 同花五条', () => {
  const five = [card(14, 'S'), card(14, 'H'), card(14, 'D'), card(14, 'C'), card(14, 'S')];
  assert.strictEqual(evaluateHand(five).type, 'FIVE_OF_A_KIND');

  const fHouse = [card(13, 'H'), card(13, 'H'), card(13, 'H'), card(2, 'H'), card(2, 'H')];
  assert.strictEqual(evaluateHand(fHouse).type, 'FLUSH_HOUSE');

  const fFive = [card(14, 'S'), card(14, 'S'), card(14, 'S'), card(14, 'S'), card(14, 'S')];
  assert.strictEqual(evaluateHand(fFive).type, 'FLUSH_FIVE');
});

test('万能牌凑同花 + 石头牌恒计分 + 四指/捷径/飞溅规则改写', () => {
  const wildFlush = [card(2, 'H'), card(5, 'H'), card(8, 'H'), card(10, 'H'), card(13, 'S', { enhancement: 'wild' })];
  assert.strictEqual(evaluateHand(wildFlush).type, 'FLUSH');

  const withStones = [card(14, 'S'), card(2, 'D', { enhancement: 'stone' }), card(3, 'C', { enhancement: 'stone' })];
  const evStone = evaluateHand(withStones);
  assert.strictEqual(evStone.type, 'HIGH');
  assert.strictEqual(evStone.scoring.length, 3);
  const resStone = computeScore(withStones, [], {});
  assert.strictEqual(resStone.chips, 5 + 11 + 50 + 50); // 116

  // Four Fingers: 4-card flush & 4-card straight
  const fourFlush = [card(2, 'S'), card(5, 'S'), card(9, 'S'), card(12, 'S')];
  assert.strictEqual(evaluateHand(fourFlush, { fourFingers: true }).type, 'FLUSH');

  // Shortcut: Q-10-8-7-5 straight
  const gapStraight = [card(12, 'S'), card(10, 'H'), card(8, 'D'), card(7, 'C'), card(5, 'S')];
  assert.strictEqual(evaluateHand(gapStraight, { shortcut: true }).type, 'STRAIGHT');

  // Splash: all played cards score on High Card
  const splashHand = [card(14, 'S'), card(2, 'D'), card(3, 'C')];
  assert.strictEqual(evaluateHand(splashHand, { splash: true }).scoring.length, 3);
});

test('经典连携 Photochad: 照片 + 悬挂票使首张人头牌触发 3 次 (×8 倍率)', () => {
  const k = card(13, 'S');
  const res = computeScore([k], ['photo', 'hanging_chad'], {});
  // Base High Card: 5 chips, 1 mult. K scores 3 times (+10 each -> 35 chips), photo ×2 ×2 ×2 -> 8 mult
  assert.strictEqual(res.chips, 35);
  assert.strictEqual(res.mult, 8);
  assert.strictEqual(res.total, 280);
});

test('经典连携 男爵 + 哑剧 + 红封钢铁 K 留手指数级叠乘', () => {
  const played = [card(2, 'S')]; // High Card: 5+2=7 chips, 1 mult
  const heldK = card(13, 'H', { enhancement: 'steel', seal: 'red' });
  const res = computeScore(played, ['baron', 'mime'], { heldHand: [heldK] });
  // Triggers = 1 + 1(red) + 1(mime) = 3; each trigger applies steel (x1.5) and baron (x1.5) -> 1.5^6 = 11.390625
  assert.ok(res.mult > 11.3 && res.mult < 11.5, `Expected ~11.39 mult, got ${res.mult}`);
});

test('蓝图与头脑风暴镜像复制 + 互指死循环保护', () => {
  const hand = [card(14, 'S'), card(14, 'H')]; // Pair: 10+22=32 chips, 2 mult
  const resBP = computeScore(hand, ['blueprint', 'joker'], {});
  assert.strictEqual(resBP.mult, 10); // 2 + 4 + 4

  const resBS = computeScore(hand, ['joker', 'brainstorm'], {});
  assert.strictEqual(resBS.mult, 10); // 2 + 4 + 4

  // Cycle: blueprint -> brainstorm -> blueprint must safely terminate as null
  const resCycle = computeScore(hand, ['blueprint', 'brainstorm'], {});
  assert.strictEqual(resCycle.mult, 2);
});

test('增强、版本、蜡封算分: 玻璃×2+碎裂 / 幸运 / 闪箔+全息+多彩 / 金封+$3', () => {
  const c1 = card(10, 'H', { enhancement: 'glass', edition: 'poly', seal: 'gold' });
  const res = computeScore([c1], [], { rng: () => 0.1 }); // 0.1 < 0.25 -> glass shatters!
  // High Card: 5+10=15 chips; mult: 1 * 2 (glass) * 1.5 (poly) = 3
  assert.strictEqual(res.chips, 15);
  assert.strictEqual(res.mult, 3);
  assert.strictEqual(res.moneyEarned, 3);
  assert.deepStrictEqual(res.shatterCardIds, [c1.id]);

  const cLucky = card(10, 'S', { enhancement: 'lucky', edition: 'foil' });
  const resL = computeScore([cLucky], [], { rng: () => 0.01 }); // both +20 mult and +$20 hit
  assert.strictEqual(resL.chips, 5 + 10 + 50);
  assert.strictEqual(resL.mult, 1 + 20);
  assert.strictEqual(resL.moneyEarned, 20);
});

test('吸血鬼吸取增强成长 + 绿小丑/奔跑者/徒步者成长 + 负片小丑槽位扩展', () => {
  const g = PJ.GAME.createGame();
  g.api.startNewRun();
  g.jokers.push({ id: 'vampire', edition: 'negative', state: { xmult: 1 }, sellBonus: 0 });
  g.jokers.push({ id: 'green_joker', edition: null, state: { mult: 0 }, sellBonus: 0 });
  g.jokers.push({ id: 'hiker', edition: null, state: {}, sellBonus: 0 });
  assert.strictEqual(g.api.getMaxJokers(), 6); // 5 + 1 negative

  const c = card(10, 'S', { enhancement: 'bonus' });
  const res = computeScore([c], g.jokers, {});
  assert.strictEqual(c.enhancement, null); // stripped by Vampire!
  assert.strictEqual(g.jokers[0].state.xmult, 1.1);
  assert.strictEqual(g.jokers[1].state.mult, 1);
  assert.strictEqual(c.extraChips, 5); // Hiker permanent +5!
  assert.ok(res.mult > 1);
});

test('塔罗与幻灵改牌持久化至 masterDeck: 死神 / 倒吊人 / 力量 / 神秘生物 / 灵质', () => {
  const g = PJ.GAME.createGame();
  g.api.startNewRun();
  g.api.startBlind(0);
  for (let i = 0; i < 40; i++) g.api.update(0.05, 0.05);
  assert.strictEqual(g.masterDeck.length, 52);

  // Give Hologram to verify card-added scaling
  g.jokers.push({ id: 'hologram', edition: null, state: { xmult: 1 }, sellBonus: 0 });

  // Use Hanged Man on 1 selected card -> masterDeck shrinks 52 -> 51
  g.api.addConsumable('tarot', 'hanged_man');
  g.api.toggleCard(g.hand[0].id);
  g.api.selectConsumable(0);
  assert.strictEqual(g.api.useSelectedConsumable(), true);
  assert.strictEqual(g.masterDeck.length, 51);

  // Use Death on 2 selected cards -> left becomes exact copy of right
  g.hand[1].enhancement = 'glass';
  g.hand[1].seal = 'red';
  g.api.addConsumable('tarot', 'death');
  g.api.toggleCard(g.hand[0].id);
  g.api.toggleCard(g.hand[1].id);
  g.api.selectConsumable(0);
  assert.strictEqual(g.api.useSelectedConsumable(), true);
  // Find synced master card
  const copied = g.masterDeck.find((m) => m.masterId === g.hand[0].masterId);
  assert.strictEqual(copied.enhancement, 'glass');
  assert.strictEqual(copied.seal, 'red');

  // Use Cryptid -> +2 copies in masterDeck (51 -> 53) AND Hologram grows 1 -> 1.5x!
  g.api.addConsumable('spectral', 'cryptid');
  g.api.toggleCard(g.hand[0].id);
  g.api.selectConsumable(0);
  assert.strictEqual(g.api.useSelectedConsumable(), true);
  assert.strictEqual(g.masterDeck.length, 53);
  assert.strictEqual(g.jokers[0].state.xmult, 1.5);

  // Use Ectoplasm -> makes Hologram Negative (+1 slot), handLimit -1
  const beforeLimit = g.handLimit;
  g.api.addConsumable('spectral', 'ectoplasm');
  g.api.selectConsumable(0);
  assert.strictEqual(g.api.useSelectedConsumable(), true);
  assert.strictEqual(g.jokers[0].edition, 'negative');
  assert.strictEqual(g.api.getMaxJokers(), 6);
  assert.strictEqual(g.handLimit, beforeLimit - 1);
});

test('优惠券 + 补充包开包 + 跳过盲注标签全流转', () => {
  const g = PJ.GAME.createGame();
  g.api.startNewRun();
  g.money = 100;

  // Test Skip Blind with Economy Tag & Rare Tag
  g.blindTags = ['economy_tag', 'rare_tag'];
  assert.strictEqual(g.api.skipBlind(0), true);
  assert.strictEqual(g.blindIdx, 1);
  assert.strictEqual(g.money, 140); // +$40 capped!

  assert.strictEqual(g.api.skipBlind(1), true);
  assert.strictEqual(g.blindIdx, 2);
  assert.ok(g.activeTags.includes('rare_tag'));

  // Force Boss win with Investment Tag queued (pin deterministic non-exactFive boss)
  g.anteBossId = 'heart_wall';
  g.activeTags.push('investment_tag');
  g.api.startBlind(2);
  for (let i = 0; i < 40; i++) g.api.update(0.05, 0.05);
  g.roundScore = g.targetScore;
  g.api.toggleCard(g.hand[0].id);
  g.api.playSelected();
  g.api.skipScoring();
  assert.strictEqual(g.state, 'cashout');
  assert.strictEqual(g.cashoutInfo.tagBonus, 25);

  g.api.claimCashout();
  assert.strictEqual(g.state, 'shop');
  // Rare tag should have made first shop joker free & rare!
  assert.strictEqual(g.shopItems[0].free, true);
  assert.strictEqual(g.shopItems[0].cost, 0);
  assert.strictEqual(D.JOKER_MAP[g.shopItems[0].id].rarity, 'rare');

  // Buy Overstock voucher -> shop expands from 2 to 3 slots
  g.shopVoucher = { id: 'overstock', cost: 10, sold: false };
  assert.strictEqual(g.api.buyShopVoucher(), true);
  assert.strictEqual(g.shopItems.length, 3);

  // Buy & open Standard Pack -> pick card -> returns to shop & masterDeck increases
  const beforeDeck = g.masterDeck.length;
  g.shopPacks = [{ id: 'standard', cost: 4, sold: false }, { id: 'arcana', cost: 4, sold: false }];
  assert.strictEqual(g.api.buyShopPack(0), true);
  assert.strictEqual(g.state, 'pack');
  assert.strictEqual(g.api.pickPackOption(0), true);
  assert.strictEqual(g.state, 'shop');
  assert.strictEqual(g.masterDeck.length, beforeDeck + 1);

  // Open Arcana Pack & test skipPack cleanly returns to shop
  assert.strictEqual(g.api.buyShopPack(1), true);
  assert.strictEqual(g.state, 'pack');
  assert.strictEqual(g.packState.needsHand, true);
  g.api.skipPack();
  assert.strictEqual(g.state, 'shop');
});

console.log(`\n全部 ${passed} 项构筑系统 (Phase 1+2) 测试 PASS`);
