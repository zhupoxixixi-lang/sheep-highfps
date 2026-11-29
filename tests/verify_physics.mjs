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
// Obstacle overlapping ONLY the empty top-left corner of the runner's outer box (above tail, left of head)
const nearMissCactus = { x: 64, y: 147, width: 17, height: 14 };
const nearMissCheck = Physics.checkTwoPhaseCollision(
  tRexRect,
  CONFIG.TREX_COLLISION_BOXES.running,
  nearMissCactus,
  [{ x: 0, y: 0, width: 15, height: 12 }]
);
assert.equal(nearMissCheck.broadHit, true, 'Broad-phase AABB should detect outer overlap');
assert.equal(nearMissCheck.collided, false, 'Narrow-phase sub-box check should spare empty corner');

// Direct torso hit (small rock)
const directHitCactus = { x: 75, y: 165, width: 17, height: 35 };
const directHitCheck = Physics.checkTwoPhaseCollision(
  tRexRect,
  CONFIG.TREX_COLLISION_BOXES.running,
  directHitCactus,
  CONFIG.OBSTACLE_DEFS[0].collisionBoxes
);
assert.equal(directHitCheck.collided, true, 'Direct obstacle impact must collide');

console.log('\n=== 5. Hitbox Geometry Sanity (boxes inside outer boxes, same vertical gameplay envelope) ===');
// Sub-boxes are relative to the 1px-shrunk outer box, so box end + 1 must stay inside the sprite.
function assertBoxesInside(boxes, w, h, label, slack = 1) {
  for (const b of boxes) {
    assert.ok(b.x >= 0 && b.y >= 0, `${label}: box starts outside (${JSON.stringify(b)})`);
    assert.ok(b.x + b.width <= w - slack, `${label}: box exceeds width (${JSON.stringify(b)})`);
    assert.ok(b.y + b.height <= h - slack, `${label}: box exceeds height (${JSON.stringify(b)})`);
  }
}
const T = CONFIG.TREX_CONFIG;
assertBoxesInside(CONFIG.TREX_COLLISION_BOXES.running, T.width, T.height, 'runner');
assertBoxesInside(CONFIG.TREX_COLLISION_BOXES.ducking, T.widthDuck, T.height, 'ducking');
for (const def of CONFIG.OBSTACLE_DEFS) {
  assertBoxesInside(def.collisionBoxes, def.width, def.height, def.type);
  for (const size of [2, 3]) {
    if (def.multipleSpeed > 100) continue;
    assertBoxesInside(Physics.buildObstacleCollisionBoxes(def, size), def.width * size, def.height, `${def.type}x${size}`, 0);
  }
}
const runBottom = Math.max(...CONFIG.TREX_COLLISION_BOXES.running.map((b) => b.y + b.height));
assert.equal(runBottom, 43, 'Runner feet box must end at the ground (local 43)');
// Mid-altitude flyer must clear a ducking runner but hit a standing one; low flyer hits both.
const flyer = CONFIG.OBSTACLE_DEFS.find((d) => d.type === 'flyer');
const groundY = CONFIG.WORLD.groundY;
const runnerY = groundY - T.height;
function flyerHits(altIdx, ducking) {
  const rect = { x: 64, y: runnerY, width: ducking ? T.widthDuck : T.width, height: T.height };
  const boxes = ducking ? CONFIG.TREX_COLLISION_BOXES.ducking : CONFIG.TREX_COLLISION_BOXES.running;
  const fy = groundY - flyer.yOffsetsFromGround[altIdx];
  const ob = { x: 70, y: fy, width: flyer.width, height: flyer.height };
  return Physics.checkTwoPhaseCollision(rect, boxes, ob, flyer.collisionBoxes).collided;
}
assert.equal(flyerHits(0, false), true, 'Low flyer must hit a standing runner (jump required)');
assert.equal(flyerHits(0, true), true, 'Low flyer must hit a ducking runner (jump required)');
assert.equal(flyerHits(1, false), true, 'Mid flyer must hit a standing runner');
assert.equal(flyerHits(1, true), false, 'Mid flyer must clear a ducking runner');
assert.equal(flyerHits(2, false), false, 'High flyer must clear a standing runner');

console.log('\n=== 6. Runner State Machine (engine.js with a stub canvas) ===');
// Minimal browser stand-ins: engine.js skips window listeners and the rAF loop when absent.
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
});
const noop = () => {};
const ctxStub = new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : noop),
  set: (t, k, v) => { t[k] = v; return true; },
});
let backingWrites = 0;
function makeCanvas(width) {
  let w = 0;
  let h = 0;
  return {
    getContext: () => ctxStub,
    getBoundingClientRect: () => ({ width, height: 220, left: 0, top: 0 }),
    get width() { return w; },
    set width(v) { backingWrites++; w = v; },
    get height() { return h; },
    set height(v) { backingWrites++; h = v; },
  };
}
require('../dino/src/sprites.js');
require('../dino/src/audio.js');
const Runner = require('../dino/src/engine.js');

let fakeNow = 1000;
function newRunner() {
  const r = new Runner(makeCanvas(900), {});
  r.now = () => fakeNow;
  return r;
}
function runFrames(r, n, dtMs = 1000 / 60) {
  for (let i = 0; i < n; i++) r.stepSimulation(dtMs);
}

// L17: start speed above top speed is clamped; speed never exceeds the top speed.
{
  const r = newRunner();
  r.updateSettings({ baseSpeed: 12, maxSpeed: 9, godMode: true });
  assert.ok(r.settings.maxSpeed >= r.settings.baseSpeed, 'maxSpeed must be clamped to >= baseSpeed');
  r.triggerJumpPress();
  runFrames(r, 600);
  assert.ok(r.currentSpeed <= r.settings.maxSpeed + 1e-9, `speed ${r.currentSpeed} exceeded max ${r.settings.maxSpeed}`);
  console.log('L17 ok: base 12 / max 9 -> max', r.settings.maxSpeed, ', speed', r.currentSpeed.toFixed(2));
}

// L8: a run that used invincibility never records a high score; a clean run does.
{
  const r = newRunner();
  r.triggerJumpPress(); // start
  r.updateSettings({ godMode: true });
  r.distanceRan = 40000; // 1000 pts
  r.updateSettings({ godMode: false });
  r.handleGameOver();
  assert.equal(r.highestScore, 0, 'Practice (god mode) run must not set the high score');
  assert.equal(r.lastRunAssisted, true);

  fakeNow += 5000;
  r.triggerJumpPress(); // restart (cooldown elapsed)
  assert.equal(r.status, 'PLAYING');
  assert.equal(r.runAssisted, false, 'Fresh run with default settings is not assisted');
  r.distanceRan = 4000; // 100 pts
  r.handleGameOver();
  assert.equal(r.highestScore, 100, 'Clean run must record the high score');

  for (const patch of [{ slowMode: true }, { gravity: 0.3 }, { legacyBugMode: true }]) {
    const r2 = newRunner();
    r2.updateSettings(patch);
    r2.triggerJumpPress();
    r2.distanceRan = 80000;
    r2.handleGameOver();
    assert.equal(r2.highestScore, 100, `Assisted run ${JSON.stringify(patch)} must not raise the high score`);
  }
  console.log('L8 ok: practice runs keep HI at', r.highestScore);
}

// L6: jump presses right after a crash do not restart; after the cooldown they do; R restarts at once.
{
  const r = newRunner();
  r.triggerJumpPress();
  r.handleGameOver();
  fakeNow += 100;
  r.triggerJumpPress();
  assert.equal(r.status, 'CRASHED', 'Jump within the cooldown must not restart');
  r.handleCanvasClick(450, 100);
  assert.equal(r.status, 'CRASHED', 'Canvas tap within the cooldown must not restart');
  fakeNow += CONFIG.RESTART_COOLDOWN_MS;
  r.triggerJumpPress();
  assert.equal(r.status, 'PLAYING', 'Jump after the cooldown restarts');
  r.handleGameOver();
  r.restart();
  assert.equal(r.status, 'PLAYING', 'Explicit restart (R / Enter) ignores the cooldown');
  console.log('L6 ok: cooldown', CONFIG.RESTART_COOLDOWN_MS, 'ms');
}

// L5: tapping the HI area while running jumps and never clears the high score.
{
  const r = newRunner();
  r.saveHighScore(500);
  r.triggerJumpPress();
  runFrames(r, 120); // land the opening jump
  r.hiBounds = { x: 600, y: 8, width: 120, height: 30 };
  r.handleCanvasClick(650, 20);
  assert.equal(r.trex.jumping, true, 'Tap on HI while running must jump');
  r.handleCanvasClick(650, 20);
  assert.equal(r.highestScore, 500, 'Tap on HI while running must not reset the high score');
  console.log('L5 ok: HI stays', r.highestScore);
}

// L7: losing focus while ducking releases the duck so the next jump works.
{
  const r = newRunner();
  r.triggerJumpPress();
  runFrames(r, 120);
  r.triggerDuckPress();
  assert.equal(r.trex.ducking, true);
  r._onBlur();
  assert.equal(r.status, 'PAUSED', 'Blur pauses the run');
  assert.equal(r.trex.ducking, false, 'Blur releases a held duck');
  r.triggerJumpPress(); // resume
  r.triggerJumpPress(); // jump
  assert.equal(r.trex.jumping, true, 'Runner can jump after returning');
  console.log('L7 ok');
}

// L19: repeated resize with unchanged DPR / size does not reallocate the backing store.
{
  const r = newRunner();
  const before = backingWrites;
  r._onResize();
  r._onResize();
  assert.equal(backingWrites, before, 'Resize without changes must not touch canvas.width/height');
  console.log('L19 ok');
}

// S3: a run paused by the settings drawer resumes after the 3-2-1 countdown; P cancels it.
{
  const r = newRunner();
  r.triggerJumpPress();
  runFrames(r, 60);
  r.setPaused(true);
  r.resumeWithCountdown();
  runFrames(r, Math.floor(CONFIG.RESUME_COUNTDOWN_MS / (1000 / 60)) - 2);
  assert.equal(r.status, 'PAUSED', 'Still counting down');
  runFrames(r, 4);
  assert.equal(r.status, 'PLAYING', 'Countdown ends in PLAYING');
  r.setPaused(true);
  r.resumeWithCountdown();
  r.togglePause(); // P during the countdown keeps the game paused
  runFrames(r, 120);
  assert.equal(r.status, 'PAUSED', 'P cancels the countdown');
  r.resumeWithCountdown();
  r._onBlur();
  runFrames(r, 120);
  assert.equal(r.status, 'PAUSED', 'Blur cancels the countdown');
  console.log('S3 ok: resume countdown', CONFIG.RESUME_COUNTDOWN_MS, 'ms');
}

// S14: the narrower phone world keeps its own high score.
{
  const wide = newRunner();
  const narrow = new Runner(makeCanvas(375), {}, { worldWidth: CONFIG.WORLD.mobileWidth });
  assert.notEqual(narrow.highScoreKey, wide.highScoreKey, 'Phone world uses a separate high score key');
  assert.equal(wide.highScoreKey, CONFIG.HIGH_SCORE_STORAGE_KEY, 'Desktop key unchanged');
  console.log('S14 ok: keys', wide.highScoreKey, '/', narrow.highScoreKey);
}

console.log('\nALL PHYSICS, COLLISION & STATE ASSERTIONS PASSED!');
