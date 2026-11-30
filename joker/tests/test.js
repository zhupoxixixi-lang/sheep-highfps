const assert = require('assert');
require('../js/data.js');
require('../js/poker.js');

const PJ = globalThis.PJ;
const { evaluateHand, computeScore } = PJ.POKER;
const { BOSS_MAP } = PJ.DATA;

let cardSeq = 1;
function c(rank, suit) {
  return { id: cardSeq++, rank, suit };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

test('对A -> PAIR, 计分2张, 32x2 = 64', () => {
  const hand = [c(14, 'S'), c(14, 'H')];
  const ev = evaluateHand(hand);
  assert.strictEqual(ev.type, 'PAIR');
  assert.strictEqual(ev.scoring.length, 2);
  const res = computeScore(hand, [], {});
  assert.strictEqual(res.chips, 32);
  assert.strictEqual(res.mult, 2);
  assert.strictEqual(res.total, 64);
});

test('A♠ K♦ -> HIGH, 只计A♠, 16x1 = 16', () => {
  const a = c(14, 'S');
  const k = c(13, 'D');
  const ev = evaluateHand([a, k]);
  assert.strictEqual(ev.type, 'HIGH');
  assert.strictEqual(ev.scoring.length, 1);
  assert.strictEqual(ev.scoring[0].id, a.id);
  const res = computeScore([a, k], [], {});
  assert.strictEqual(res.chips, 16);
  assert.strictEqual(res.mult, 1);
  assert.strictEqual(res.total, 16);
});

test('A♠ 2♦ 3♣ 4♥ (不足5张) -> HIGH', () => {
  const ev = evaluateHand([c(14, 'S'), c(2, 'D'), c(3, 'C'), c(4, 'H')]);
  assert.strictEqual(ev.type, 'HIGH');
});

test('A♥ 2♦ 3♠ 4♣ 5♥ (A-5顺子) -> STRAIGHT', () => {
  const ev = evaluateHand([c(14, 'H'), c(2, 'D'), c(3, 'S'), c(4, 'C'), c(5, 'H')]);
  assert.strictEqual(ev.type, 'STRAIGHT');
  assert.strictEqual(ev.scoring.length, 5);
});

test('10♥ J♥ Q♥ K♥ A♥ -> STRAIGHT_FLUSH', () => {
  const ev = evaluateHand([c(10, 'H'), c(11, 'H'), c(12, 'H'), c(13, 'H'), c(14, 'H')]);
  assert.strictEqual(ev.type, 'STRAIGHT_FLUSH');
});

test('2♥ 5♥ 9♥ J♥ K♥ -> FLUSH', () => {
  const ev = evaluateHand([c(2, 'H'), c(5, 'H'), c(9, 'H'), c(11, 'H'), c(13, 'H')]);
  assert.strictEqual(ev.type, 'FLUSH');
});

test('K♥ K♦ K♠ 2♣ 2♦ -> FULL_HOUSE, contains 包含 pair/three/twoPair', () => {
  const ev = evaluateHand([c(13, 'H'), c(13, 'D'), c(13, 'S'), c(2, 'C'), c(2, 'D')]);
  assert.strictEqual(ev.type, 'FULL_HOUSE');
  assert.ok(ev.contains.has('pair'));
  assert.ok(ev.contains.has('three'));
  assert.ok(ev.contains.has('twoPair'));
});

test('7♠ 7♥ 7♦ 7♣ 3♠ -> FOUR, 计分4张', () => {
  const ev = evaluateHand([c(7, 'S'), c(7, 'H'), c(7, 'D'), c(7, 'C'), c(3, 'S')]);
  assert.strictEqual(ev.type, 'FOUR');
  assert.strictEqual(ev.scoring.length, 4);
});

test('对A + joker=192; [joker,duo]=384; [duo,joker]=256', () => {
  const hand = [c(14, 'S'), c(14, 'H')];
  assert.strictEqual(computeScore(hand, ['joker'], {}).total, 192);
  assert.strictEqual(computeScore(hand, ['joker', 'duo'], {}).total, 384);
  assert.strictEqual(computeScore(hand, ['duo', 'joker'], {}).total, 256);
});

test('心之墙 Boss 下 [A♥,A♠]=42; 燧石 Boss 下 [A♠,A♥]=27', () => {
  const hand1 = [c(14, 'H'), c(14, 'S')];
  assert.strictEqual(computeScore(hand1, [], { boss: BOSS_MAP.heart_wall }).total, 42);
  const hand2 = [c(14, 'S'), c(14, 'H')];
  assert.strictEqual(computeScore(hand2, [], { boss: BOSS_MAP.flint }).total, 27);
});

test('对子升1级后 [A♠,A♥] -> (25+22)*3 = 141', () => {
  const hand = [c(14, 'S'), c(14, 'H')];
  const res = computeScore(hand, [], { levels: { PAIR: 2 } });
  assert.strictEqual(res.chips, 47);
  assert.strictEqual(res.mult, 3);
  assert.strictEqual(res.total, 141);
});

console.log(`\n全部 ${passed} 项测试 PASS`);
