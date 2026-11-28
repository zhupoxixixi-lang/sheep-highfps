import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CONFIG = require('../dino/src/config.js');
const Physics = require('../dino/src/physics.js');

function simulateRun({ hz, durationSec, legacyBugMode }) {
  const dtMs = 1000 / hz;
  const totalSteps = Math.round(durationSec * hz);
  let speed = CONFIG.NORMAL_MODE.speed;
  let distance = 0;
  let nightOpacity = 0;

  for (let i = 0; i < totalSteps; i++) {
    const { dtFrames } = Physics.normalizeDelta(dtMs);
    distance += Physics.stepHorizontalDisplacement(speed, dtFrames, legacyBugMode);
    speed = Physics.stepSpeed(
      speed,
      CONFIG.NORMAL_MODE.maxSpeed,
      CONFIG.NORMAL_MODE.acceleration,
      dtFrames,
      legacyBugMode
    );
    nightOpacity = Physics.stepNightOpacity(
      nightOpacity,
      true,
      CONFIG.NIGHT_CONFIG.fadeSpeedPerFrame60,
      dtFrames,
      legacyBugMode
    );
  }
  return { hz, speed, distance, nightOpacity };
}

function simulateJump({ hz, legacyBugMode }) {
  const dtMs = 1000 / hz;
  const groundYPos = 147;
  let state = {
    yPos: groundYPos,
    velocity: CONFIG.TREX_CONFIG.initialJumpVelocity - 0.6,
    gravity: CONFIG.TREX_CONFIG.gravity,
    groundYPos,
    minJumpY: groundYPos - CONFIG.TREX_CONFIG.minJumpHeight,
    maxJumpY: groundYPos - CONFIG.TREX_CONFIG.maxJumpHeight,
    speedDrop: false,
    speedDropCoefficient: CONFIG.TREX_CONFIG.speedDropCoefficient,
    dropVelocity: CONFIG.TREX_CONFIG.dropVelocity,
    reachedMinHeight: false,
  };

  let minY = groundYPos;
  let elapsedMs = 0;
  for (let i = 0; i < hz * 3; i++) {
    const { dtFrames } = Physics.normalizeDelta(dtMs);
    const next = Physics.stepJump(state, dtFrames, legacyBugMode);
    state = { ...state, ...next };
    elapsedMs += dtMs;
    if (state.yPos < minY) minY = state.yPos;
    if (next.landed) break;
  }
  return { hz, peakHeight: groundYPos - minY, airTimeMs: elapsedMs };
}

console.log('=== 1. True Delta-Time Invariance Test (10s run across 30/60/120/144/240Hz) ===');
const rates = [30, 60, 120, 144, 240];
const trueRuns = rates.map((hz) => simulateRun({ hz, durationSec: 10, legacyBugMode: false }));
console.table(trueRuns.map((r) => ({
  Hz: r.hz,
  SpeedAfter10s: Number(r.speed.toFixed(4)),
  DistancePx: Number(r.distance.toFixed(2)),
})));

const refRun = trueRuns.find((r) => r.hz === 60);
for (const r of trueRuns) {
  const speedErr = Math.abs(r.speed - refRun.speed) / refRun.speed;
  const distErr = Math.abs(r.distance - refRun.distance) / refRun.distance;
  assert.ok(speedErr < 0.0005, `Speed drift too high at ${r.hz}Hz: ${speedErr}`);
  assert.ok(distErr < 0.002, `Distance drift too high at ${r.hz}Hz: ${distErr}`);
}

console.log('\n=== 2. Chrome Legacy Bug Reproduction (60Hz vs 144Hz over 10s) ===');
const leg60 = simulateRun({ hz: 60, durationSec: 10, legacyBugMode: true });
const leg144 = simulateRun({ hz: 144, durationSec: 10, legacyBugMode: true });
console.table([
  { Mode: 'Chrome Bug 60Hz', SpeedDelta: Number((leg60.speed - 6).toFixed(3)), DistancePx: leg60.distance },
  { Mode: 'Chrome Bug 144Hz', SpeedDelta: Number((leg144.speed - 6).toFixed(3)), DistancePx: leg144.distance },
]);
assert.ok(
  (leg144.speed - 6) / (leg60.speed - 6) > 2.35,
  'Legacy bug mode should accelerate ~2.4x faster at 144Hz'
);
assert.ok(
  leg144.distance < leg60.distance * 0.9,
  'Legacy Math.floor quantization should noticeably lose horizontal distance at 144Hz'
);

console.log('\n=== 3. Jump Arc Invariance Test (30/60/120/144/240Hz) ===');
const trueJumps = rates.map((hz) => simulateJump({ hz, legacyBugMode: false }));
console.table(trueJumps.map((j) => ({
  Hz: j.hz,
  PeakHeightPx: Number(j.peakHeight.toFixed(3)),
  AirTimeMs: Number(j.airTimeMs.toFixed(1)),
})));
const refJump = trueJumps.find((j) => j.hz === 60);
for (const j of trueJumps) {
  assert.ok(
    Math.abs(j.peakHeight - refJump.peakHeight) < 0.5,
    `Jump peak diverged at ${j.hz}Hz: ${j.peakHeight} vs ${refJump.peakHeight}`
  );
}

console.log('\n=== 4. Two-Phase Collision Fairness Test ===');
const tRexRect = { x: 64, y: 147, width: 44, height: 47 };
// Cactus overlapping ONLY the empty top-left corner of T-Rex's outer box (above tail, left of head)
const nearMissCactus = { x: 64, y: 147, width: 17, height: 14 };
const nearMissCheck = Physics.checkTwoPhaseCollision(
  tRexRect,
  CONFIG.TREX_COLLISION_BOXES.running,
  nearMissCactus,
  [{ x: 0, y: 0, width: 15, height: 12 }]
);
assert.equal(nearMissCheck.broadHit, true, 'Broad-phase AABB should detect outer overlap');
assert.equal(nearMissCheck.collided, false, 'Narrow-phase 6-box check should spare empty corner');

// Direct torso hit
const directHitCactus = { x: 75, y: 165, width: 17, height: 35 };
const directHitCheck = Physics.checkTwoPhaseCollision(
  tRexRect,
  CONFIG.TREX_COLLISION_BOXES.running,
  directHitCactus,
  CONFIG.OBSTACLE_DEFS[0].collisionBoxes
);
assert.equal(directHitCheck.collided, true, 'Direct cactus impact must collide');

console.log('\nALL PHYSICS & COLLISION ASSERTIONS PASSED!');
