import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CONFIG = require('../dragon/src/config.js');
const { DragonGameState } = require('../dragon/src/simulation.js');

console.log('=== 1. 帧率无关性（30 / 60 / 120 / 144 / 240 Hz） ===');
const rates = [30, 60, 120, 144, 240];
const results = [];

for (const hz of rates) {
  const g = new DragonGameState({ modeId: 'fair', seed: 12345 });
  // 先把荷塘放大，避免 3 秒冲刺撞到 Lv.1 池壁
  g.worldSize = 4000;
  g.targetWorldSize = 4000;
  g.entities = [];
  g.spawnTimer = 9999;
  g.setDirectionVector(0.8, -0.6);
  assert.equal(g.useDash(), true);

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
console.log('PASS: 各刷新率下位移与速度误差 < 1.2%');

console.log('\n=== 2. 进化节奏与荷塘扩张（L2：所需同阶数随等级递增，低阶猎物不再上调） ===');
const exp = new DragonGameState({ modeId: 'fair', seed: 777 });
assert.equal(exp.worldSize, 1080, 'Lv.1 荷塘应为 1080');
assert.equal(exp.targetWorldSize, 1080);

// 标准模式：need(L) = 3 + floor((L-1)/2) → 3,3,4,4,5,5,6,6,7（含自己）
const expectedNeed = [3, 3, 4, 4, 5, 5, 6, 6, 7];
for (let lv = 1; lv <= 9; lv++) {
  assert.equal(exp.getEvolveNeed(lv), expectedNeed[lv - 1], `fair Lv.${lv} 进化所需同阶数`);
}

// 旧规则吃 2 只就进化；新规则 Lv.1 需要 3（自己 + 2 只同阶），所以 1 只不够、2 只刚好
exp.ingestPrey(1, 0, 0);
assert.equal(exp.player.level, 1, '吃 1 只蝌蚪不应进化');
assert.equal(exp.getTierProgress().sameCount, 2);
assert.equal(exp.getTierProgress().needed, 3);
exp.ingestPrey(1, 0, 0);
assert.equal(exp.player.level, 2, '吃 2 只蝌蚪（3 合 1）进化到 Lv.2');
assert.equal(exp.targetWorldSize, 1340, 'Lv.2 荷塘应扩到 1340');
assert.ok(exp.drainEvents().some((e) => e.type === 'arenaExpand'), '进化应发出 arenaExpand 事件');

const zoomBefore = exp.camera.zoom;
for (let i = 0; i < 60; i++) exp.step(1 / 60);
assert.ok(exp.worldSize > 1280 && exp.worldSize <= 1340, `荷塘平滑扩张失败: ${exp.worldSize}`);
assert.ok(exp.camera.zoom < zoomBefore, '进化后镜头应拉远');

// 低一阶随从合成：标准模式 4 只 Lv.1 → 1 只 Lv.2 随从；Lv.2 需要 2 只同阶随从，所以此时还不进化
exp.entities = [];
exp.spawnTimer = 9999;
for (let i = 0; i < 3; i++) assert.equal(exp.ingestPrey(1, 0, 0).cascaded, false);
const cascadeRes = exp.ingestPrey(1, 0, 0);
assert.equal(cascadeRes.cascaded, true, '第 4 只 Lv.1 应合成随从');
assert.equal(cascadeRes.evolved, false);
assert.equal(exp.buddies[2], 1);
assert.equal(exp.player.level, 2);

// 比自己低 3 阶及以上的猎物只加分，不计随从（旧规则会被上调成 L-2 阶随从）
const low = new DragonGameState({ modeId: 'fair', seed: 4242 });
for (let lv = 1; lv < 5; lv++) {
  while (low.player.level === lv) low.ingestPrey(lv, 0, 0);
}
assert.equal(low.player.level, 5);
const scoreBefore = low.score;
const buddySnapshot = JSON.stringify(low.buddies);
low.ingestPrey(1, 0, 0);
low.ingestPrey(2, 0, 0);
assert.ok(low.score > scoreBefore, '低阶猎物仍然加分');
assert.equal(JSON.stringify(low.buddies), buddySnapshot, 'Lv.1/Lv.2 猎物不应计入 Lv.5 的随从');

// 只吃同阶，从 Lv.1 到 Lv.10 正好需要 sum(need-1) = 34 只（旧规则 9×2 = 18 只）
const chain = new DragonGameState({ modeId: 'fair', seed: 99 });
let chainEats = 0;
while (chain.player.level < 10) {
  chain.ingestPrey(chain.player.level, 0, 0);
  chainEats++;
  assert.ok(chainEats < 100);
}
assert.equal(chainEats, expectedNeed.reduce((a, n) => a + n - 1, 0));
assert.equal(chain.targetWorldSize, 4800, 'Lv.10 荷塘应扩到 4800');
assert.equal(chain.status, 'WON');
console.log(`PASS: 进化门槛递增（Lv.1→10 只吃同阶需 ${chainEats} 只）、4 合 1 随从、低阶只加分、荷塘 1080→4800`);

console.log('\n=== 3. 天敌碰撞（护盾、无敌帧、降级、Lv.1 失败）与 L11 降级进度 ===');
const col = new DragonGameState({ modeId: 'classic', seed: 999 });
col.setPlayerLevel(4);
col.elapsedSec = 60; // 跳过开局护身（第 4b 节单独验证）
col.player.invulnTimer = 0;
const fakeShark = { x: col.player.x + 10, y: col.player.y, level: 7 };

col.skills.shield = 1; // 经典模式开局没有护盾，这里手动给一次
assert.equal(col.useShield(), true);
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'shielded');
assert.equal(col.player.level, 4);
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'invulnerable');

// L11：Lv.4 且已有 2 只 Lv.3 随从时受击 → 降到 Lv.3，HUD 不能显示“已满”，也不能吃一只就回升
col.buddies[3] = 2;
col.player.invulnTimer = 0;
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'downgraded');
assert.equal(col.player.level, 3);
const tp = col.getTierProgress();
assert.ok(tp.sameCount < tp.needed, `降级后进度应未满: ${tp.sameCount}/${tp.needed}`);
assert.equal(col.buddies[3], 0, '降级后新等级的同阶进度清零');
col.ingestPrey(3, 0, 0);
assert.equal(col.player.level, 3, '降级后吃一只同阶不应立刻回升');

col.setPlayerLevel(1);
col.player.invulnTimer = 0;
assert.equal(col.handlePredatorHit(fakeShark).outcome, 'lost');
assert.equal(col.status, 'LOST');
console.log('PASS: 护盾、无敌帧、降级、Lv.1 失败；降级后进度与等级一致');

console.log('\n=== 4. 冲刺冷却（L3）与直跳形态（L12） ===');
const dash = new DragonGameState({ modeId: 'fair', seed: 5 });
dash.entities = [];
dash.spawnTimer = 9999;
dash.skills.dash = 5;
assert.equal(dash.useDash(), true);
assert.equal(dash.useDash(), false, '冲刺后立刻再按应无效');
for (let i = 0; i < 60 * 3; i++) {
  dash.useDash(); // 模拟按住空格每帧都调用
  dash.step(1 / 60);
}
assert.equal(dash.skills.dash, 4, '按住 3 秒只应消耗 1 次冲刺');
for (let i = 0; i < 60 * 2.6; i++) dash.step(1 / 60);
assert.equal(dash.useDash(), true, `冷却 ${CONFIG.PHYSICS.DASH_COOLDOWN}s 后可再次冲刺`);

const inf = new DragonGameState({ modeId: 'fair', seed: 6, unlimitedSkills: true });
inf.entities = [];
inf.spawnTimer = 9999;
let infDashes = 0;
for (let i = 0; i < 60 * 10; i++) {
  if (inf.useDash()) infDashes++;
  inf.step(1 / 60);
}
assert.ok(infDashes <= 2, `无限技能也要遵守冷却：10 秒内冲刺 ${infDashes} 次`);

const jump = new DragonGameState({ modeId: 'fair', seed: 7 });
jump.setPlayerLevel(10);
assert.equal(jump.status, 'PLAYING', '直跳到 Lv.10 不应判定胜利');
assert.equal(jump.practiceRun, true);
jump.setPlayerLevel(3);
assert.equal(jump.status, 'PLAYING');
assert.equal(jump.player.level, 3);
// 正常通关后再直跳回低阶，也应恢复游戏而不是卡在胜利画面
const won = new DragonGameState({ modeId: 'fair', seed: 8 });
while (won.player.level < 10) won.ingestPrey(won.player.level, 0, 0);
assert.equal(won.status, 'WON');
won.setPlayerLevel(3);
assert.equal(won.status, 'PLAYING', '胜利后直跳到低阶应恢复为 PLAYING');
console.log(`PASS: 冲刺冷却生效（无限技能 10 秒内 ${infDashes} 次），直跳不触发胜利且不会卡在胜利画面`);

console.log('\n=== 4b. 开局宽限（R1）：开局护身、Lv.1 不被追、开局死亡率不高于 HEAD ===');
const guard = new DragonGameState({ modeId: 'fair', seed: 11 });
guard.player.invulnTimer = 0;
const fakeFrog = { x: guard.player.x + 5, y: guard.player.y, level: 3 };
assert.equal(guard.isOpeningGuardActive(), true);
assert.equal(guard.handlePredatorHit(fakeFrog).outcome, 'guarded', '标准模式开局 12 秒内第一次被碰只弹开');
guard.player.invulnTimer = 0;
assert.equal(guard.handlePredatorHit(fakeFrog).outcome, 'lost', '护身只有一次');
const lateGuard = new DragonGameState({ modeId: 'fair', seed: 12 });
lateGuard.elapsedSec = 12.5;
assert.equal(lateGuard.isOpeningGuardActive(), false, '护身只在开局有效');

// Lv.1 时天敌不追（朝向不被拉向玩家）；Lv.2 起才按 chase × 20 rad/s 转向
function chaseProbe(level) {
  const g = new DragonGameState({ modeId: 'classic', seed: 13 });
  if (level > 1) g.setPlayerLevel(level);
  g.elapsedSec = 30;
  g.eatenCount = 5;
  g.spawnTimer = 9999;
  g.player.invulnTimer = 0;
  g.player.shieldTimer = 0;
  g.entities = [{ id: 1, level: level + 2, x: 160, y: 0, vx: 0, vy: 0, angle: Math.PI / 2, speed: 60, radius: 25, turnRate: 0, wanderTimer: 99, swimPhase: 0, spawnAlpha: 1 }];
  g.step(1 / 60);
  return g.entities[0] ? g.entities[0].angle : NaN;
}
assert.ok(Math.abs(chaseProbe(1) - Math.PI / 2) < 1e-9, 'Lv.1 玩家不应被追击');
const turned = Math.PI / 2 - chaseProbe(3);
const expectTurn = (Math.PI / 2) * (1 - Math.exp(-CONFIG.MODE_PRESETS.classic.predatorChase * 20 / 60));
assert.ok(Math.abs(Math.abs(turned) - Math.abs(expectTurn)) < 0.02, `追击转向应与强度成正比: ${turned.toFixed(4)} vs ${expectTurn.toFixed(4)}`);

// 开局死亡率（与复审报告探针同口径：40 个种子 seed = s*1013+7，60 Hz）。
// “不动”= 开局后一直不操作；“晚 N 秒开始”= 前 N 秒不动、之后径直去吃最近的猎物（不躲天敌）。
// 上限取 HEAD（816dacd）实测值：不高于改动前的水平。
// 实际页面还有“等待开始”状态：首次输入前不推进模拟，这里测的是开始之后又发呆的情况。
function naiveSeek(g) {
  const p = g.player;
  let best = null;
  let bd = Infinity;
  for (const e of g.entities) {
    if (e.level > p.level) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  if (best) g.setTargetPoint(best.x, best.y);
}
function earlyDeaths(modeId, delay, until) {
  let dead = 0;
  for (let s = 1; s <= 40; s++) {
    const g = new DragonGameState({ modeId, seed: s * 1013 + 7 });
    while (g.status === 'PLAYING' && g.elapsedSec < until) {
      if (delay !== null && g.elapsedSec >= delay) naiveSeek(g);
      g.step(1 / 60);
    }
    if (g.status === 'LOST') dead++;
  }
  return dead;
}
const HEAD_EARLY = {
  chill: { idle10: 2, late5: 2, late8: 2 },
  fair: { idle10: 6, late5: 2, late8: 5 },
  classic: { idle10: 10, late5: 8, late8: 9 },
};
for (const m of ['chill', 'fair', 'classic']) {
  const idle10 = earlyDeaths(m, null, 10);
  const late5 = earlyDeaths(m, 5, 10);
  const late8 = earlyDeaths(m, 8, 13);
  const h = HEAD_EARLY[m];
  console.log(`  ${m.padEnd(7)} 不动 10s 内死亡 ${idle10}/40（HEAD ${h.idle10}）· 晚 5s 开始 ${late5}/40（HEAD ${h.late5}）· 晚 8s 开始 ${late8}/40（HEAD ${h.late8}）`);
  assert.ok(idle10 <= h.idle10, `${m} 不动玩家开局死亡率高于 HEAD: ${idle10}/40`);
  assert.ok(late5 <= h.late5, `${m} 晚 5 秒开始的玩家死亡率高于 HEAD: ${late5}/40`);
  assert.ok(late8 <= h.late8, `${m} 晚 8 秒开始的玩家死亡率高于 HEAD: ${late8}/40`);
}
console.log('PASS: 开局护身一次有效、Lv.1 不被追、追击转向成比例，三种模式开局死亡率均不高于 HEAD');

console.log('\n=== 5. 公平导演安全刷怪 + AI 代打难度梯度（3 种模式 × 24 个种子，最长 600 秒） ===');
const eco = new DragonGameState({ modeId: 'fair', seed: 2026 });
const safePredDist = eco.getSafeSpawnDistance(2);
let edible = 0;
for (const e of eco.entities) {
  if (e.level <= eco.player.level) edible++;
  if (e.level > eco.player.level) {
    const d = Math.hypot(e.x - eco.player.x, e.y - eco.player.y);
    assert.ok(d >= safePredDist * 0.99, `天敌刷在安全圈内: ${d.toFixed(1)}`);
  }
}
assert.ok(edible / eco.entities.length >= 0.45);

function runAi(modeId, seeds, maxSec) {
  const out = [];
  for (let s = 1; s <= seeds; s++) {
    const g = new DragonGameState({ modeId, seed: s * 7919 });
    let dashUses = 0;
    while (g.status === 'PLAYING' && g.elapsedSec < maxSec) {
      g.step(1 / 30, { autoPlay: true });
      for (const ev of g.drainEvents()) if (ev.type === 'skill' && ev.skill === 'dash') dashUses++;
      assert.ok(Number.isFinite(g.player.x) && Number.isFinite(g.player.y));
    }
    out.push({ status: g.status, sec: g.elapsedSec, maxLevel: g.maxLevelReached, dashUses });
  }
  const wins = out.filter((r) => r.status === 'WON').map((r) => r.sec).sort((a, b) => a - b);
  return {
    out,
    wins: wins.length,
    losses: out.filter((r) => r.status === 'LOST').length,
    unfinished: out.filter((r) => r.status !== 'WON').length, // 失败 + 10 分钟未到 Lv.10
    fastest: wins[0] ?? Infinity,
    median: wins.length ? wins[Math.floor(wins.length / 2)] : Infinity,
  };
}

const SEEDS = 24; // 复审：12 个种子时经典断言余量只有 1 局，加到 24 让结果更稳
const stats = {};
for (const m of ['chill', 'fair', 'classic']) {
  stats[m] = runAi(m, SEEDS, 600);
  const st = stats[m];
  console.log(
    `  ${m.padEnd(7)} 通关 ${st.wins}/${SEEDS}，失败 ${st.losses}，未完成 ${st.unfinished}，最快 ${st.fastest.toFixed(0)}s，中位 ${st.median.toFixed(0)}s | ` +
      st.out.map((r) => `${r.status[0]}${r.sec.toFixed(0)}/L${r.maxLevel}`).join(' ')
  );
  for (const r of st.out) {
    // AI 走同一个 useDash 入口，冷却 5.5 秒：冲刺次数不可能超过 时长/5.5 + 1
    assert.ok(r.dashUses <= r.sec / CONFIG.PHYSICS.DASH_COOLDOWN + 1, `${m} AI 冲刺次数超过冷却上限`);
  }
}

// 期望值依据（改动前 AI 实测：三种模式 8/8 全通关，用时 20–54 秒，几乎无差别）：
// - 新手：AI 基本都能通关（≥ 23/24），但最快一局也要 45 秒以上（不会 20 秒满级），中位 55–120 秒；
// - 标准：中位 2–4.5 分钟（审查报告目标 2.5–4 分钟，AI 比真人快，下限放到 120 秒），通关率 ≥ 20/24；
// - 经典：明显更难——未完成（被吃或 10 分钟没到 Lv.10）≥ 6 局，通关局数比标准少 4 局以上，
//   通关局的中位用时至少是标准的 1.5 倍；
// - 梯度：标准中位用时至少是新手的 1.6 倍。
// 当前实测：新手 24/24 中位 77s；标准 24/24 中位 136s；经典 16/24（未完成 8）中位 349s。
// 种子固定、结果确定；改动参数或随机数消耗顺序后需要重新标定这些阈值。
assert.ok(stats.chill.wins >= SEEDS - 1, `新手模式 AI 通关率过低: ${stats.chill.wins}/${SEEDS}`);
assert.ok(stats.chill.fastest >= 45, `新手模式进化过快: 最快 ${stats.chill.fastest.toFixed(0)}s`);
assert.ok(stats.chill.median >= 55 && stats.chill.median <= 120, `新手中位用时不在 55–120s: ${stats.chill.median.toFixed(0)}s`);
assert.ok(stats.fair.wins >= 20, `标准模式 AI 通关率过低: ${stats.fair.wins}/${SEEDS}`);
assert.ok(stats.fair.median >= 120 && stats.fair.median <= 270, `标准中位用时不在 120–270s: ${stats.fair.median.toFixed(0)}s`);
assert.ok(stats.fair.median >= stats.chill.median * 1.6, '标准与新手的用时梯度不明显');
assert.ok(stats.classic.unfinished >= 6, `经典模式未完成局过少: ${stats.classic.unfinished}`);
assert.ok(stats.classic.wins <= stats.fair.wins - 4, '经典与标准的通关率梯度不明显');
assert.ok(stats.classic.median >= stats.fair.median * 1.5, '经典与标准的用时梯度不明显');
console.log('PASS: 三种模式在通关率与用时上有明显梯度');

console.log('\nALL 荷塘进化 ASSERTIONS PASSED!');
