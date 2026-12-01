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

const PJ = globalThis.PJ;
const D = PJ.DATA;

function makeMemStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  };
}

function makeJoker(id, extra) {
  const def = D.JOKER_MAP[id];
  return Object.assign(
    {
      id,
      edition: null,
      state: def && def.initState ? def.initState() : {},
      sellBonus: 0,
      stickers: [],
      perishRounds: 0,
      debuffed: false,
      bossDisabled: false,
      faceDown: false,
      x: 264,
      tx: 264,
      scale: 1,
      shake: 0,
      flash: 0
    },
    extra || {}
  );
}

function flushQueue(g) {
  let guard = 0;
  while (g.queue.length > 0 && guard++ < 400) g.api.update(0.25, 0.25);
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

test('蓝图/头脑风暴全生态复制: DNA / 焦糊 / 佩尔科 / 交易卡 / 黄金小丑 / 回合末哑剧', () => {
  const mem = makeMemStorage();
  const g = PJ.GAME.createGame();
  g._storage = mem;
  g._profileStorage = mem;

  // Verify UI compatibility resolver marks all of them compatible!
  ['dna', 'burnt', 'perkeo', 'trading_card', 'golden', 'space_joker', 'mime'].forEach((tid) => {
    const ci = PJ.POKER.resolveCopyInfo([makeJoker('blueprint'), makeJoker(tid)], 0);
    assert.strictEqual(ci.active, true, `Blueprint must be compatible with ${tid}`);
  });

  // 1. Blueprint + Brainstorm + DNA -> clones 3 copies on first single-card play!
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'BPDNA001' });
  g.jokers = [makeJoker('blueprint'), makeJoker('dna'), makeJoker('brainstorm')];
  g.api.startBlind(0);
  flushQueue(g);
  const deckBefore = g.masterDeck.length;
  g.selectedIds.add(g.hand[0].id);
  g.api.playSelected();
  assert.strictEqual(g.masterDeck.length, deckBefore + 3, 'Blueprint + Brainstorm + DNA must clone 3 copies');

  // 2. Blueprint + Burnt -> levels up discarded hand +2 levels!
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'BPBRNT01' });
  g.jokers = [makeJoker('blueprint'), makeJoker('burnt')];
  g.api.startBlind(0);
  flushQueue(g);
  const lvBefore = g.levels.HIGH;
  g.selectedIds.add(g.hand[0].id);
  g.api.discardSelected();
  assert.strictEqual(g.levels.HIGH, lvBefore + 2, 'Blueprint + Burnt must upgrade discarded hand +2 levels');

  // 3. Blueprint + Perkeo -> duplicates 2 negative consumables on leaveShop!
  g.state = 'shop';
  g.jokers = [makeJoker('blueprint'), makeJoker('perkeo')];
  g.consumables = [{ uid: 1, kind: 'planet', id: 'planet_FLUSH', negative: false }];
  g.api.leaveShop();
  assert.strictEqual(g.consumables.length, 3, 'Blueprint + Perkeo must create 2 negative duplicates');
  assert.strictEqual(g.consumables.filter((c) => c.negative).length, 2);

  // 4. Blueprint + Trading Card -> +$6 on first single-card discard!
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'BPTRD001' });
  g.jokers = [makeJoker('blueprint'), makeJoker('trading_card')];
  g.api.startBlind(0);
  flushQueue(g);
  const moneyBefore = g.money;
  g.selectedIds.add(g.hand[0].id);
  g.api.discardSelected();
  assert.strictEqual(g.money, moneyBefore + 6, 'Blueprint + Trading Card must grant +$6');

  // 5. Blueprint + Golden Joker (+$8) & Blueprint + Mime on Gold Card ($3 * 3 = $9)!
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'BPGOLD01' });
  g.jokers = [makeJoker('blueprint'), makeJoker('golden'), makeJoker('mime')];
  g.api.startBlind(0);
  flushQueue(g);
  g.hand[0].enhancement = 'gold';
  g.hand[1].enhancement = null;
  for (let i = 1; i < g.hand.length; i++) g.hand[i].enhancement = null;
  // Beat target and finish round
  g.roundScore = g.targetScore + 10;
  g.selectedIds.add(g.hand[1].id);
  g.api.playSelected();
  g.api.skipScoring();
  assert.strictEqual(g.state, 'cashout');
  assert.strictEqual(g.cashoutInfo.jokerBonus, 8, 'Blueprint + Golden Joker must pay $8');
  assert.strictEqual(g.cashoutInfo.goldBonus, 6, 'Mime triggers held gold card twice ($6)');
});

test('琥珀橡果真翻面机制 + 眼睛 / 嘴巴 / 植物 3 个策略 Boss 规则', () => {
  const mem = makeMemStorage();
  const g = PJ.GAME.createGame();
  g._storage = mem;
  g._profileStorage = mem;
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'BOSSNEW1' });
  g.blindIdx = 2;
  g.anteBossId = 'amber_acorn';
  g.jokers = [makeJoker('joker'), makeJoker('blueprint'), makeJoker('baron')];
  g.api.startBlind(2);
  assert.ok(g.bossBanner && g.bossBanner.title.includes('琥珀橡果'), 'Boss intro banner must appear immediately on startBlind');
  flushQueue(g);
  assert.ok(g.jokers.every((j) => j.faceDown === true), 'Amber Acorn must flip all jokers faceDown');

  // Beating blind reveals jokers face-up
  g.roundScore = g.targetScore;
  g.selectedIds.add(g.hand[0].id);
  g.api.playSelected();
  g.api.skipScoring();
  assert.ok(g.jokers.every((j) => j.faceDown === false), 'Jokers must reveal face-up after round ends');

  // Chicot prevents Amber Acorn flip
  g.blindIdx = 2;
  g.anteBossId = 'amber_acorn';
  g.jokers = [makeJoker('chicot'), makeJoker('baron')];
  g.api.startBlind(2);
  flushQueue(g);
  assert.ok(g.jokers.every((j) => j.faceDown === false), 'Chicot must prevent Amber Acorn flip');

  // The Plant debuffs J/Q/K
  const plant = D.BOSS_MAP.the_plant;
  assert.strictEqual(PJ.POKER.isCardDebuffed({ rank: 13, suit: 'S' }, plant), true);
  assert.strictEqual(PJ.POKER.isCardDebuffed({ rank: 14, suit: 'S' }, plant), false);

  // The Eye blocks repeat hand types
  const eye = D.BOSS_MAP.the_eye;
  const pairCards = [{ id: 1, rank: 8, suit: 'S' }, { id: 2, rank: 8, suit: 'H' }];
  const r1 = PJ.POKER.computeScore(pairCards, [], { boss: eye, roundPlayedHandTypes: [] });
  assert.ok(r1.total > 0 && !r1.blockedByBoss);
  const r2 = PJ.POKER.computeScore(pairCards, [], { boss: eye, roundPlayedHandTypes: ['PAIR'] });
  assert.strictEqual(r2.total, 0);
  assert.strictEqual(r2.blockedByBoss, 'the_eye');

  // The Mouth only allows first played hand type
  const mouth = D.BOSS_MAP.the_mouth;
  const highCard = [{ id: 3, rank: 14, suit: 'S' }];
  const mBlock = PJ.POKER.computeScore(highCard, [], { boss: mouth, roundPlayedHandTypes: ['PAIR'] });
  assert.strictEqual(mBlock.total, 0);
  assert.strictEqual(mBlock.blockedByBoss, 'the_mouth');
  const mAllow = PJ.POKER.computeScore(pairCards, [], { boss: mouth, roundPlayedHandTypes: ['PAIR'] });
  assert.ok(mAllow.total > 0 && !mAllow.blockedByBoss);
});

test('6 张高联动新小丑 (迈达斯+吸血鬼/特技/占卜师/闪卡/太空/大麦克→卡文迪许) 与愚者塔罗', () => {
  // 1. Midas Mask + Vampire combo in single hand!
  const kCard = { id: 1, masterId: 1, rank: 13, suit: 'S', enhancement: null };
  const vamp = makeJoker('vampire');
  const midas = makeJoker('midas_mask');
  const combo = PJ.POKER.computeScore([kCard], [midas, vamp], {});
  assert.strictEqual(vamp.state.xmult, 1.1, 'Midas turns K gold and Vampire eats it to x1.1 immediately!');
  assert.strictEqual(kCard.enhancement, null, 'Vampire stripped the freshly minted Gold enhancement');

  // 2. Stuntman (+250 chips, -2 hand limit)
  const mem = makeMemStorage();
  const g = PJ.GAME.createGame();
  g._storage = mem;
  g._profileStorage = mem;
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'NEWJKR01' });
  g.jokers = [makeJoker('stuntman')];
  g.api.startBlind(0);
  flushQueue(g);
  assert.strictEqual(g.handLimit, 6, 'Stuntman must reduce handLimit by 2 (8 -> 6)');
  const stRes = PJ.POKER.computeScore([{ id: 1, rank: 14, suit: 'S' }], [makeJoker('stuntman')], {});
  assert.ok(stRes.chips >= 266, 'Stuntman must add +250 chips');

  // 3. Flash Card (+2 mult per shop reroll)
  g.state = 'shop';
  g.money = 50;
  g.rerollCost = 5;
  const fc = makeJoker('flash_card');
  g.jokers = [fc];
  g.api.rerollShop();
  g.api.rerollShop();
  assert.strictEqual(fc.state.mult, 4, 'Flash Card must gain +2 mult per reroll');

  // 4. Fortune Teller (+1 mult per tarot used) + Fool Tarot (duplicates last used Tarot/Planet)
  g.consumables = [
    { uid: 1, kind: 'tarot', id: 'hermit', negative: false },
    { uid: 2, kind: 'tarot', id: 'fool', negative: false }
  ];
  g.api.selectConsumable(0);
  assert.strictEqual(g.api.useSelectedConsumable(), true);
  assert.strictEqual(g.tarotsUsedCount, 1);
  assert.deepStrictEqual(g.lastUsedConsumable, { kind: 'tarot', id: 'hermit' });
  // Now use Fool from tray -> generates another Hermit into consumables!
  g.api.selectConsumable(0);
  assert.strictEqual(g.api.canUseSelectedConsumable(), true);
  assert.strictEqual(g.api.useSelectedConsumable(), true);
  assert.strictEqual(g.tarotsUsedCount, 2);
  assert.ok(g.consumables.some((c) => c.kind === 'tarot' && c.id === 'hermit'), 'Fool must generate Hermit');
  const ftRes = PJ.POKER.computeScore([{ id: 1, rank: 2, suit: 'S' }], [makeJoker('fortune_teller')], { tarotsUsedCount: g.tarotsUsedCount });
  assert.strictEqual(ftRes.mult, 3, 'Fortune Teller must add +2 mult (base 1 + 2 = 3)');

  // 5. Space Joker + 2x Oops! All 6s -> 100% upgrade chance!
  g.jokers = [makeJoker('space_joker'), makeJoker('oops_all_6s'), makeJoker('oops_all_6s')];
  g.api.startBlind(0);
  flushQueue(g);
  const beforeHighLv = g.levels.HIGH;
  g.selectedIds.add(g.hand[0].id);
  g.api.playSelected();
  assert.strictEqual(g.levels.HIGH, beforeHighLv + 1, 'Space Joker with 2x Oops All 6s must upgrade hand 100%');

  // 6. Gros Michel extinction unlocks Cavendish in shop
  g.jokers = [];
  g.grosMichelExtinct = false;
  for (let t = 0; t < 60; t++) {
    g.state = 'shop';
    g.money = 999;
    g.rerollCost = 1;
    g.api.rerollShop();
    assert.ok(!g.shopItems.some((it) => it.id === 'cavendish'), 'Cavendish must not appear before Gros Michel extinction');
  }
  g.grosMichelExtinct = true;
  let sawCav = false;
  for (let t = 0; t < 160; t++) {
    g.state = 'shop';
    g.money = 999;
    g.rerollCost = 1;
    g.api.rerollShop();
    if (g.shopItems.some((it) => it.id === 'cavendish')) { sawCav = true; break; }
  }
  assert.strictEqual(sawCav, true, 'Cavendish must unlock in shop after Gros Michel goes extinct');
});

test('三规格卡包 (普通/大包/巨型包) 与 5 大预设挑战局及存档往返', () => {
  const mem = makeMemStorage();
  const g = PJ.GAME.createGame();
  g._storage = mem;
  g._profileStorage = mem;

  // Jumbo & Mega packs open with exact choices/picks
  g.api.startNewRun({ deckId: 'red', stakeId: 'white', seed: 'PACK3T01' });
  g.state = 'shop';
  g.money = 100;
  g.shopPacks = [
    { id: 'arcana', tier: 'jumbo', cost: 6, sold: false },
    { id: 'arcana', tier: 'mega', cost: 8, sold: false }
  ];
  assert.strictEqual(g.api.buyShopPack(0), true);
  assert.strictEqual(g.packState.options.length, 5, 'Jumbo Arcana must have 5 options');
  assert.strictEqual(g.packState.picksLeft, 1, 'Jumbo Arcana must have 1 pick');
  g.api.skipPack();
  assert.strictEqual(g.api.buyShopPack(1), true);
  assert.strictEqual(g.packState.options.length, 5, 'Mega Arcana must have 5 options');
  assert.strictEqual(g.packState.picksLeft, 2, 'Mega Arcana must have 2 picks');

  // All 5 Challenges launch cleanly & round-trip through PJ.SAVE
  assert.strictEqual(D.CHALLENGES.length, 5);
  g.api.startNewRun({ challengeId: 'glass_master', seed: 'CH01' });
  assert.strictEqual(g.challengeId, 'glass_master');
  assert.strictEqual(g.masterDeck.filter((c) => c.enhancement === 'glass').length, 12);
  assert.strictEqual(g.jokers[0].id, 'glass_joker');

  g.api.startNewRun({ challengeId: 'one_shot', seed: 'CH03' });
  assert.strictEqual(g.masterDeck.length, 26);
  assert.strictEqual(g.money, 20);
  g.api.startBlind(0);
  flushQueue(g);
  assert.strictEqual(g.handsLeft, 1, 'One Shot challenge must override hands to 1');

  // Save & resume preserves challengeId + new fields
  g.tarotsUsedCount = 7;
  g.grosMichelExtinct = true;
  g.lastUsedConsumable = { kind: 'tarot', id: 'death' };
  g.api.persistRun();
  const g2 = PJ.GAME.createGame();
  g2._storage = mem;
  g2._profileStorage = mem;
  assert.strictEqual(g2.api.resumeSavedRun(mem), true);
  assert.strictEqual(g2.challengeId, 'one_shot');
  assert.strictEqual(g2.tarotsUsedCount, 7);
  assert.strictEqual(g2.grosMichelExtinct, true);
  assert.deepStrictEqual(g2.lastUsedConsumable, { kind: 'tarot', id: 'death' });
});

test('巴拉特罗原生像素特效管线: 无侧边廉价火焰柱 + 流光/玻璃碎片/等离子电弧/飘字防重叠', () => {
  const mem = makeMemStorage();
  const g = PJ.GAME.createGame();
  g._storage = mem;
  g._profileStorage = mem;
  g.api.startNewRun({ deckId: 'plasma', stakeId: 'white', seed: 'VFX00001' });
  g.jokers = [makeJoker('cavendish'), makeJoker('stuntman')];
  g.api.startBlind(0);
  flushQueue(g);

  // Beat blind in 1 hand -> triggers onFire WITHOUT spawning any tacky flame-pillar RPG sprites!
  g.selectedIds.add(g.hand[0].id);
  g.api.playSelected();
  flushQueue(g);
  assert.strictEqual(g.fx.filter((f) => f.name === 'flame-pillar').length, 0, 'Must NOT spawn tacky side flame-pillar sprites');

  // Procedural VFX primitives spawn & decay cleanly
  const vfx = PJ.VFX.createVFX();
  PJ.VFX.shootEnergy(vfx, 300, 300, 60, 217, '#38bdf8', 'chips');
  PJ.VFX.burstGlass(vfx, 200, 200);
  PJ.VFX.plasmaArc(vfx, 60, 217, 164, 217);
  PJ.VFX.addGhostCard(vfx, { rank: 13, suit: 'S' }, 200, 300, 100, 300);
  PJ.VFX.burstWinConfetti(vfx, 270, 460, 320);
  PJ.VFX.burstBossSigil(vfx, 270, 460, '#ef4444');
  assert.ok(vfx.particles.length > 30);
  assert.strictEqual(vfx.arcs.length, 1);
  assert.strictEqual(vfx.ghostCards.length, 1);
  for (let i = 0; i < 80; i++) PJ.VFX.update(vfx, g, 0.05, 0.05);
  assert.strictEqual(vfx.arcs.length, 0, 'Plasma arcs must expire cleanly');
  assert.strictEqual(vfx.ghostCards.length, 0, 'Ghost cards must expire cleanly');
});

console.log(`\nAll ${passed} polish & gameplay depth tests passed!`);
