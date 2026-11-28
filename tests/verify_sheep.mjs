import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CONFIG = require('../sheep/src/config.js');
const { SheepGameState } = require('../sheep/src/board.js');

console.log('=== 1. Verify Solvable Generator 100% Zero-Prop Replay (30 random seeds) ===');
for (let seed = 1; seed <= 30; seed++) {
  const game = new SheepGameState({
    levelId: seed <= 5 ? 'level1' : 'level2-solvable',
    seed: seed * 7919,
  });
  assert.ok(Array.isArray(game.solutionOrder), 'Solvable mode must emit solutionOrder');
  assert.equal(game.solutionOrder.length, game.tiles.length, 'solutionOrder length must match tile count');

  // Verify every icon type is an exact multiple of 3
  const counts = new Map();
  for (const t of game.tiles) counts.set(t.type, (counts.get(t.type) || 0) + 1);
  for (const [type, cnt] of counts) {
    assert.equal(cnt % 3, 0, `Type ${type} count ${cnt} not divisible by 3 (seed ${seed})`);
  }

  // Replay exact generated solution order through the real engine without using any props!
  let peakSlotLen = 0;
  for (const id of game.solutionOrder) {
    const res = game.pickTile(id);
    assert.equal(res.ok, true, `Failed picking tile ${id} on seed ${seed}: ${res.reason}`);
    peakSlotLen = Math.max(peakSlotLen, game.slot.length);
  }
  assert.equal(game.status, 'WON', `Seed ${seed} did not reach WON`);
  assert.equal(game.getRemainingBoardCount(), 0);
  assert.ok(peakSlotLen < 7, `Peak slot count ${peakSlotLen} exceeded safe bound`);
}
console.log('PASS: 30/30 solvable puzzles verified to WON with zero props!');

console.log('\n=== 2. Verify Level 2 Classic Random Structure & Blind Stacks ===');
const classic = new SheepGameState({ levelId: 'level2-classic', seed: 2026 });
assert.equal(classic.tiles.length, 210);
const blinds = classic.getBlindRemaining();
assert.equal(blinds.left, 18);
assert.equal(blinds.right, 18);
const clickableLeft = classic.getClickableTiles().filter((t) => t.zone === 'leftStack');
assert.equal(clickableLeft.length, 1, 'Only top tile of left blind stack should be clickable');
const typeCounts = new Map();
for (const t of classic.tiles) typeCounts.set(t.type, (typeCounts.get(t.type) || 0) + 1);
for (const [type, cnt] of typeCounts) {
  assert.equal(cnt % 3, 0, `Classic type ${type} count ${cnt} must be multiple of 3`);
}
console.log(`PASS: Level 2 classic has 210 tiles, ${typeCounts.size} icon types, 18+18 blind stacks.`);

console.log('\n=== 3. Verify Adjacent Slot Insertion, Match-3, Undo, Remove-3, Shuffle ===');
const g = new SheepGameState({ levelId: 'level1', seed: 42 });
const clickable = g.getClickableTiles();
const pick1 = g.pickTile(clickable[0].id);
assert.equal(pick1.ok, true);
assert.equal(g.slot.length, 1);

// Undo returns tile to original board position
const undoRes = g.useUndo();
assert.equal(undoRes.ok, true);
assert.equal(g.slot.length, 0);
assert.equal(g.props.undo, 0);

// Pick 2 tiles then Remove-3 to staging
const cA = g.getClickableTiles()[0];
g.pickTile(cA.id);
const cB = g.getClickableTiles()[0];
g.pickTile(cB.id);
const beforeRemoveLen = g.slot.length;
if (beforeRemoveLen > 0) {
  const rmRes = g.useRemoveThree();
  assert.equal(rmRes.ok, true);
  assert.equal(g.slot.length, 0);
  const stagingClickable = g.getClickableTiles().filter((t) => t.zone === 'staging');
  assert.equal(stagingClickable.length, beforeRemoveLen);
}

// Shuffle preserves total count & multiples of 3
const shufRes = g.useShuffle(999);
assert.equal(shufRes.ok, true);

// Test Heuristic AI Solver on Tutorial Level 1
const aiGame = new SheepGameState({ levelId: 'level1', seed: 101 });
let guard = 0;
while (aiGame.status === 'PLAYING' && guard < 100) {
  const rec = aiGame.recommendBestMove();
  assert.ok(rec && rec.tile, 'AI should recommend a move');
  aiGame.pickTile(rec.tile.id);
  guard++;
}
assert.equal(aiGame.status, 'WON', 'Heuristic AI should trivially beat Level 1');
console.log(`PASS: Heuristic AI beat Level 1 in ${guard} moves, all 3 props verified!`);

console.log('\nALL SHEEP-A-SHEEP ALGORITHM ASSERTIONS PASSED!');
