(function (root) {
  'use strict';

  const ns = (root.SheepHighFPS = root.SheepHighFPS || {});

  const TILE_TYPES = [
    { id: 'sheep', name: '小羊', color: '#475569', bg: '#f8fafc' },
    { id: 'grass', name: '青草', color: '#2e7d32', bg: '#eefbe8' },
    { id: 'carrot', name: '胡萝卜', color: '#ea580c', bg: '#fff3e8' },
    { id: 'corn', name: '玉米', color: '#ca8a04', bg: '#fefbe6' },
    { id: 'cabbage', name: '白菜', color: '#15803d', bg: '#ecfdf3' },
    { id: 'milk', name: '牛奶', color: '#0284c7', bg: '#eef8ff' },
    { id: 'bell', name: '铃铛', color: '#d97706', bg: '#fff8e6' },
    { id: 'yarn', name: '毛线', color: '#db2777', bg: '#fdf0f7' },
    { id: 'fork', name: '草叉', color: '#92400e', bg: '#faf2ea' },
    { id: 'scissors', name: '剪刀', color: '#4f46e5', bg: '#f1f1fe' },
    { id: 'fire', name: '篝火', color: '#dc2626', bg: '#fef0f0' },
    { id: 'stump', name: '树桩', color: '#78350f', bg: '#f7efe8' },
    { id: 'hay', name: '稻草', color: '#a16207', bg: '#fbf6e6' },
    { id: 'bucket', name: '水桶', color: '#0891b2', bg: '#ecfafc' },
    { id: 'glove', name: '手套', color: '#7c3aed', bg: '#f5f0ff' },
    { id: 'brush', name: '毛刷', color: '#b45309', bg: '#fdf4eb' },
  ];

  const LEVEL_PRESETS = {
    level1: {
      id: 'level1',
      label: '第一关 · 新手保送',
      description: '18 张牌 · 3 种花色 · 3 层浅堆（经典热身）',
      generator: 'solvable',
      numTypes: 3,
      triples: 6,
      blindPerSide: 0,
      layout: 'tutorial',
    },
    'level2-classic': {
      id: 'level2-classic',
      label: '第二关 · 经典随机地狱关',
      description: '210 张牌 · 14 种花色 · 10 层金字塔 + 左右盲牌堆（还原原版高压随机）',
      generator: 'classic-random',
      numTypes: 14,
      triples: 70,
      blindPerSide: 18,
      layout: 'pyramid',
    },
    'level2-solvable': {
      id: 'level2-solvable',
      label: '第二关 · 算法保底必有解',
      description: '180 张牌 · 12 种花色 · 逆向拓扑构造（数学保证零道具可通）',
      generator: 'solvable',
      numTypes: 12,
      triples: 60,
      blindPerSide: 15,
      layout: 'pyramid',
    },
    custom: {
      id: 'custom',
      label: '自定义实验关',
      description: '自定义总组数、花色种类与发牌算法',
      generator: 'solvable',
      numTypes: 10,
      triples: 40,
      blindPerSide: 9,
      layout: 'pyramid',
    },
  };

  // Logical canvas layout (680 x 720, sharp 1x/2x/3x HiDPI scaling)
  const BOARD_LAYOUT = {
    width: 680,
    height: 720,
    tileW: 54,
    tileH: 60,
    halfStepX: 27, // 1 tile = 2x2 half-grid cells
    halfStepY: 30,
    gridOriginX: 151, // centers 14 half-cells (7 tile widths = 378px) inside 680px
    gridOriginY: 56,
    layerLiftY: 3.2, // subtle 3D elevation per layer
    leftBlindX: 34,
    rightBlindX: 592,
    blindBaseY: 378,
    blindStepY: 4.5,
    stagingY: 518,
    stagingStartX: 244,
    stagingGapX: 68,
    slotY: 620,
    slotPadX: 18,
    slotGap: 6,
  };

  const DEFAULT_PROPS = {
    removeThree: 1,
    undo: 1,
    shuffle: 1,
  };

  const CONFIG = {
    TILE_TYPES,
    LEVEL_PRESETS,
    BOARD_LAYOUT,
    DEFAULT_PROPS,
    MAX_DT_MS: 50,
  };

  ns.CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
