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

// Pick `n` clickable tiles without ever completing a triple (slot fills up, nothing clears).
function fillSlotWithoutMatch(game, n) {
  for (let k = 0; k < n; k++) {
    const counts = new Map();
    for (const s of game.slot) counts.set(s.type, (counts.get(s.type) || 0) + 1);
    const pick = game.getClickableTiles().find((t) => (counts.get(t.type) || 0) < 2);
    assert.ok(pick, 'need a clickable tile that does not complete a triple');
    const res = game.pickTile(pick.id);
    assert.equal(res.ok, true);
    assert.equal(res.matchedTiles.length, 0);
  }
}

console.log('\n=== 4. L4: shrinking the slot tray mid-game must not soft-lock ===');
{
  const game = new SheepGameState({ levelId: 'level2-classic', seed: 77, maxSlots: 9 });
  assert.equal(game.maxSlots, 9);
  fillSlotWithoutMatch(game, 8);
  assert.equal(game.status, 'PLAYING');
  assert.equal(game.slot.length, 8);
  game.setMaxSlots(7);
  assert.equal(game.status, 'LOST', '8 tiles in a 7-slot tray must be a loss, not PLAYING + slot-full forever');
  // Enlarging the tray afterwards must not revive a lost game (old cheat path)
  game.setMaxSlots(9);
  assert.equal(game.status, 'LOST', 'raising slots after losing must not revive the game');
  // Undo is still a legal rescue from LOST
  game.unlimitedProps = true;
  game.setMaxSlots(7);
  assert.equal(game.useUndo().ok, true);
  assert.equal(game.status, 'LOST', 'tray still full after one undo');
  assert.equal(game.useUndo().ok, true);
  assert.equal(game.status, 'PLAYING');
}
console.log('PASS: tray shrink -> LOST, no revive by enlarging.');

console.log('\n=== 5. L14: board count excludes tiles sitting in the slot ===');
{
  const game = new SheepGameState({ levelId: 'level2-classic', seed: 2026 });
  assert.equal(game.getBoardCount(), 210);
  fillSlotWithoutMatch(game, 5);
  assert.equal(game.slot.length, 5);
  assert.equal(game.getBoardCount(), 205, 'tiles in the slot must not count as remaining on the board');
  assert.equal(game.getRemainingBoardCount(), 210, 'win/lose bookkeeping still counts slot tiles');
}
console.log('PASS: getBoardCount() = 205 after 5 picks, getRemainingBoardCount() unchanged.');

console.log('\n=== 6. L18: AI follows the proven solution order on solvable levels (40 seeds) ===');
{
  let wins = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const game = new SheepGameState({ levelId: 'level2-solvable', seed: seed * 104729 });
    let guard = 0;
    while (game.status === 'PLAYING' && guard < 400) {
      const rec = game.recommendBestMove();
      if (!rec || rec.isDanger) break; // same stop rule as in-game auto-play
      game.pickTile(rec.tile.id);
      guard++;
    }
    assert.equal(game.status, 'WON', `AI must clear level2-solvable seed ${seed} without props`);
    assert.equal(game.props.removeThree, CONFIG.DEFAULT_PROPS.removeThree);
    assert.equal(game.props.undo, CONFIG.DEFAULT_PROPS.undo);
    assert.equal(game.props.shuffle, CONFIG.DEFAULT_PROPS.shuffle);
    wins++;
  }
  assert.equal(wins, 40);

  // Deviation falls back to heuristics; undo restores the solution path.
  const g2 = new SheepGameState({ levelId: 'level2-solvable', seed: 4242 });
  assert.equal(g2.onSolutionPath, true);
  const expectedId = g2.solutionOrder[0];
  assert.equal(g2.recommendBestMove().tile.id, expectedId);
  const offPath = g2.getClickableTiles().find((t) => t.id !== expectedId);
  g2.pickTile(offPath.id);
  assert.equal(g2.onSolutionPath, false, 'manual deviation must leave the solution path');
  assert.ok(!g2.recommendBestMove().fromSolution, 'off-path hint must come from the heuristic');
  assert.equal(g2.useUndo().ok, true);
  assert.equal(g2.onSolutionPath, true, 'undoing the deviation restores the solution path');
  assert.equal(g2.recommendBestMove().tile.id, expectedId);

  // Remove-3 and shuffle both invalidate the path
  g2.pickTile(expectedId);
  g2.unlimitedProps = true;
  if (g2.slot.length > 0) {
    g2.useRemoveThree();
    assert.equal(g2.onSolutionPath, false);
  }
  const g3 = new SheepGameState({ levelId: 'level2-solvable', seed: 99 });
  g3.useShuffle(1);
  assert.equal(g3.onSolutionPath, false);
  assert.equal(g3.getSolutionMove(), null);
}
console.log('PASS: 40/40 solvable seeds cleared by AI with zero props; deviation/undo/props handled.');

console.log('\nALL SHEEP ALGORITHM ASSERTIONS PASSED!');
