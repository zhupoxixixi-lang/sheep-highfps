import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CONFIG = require('../dragon/src/config.js');
const { DragonGameState } = require('../dragon/src/simulation.js');

console.log('=== 1. Verify Pure Delta-Time Frame-Rate Invariance (30 / 60 / 120 / 144 / 240 Hz) ===');
const rates = [30, 60, 120, 144, 240];
const results = [];

for (const hz of rates) {
  const g = new DragonGameState({ modeId: 'fair', seed: 12345 });
  // Expand arena briefly so 3s dash won't clip the Lv.1 wall during pure kinematics benchmark
  g.worldSize = 4000;
  g.targetWorldSize = 4000;
  g.entities = [];
  g.spawnTimer = 9999;
  g.setDirectionVector(0.8, -0.6);
  g.useDash();

  const totalSec = 3.0;
  const steps = Math.round(totalSec * hz);
  const dt = totalSec / steps;
  for (let i = 0; i < steps; i++) {
    g.step(dt);
  }
  const dist = Math.hypot(g.player.x, g.player.y);
  results.push({ hz, dist, dashTimer: g.player.dashTimer, speed: g.player.speed });
}

const baseline = results[results.length - 1];
for (const r of results) {
  const errPct = (Math.abs(r.dist - baseline.dist) / baseline.dist) * 100;
  console.log(`  ${String(r.hz).padStart(3)}Hz: travel=${r.dist.toFixed(2)}px, finalSpeed=${r.speed.toFixed(2)}px/s, diff=${errPct.toFixed(3)}%`);
  assert.ok(errPct < 1.2, `Frame-rate drift too high at ${r.hz}Hz: ${errPct.toFixed(3)}%`);
  assert.equal(r.dashTimer, 0, `Dash timer should expire consistently at ${r.hz}Hz`);
}
console.log('PASS: Travel distance & velocity across 30/60/120/144/240Hz agree within < 1.2%!');

console.log('\n=== 2. Verify Dynamic Level-Scaled Expanding Pond Arena (Lv.1 1080 -> Lv.10 4800) ===');
const exp = new DragonGameState({ modeId: 'fair', seed: 777 });
assert.equal(exp.worldSize, 1080, 'Lv.1 pond must start cozy at 1080x1080');
assert.equal(exp.targetWorldSize, 1080);

// Evolve Lv.1 -> Lv.2 by eating 2 tadpoles
exp.ingestPrey(1, 0, 0);
exp.ingestPrey(1, 0, 0);
assert.equal(exp.player.level, 2);
assert.equal(exp.targetWorldSize, 1340, 'Lv.2 target pond size must expand to 1340');
const expandEvents = exp.drainEvents().filter((e) => e.type === 'arenaExpand');
assert.ok(expandEvents.length >= 1, 'Evolution must emit arenaExpand event');

// Step simulation 1 second and confirm worldSize smoothly expands & camera zooms out
const zoomBefore = exp.camera.zoom;
for (let i = 0; i < 60; i++) exp.step(1 / 60);
assert.ok(exp.worldSize > 1280 && exp.worldSize <= 1340, `Smooth arena expansion failed: ${exp.worldSize}`);
assert.ok(exp.camera.zoom < zoomBefore, 'Camera must smoothly zoom out as player evolves');

// Verify cascading lower-tier merge (3 Lv.1 -> 1 Lv.2 buddy) and full chain to Lv.10 Golden Dragon
exp.ingestPrey(1, 0, 0);
exp.ingestPrey(1, 0, 0);
const cascadeRes = exp.ingestPrey(1, 0, 0);
assert.equal(cascadeRes.cascaded, true);
assert.equal(exp.buddies[2], 1);

while (exp.player.level < 10) {
  exp.ingestPrey(exp.player.level, 0, 0);
}
assert.equal(exp.player.level, 10);
assert.equal(exp.targetWorldSize, 4800, 'Lv.10 Golden Dragon Lake must expand to 4800x4800');
assert.equal(exp.status, 'WON');
console.log('PASS: Dynamic pond expansion (1080->4800), camera pull-back, 3-to-1 cascade & Lv.10 win verified!');

console.log('\n=== 3. Verify Predator Collision Fairness (Shield, Downgrade, I-Frames, Lv.1 Lose) ===');
const col = new DragonGameState({ modeId: 'classic', seed: 999 });
col.setPlayerLevel(4);
col.player.invulnTimer = 0;
const fakeShark = { x: col.player.x + 10, y: col.player.y, level: 7 };

col.useShield();
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'shielded');
assert.equal(col.player.level, 4);
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'invulnerable');

col.player.invulnTimer = 0;
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'downgraded');
assert.equal(col.player.level, 3);

col.setPlayerLevel(1);
col.player.invulnTimer = 0;
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'lost');
assert.equal(col.status, 'LOST');
console.log('PASS: Shield, i-frames anti-double-hit, classic downgrade, and Lv.1 defeat verified!');

console.log('\n=== 4. Verify Fair Ecosystem Director & Potential-Field AI Auto-Pilot (10 seeds × 20s) ===');
const eco = new DragonGameState({ modeId: 'fair', seed: 2026 });
const safePredDist = eco.getSafeSpawnDistance(2);
let edible = 0;
for (const e of eco.entities) {
  if (e.level <= eco.player.level) edible++;
  if (e.level > eco.player.level) {
    const d = Math.hypot(e.x - eco.player.x, e.y - eco.player.y);
    assert.ok(d >= safePredDist * 0.99, `Predator spawned inside safe zone: ${d.toFixed(1)}`);
  }
}
assert.ok(edible / eco.entities.length >= 0.45);

let totalEaten = 0;
let evolvedSeeds = 0;
let maxArenaReached = 1080;
for (let s = 1; s <= 10; s++) {
  const ai = new DragonGameState({ modeId: 'fair', seed: s * 31337 });
  for (let frame = 0; frame < 60 * 20; frame++) {
    ai.step(1 / 60, { autoPlay: true });
    assert.ok(Number.isFinite(ai.player.x) && Number.isFinite(ai.player.y));
    if (ai.status !== 'PLAYING') break;
  }
  totalEaten += ai.eatenCount;
  if (ai.maxLevelReached >= 2) evolvedSeeds++;
  maxArenaReached = Math.max(maxArenaReached, ai.targetWorldSize);
}
assert.ok(totalEaten >= 40 && evolvedSeeds >= 8 && maxArenaReached > 1080);
console.log(`PASS: AI ate ${totalEaten} prey, evolved in ${evolvedSeeds}/10 runs, expanded pond up to ${maxArenaReached}m!`);

console.log('\nALL UPGRADED SUMMON-THE-DRAGON ASSERTIONS PASSED!');
