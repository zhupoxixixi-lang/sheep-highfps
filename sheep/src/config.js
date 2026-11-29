(function (root) {
  'use strict';

  const ns = (root.SheepHighFPS = root.SheepHighFPS || {});

  // 16 种图案：按色相和轮廓两两拉开（V14），color 为主色，供粒子特效等使用
  const TILE_TYPES = [
    { id: 'sheep', name: '小羊', color: '#495057' },
    { id: 'grass', name: '青草', color: '#2f9e44' },
    { id: 'carrot', name: '胡萝卜', color: '#f76707' },
    { id: 'corn', name: '玉米', color: '#f8c40c' },
    { id: 'cabbage', name: '白菜', color: '#94d82d' },
    { id: 'milk', name: '牛奶', color: '#1c7ed6' },
    { id: 'bell', name: '铃铛', color: '#e03131' },
    { id: 'yarn', name: '毛线', color: '#e64980' },
    { id: 'fork', name: '草叉', color: '#5c6670' },
    { id: 'scissors', name: '剪刀', color: '#4263eb' },
    { id: 'fire', name: '篝火', color: '#fd7e14' },
    { id: 'stump', name: '树桩', color: '#8b5a2b' },
    { id: 'hay', name: '草捆', color: '#d9b26a' },
    { id: 'bucket', name: '水桶', color: '#15aabf' },
    { id: 'glove', name: '手套', color: '#7950f2' },
    { id: 'brush', name: '毛刷', color: '#0ca678' },
  ];
  const LEVEL_PRESETS = {
    level1: {
      id: 'level1',
      label: '入门',
      description: '18 张牌 · 3 种图案 · 3 层',
      generator: 'solvable',
      numTypes: 3,
      triples: 6,
      blindPerSide: 0,
      layout: 'tutorial',
    },
    'level2-classic': {
      id: 'level2-classic',
      label: '挑战',
      description: '210 张牌 · 14 种图案 · 8 层 + 两侧牌堆',
      generator: 'classic-random',
      numTypes: 14,
      triples: 70,
      blindPerSide: 18,
      layout: 'pyramid',
    },
    'level2-solvable': {
      id: 'level2-solvable',
      label: '挑战 · 保证可解',
      description: '180 张牌 · 12 种图案 · 7 层 · 不用道具也能通关',
      generator: 'solvable',
      numTypes: 12,
      triples: 60,
      blindPerSide: 15,
      layout: 'pyramid',
    },
    custom: {
      id: 'custom',
      label: '自定义',
      description: '自定义牌数、图案种类与发牌方式',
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

  // 画布配色（B2/B5）：与 shared/ui.css 的 sheep 主题同一色系。
  // 只在初始化和主题切换时选用，render() 里不读 CSS 变量。
  const THEME = {
    light: {
      bg: '#dcefc8',
      dots: 'rgba(47, 110, 40, 0.13)',
      card: '#ffffff',
      cardEdge: '#cfd4da',
      cardLine: 'rgba(31, 35, 40, 0.08)',
      shadow: 'rgba(0, 0, 0, 0.12)',
      blockedVeil: 'rgba(220, 239, 200, 0.55)',
      blockedVeilXray: 'rgba(220, 239, 200, 0.3)',
      trayFill: '#f3f8ec',
      trayLine: '#bcd3a8',
      slotFill: 'rgba(255, 255, 255, 0.7)',
      slotDash: 'rgba(53, 122, 49, 0.38)',
      accent: '#357a31',
      onAccent: '#ffffff',
      danger: '#d64545',
      hint: '#f59f00',
      floatText: '#2b6a28',
      floatStroke: '#ffffff',
    },
    dark: {
      bg: '#1b2a1d',
      dots: 'rgba(160, 220, 150, 0.09)',
      card: '#eef1f4',
      cardEdge: '#8a949e',
      cardLine: 'rgba(0, 0, 0, 0.12)',
      shadow: 'rgba(0, 0, 0, 0.12)',
      blockedVeil: 'rgba(27, 42, 29, 0.55)',
      blockedVeilXray: 'rgba(27, 42, 29, 0.3)',
      trayFill: '#233427',
      trayLine: '#3b5442',
      slotFill: 'rgba(0, 0, 0, 0.2)',
      slotDash: 'rgba(124, 201, 119, 0.4)',
      accent: '#7cc977',
      onAccent: '#0e1a0d',
      danger: '#f07a7a',
      hint: '#ffc078',
      floatText: '#b2f2bb',
      floatStroke: '#14201a',
    },
  };

  const CONFIG = {
    THEME,
    TILE_TYPES,
    LEVEL_PRESETS,
    BOARD_LAYOUT,
    DEFAULT_PROPS,
    MAX_DT_MS: 50,
    CANVAS_FONT: 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif',
    CANVAS_FONT_NUM: 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, monospace',
  };

  ns.CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
