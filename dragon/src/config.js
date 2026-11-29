(function (root) {
  'use strict';

  const ns = (root.DragonHighFPS = root.DragonHighFPS || {});

  /**
   * 荷塘进化 10 阶进化链。
   * worldSize：可游动的方形荷塘边长（以 0,0 为中心），从 1080（Lv.1）扩张到 4800（Lv.10）。
   * camZoom：镜头缩放，从 1.56 拉远到 0.42。
   * extraEntities：荷塘扩张后额外增加的生物数量。
   * sprite：统一的原创扁平 SVG（圆角几何 · 平涂 · 不描边），加载后烘焙成位图缓存。
   * body / accent / glow：与 SVG 同一套平涂色（主色 / 暗色 / 点缀色），用于缎带身体、粒子和兜底剪影。
   */
  const TIERS = [
    {
      level: 1,
      id: 'tadpole',
      name: '小蝌蚪',
      short: '蝌蚪',
      radius: 14,
      speed: 240,
      camZoom: 1.56,
      worldSize: 1080,
      extraEntities: 0,
      sprite: '../assets/dragon/tier01-tadpole.svg',
      spriteScale: 3.1,
      body: '#5d6f88',
      accent: '#3e4b5e',
      glow: '#e1e7ee',
    },
    {
      level: 2,
      id: 'frog',
      name: '小青蛙',
      short: '青蛙',
      radius: 19,
      speed: 252,
      camZoom: 1.36,
      worldSize: 1340,
      extraEntities: 1,
      sprite: '../assets/dragon/tier02-frog.svg',
      spriteScale: 2.9,
      body: '#4ea455',
      accent: '#357b3d',
      glow: '#e4f3cb',
    },
    {
      level: 3,
      id: 'turtle',
      name: '小乌龟',
      short: '乌龟',
      radius: 25,
      speed: 250,
      camZoom: 1.18,
      worldSize: 1620,
      extraEntities: 2,
      sprite: '../assets/dragon/tier03-turtle.svg',
      spriteScale: 2.9,
      body: '#3e8c68',
      accent: '#2a6b4d',
      glow: '#dcc891',
    },
    {
      level: 4,
      id: 'goldfish',
      name: '小金鱼',
      short: '金鱼',
      radius: 31,
      speed: 266,
      camZoom: 1.02,
      worldSize: 1940,
      extraEntities: 3,
      sprite: '../assets/dragon/tier04-goldfish.svg',
      spriteScale: 3.0,
      body: '#f08c3e',
      accent: '#d2642b',
      glow: '#ffe3bd',
    },
    {
      level: 5,
      id: 'koi',
      name: '锦鲤',
      short: '锦鲤',
      radius: 38,
      speed: 278,
      camZoom: 0.88,
      worldSize: 2300,
      extraEntities: 4,
      sprite: '../assets/dragon/tier05-koi.svg',
      spriteScale: 3.1,
      body: '#f6f1e7',
      accent: '#de4f3f',
      glow: '#efb144',
    },
    {
      level: 6,
      id: 'eel',
      name: '电鳗',
      short: '电鳗',
      radius: 45,
      speed: 292,
      camZoom: 0.76,
      worldSize: 2700,
      extraEntities: 5,
      sprite: '../assets/dragon/tier06-eel.svg',
      spriteScale: 3.5,
      body: '#4d5bc6',
      accent: '#353f90',
      glow: '#91d7f2',
    },
    {
      level: 7,
      id: 'shark',
      name: '青鲨',
      short: '青鲨',
      radius: 54,
      speed: 306,
      camZoom: 0.66,
      worldSize: 3160,
      extraEntities: 6,
      sprite: '../assets/dragon/tier07-shark.svg',
      spriteScale: 3.1,
      body: '#6d7d93',
      accent: '#4b586c',
      glow: '#e0e6ed',
    },
    {
      level: 8,
      id: 'whale',
      name: '蓝鲸',
      short: '蓝鲸',
      radius: 65,
      speed: 318,
      camZoom: 0.56,
      worldSize: 3660,
      extraEntities: 7,
      sprite: '../assets/dragon/tier08-whale.svg',
      spriteScale: 2.9,
      body: '#3c7fc2',
      accent: '#2b5f97',
      glow: '#d0e6f7',
    },
    {
      level: 9,
      id: 'serpent',
      name: '青蛟',
      short: '青蛟',
      radius: 76,
      speed: 334,
      camZoom: 0.48,
      worldSize: 4200,
      extraEntities: 8,
      sprite: '../assets/dragon/tier09-jade-serpent.svg',
      spriteScale: 2.6,
      body: '#2f9e8e',
      accent: '#1f7468',
      glow: '#f0cf75',
    },
    {
      level: 10,
      id: 'dragon',
      name: '金龙',
      short: '金龙',
      radius: 90,
      speed: 356,
      camZoom: 0.42,
      worldSize: 4800,
      extraEntities: 10,
      sprite: '../assets/dragon/tier10-gold-dragon.svg',
      spriteScale: 2.6,
      body: '#e8b23e',
      accent: '#c27d22',
      glow: '#d8483e',
    },
  ];

  /**
   * 三种难度的节奏参数（L2）：
   * - evolveNeed：进化所需同阶数量（含自己）= base + floor((Lv-1)/every)*step
   *   base 3 / every 2 → Lv1-2 需 3、Lv3-4 需 4 … Lv9 需 7
   * - mergeCount：几只低一阶随从合成一只上一阶随从
   * - sameTierFloor：公平导演保证场上至少有几只同阶猎物 [Lv1-5, Lv6+]
   * - respawnInterval：补充生物的间隔（秒）
   * - preyHoming：新刷出的猎物朝玩家方向游来的概率
   * - predatorChase：天敌进入追击圈后转向玩家的强度，转向速率 = chase × 20 rad/s（0 = 不追）
   * - chaseGraceSec / chaseMinLevel：开局前几秒、以及玩家低于该等级时天敌不追（Lv.1 被碰一次就输）
   * - openingGuardSec：开局护身，这段时间内第一次被天敌碰到只弹开（R1：防止还没上手就被吃）
   * - director：fair = 安全刷怪圈 + 同阶保底；classic-random = 纯随机刷怪
   * 节奏验证见 tests/verify_dragon.mjs 第 5 节（AI 代打统计）。
   */
  const MODE_PRESETS = {
    chill: {
      id: 'chill',
      label: '新手',
      description: '天敌少、游得慢，适合熟悉玩法',
      director: 'fair',
      maxEntities: 24,
      predatorRatio: 0.2,
      enemySpeedScale: 0.82,
      downgradeOnHit: true,
      evolveNeed: { base: 3, step: 1, every: 2 },
      mergeCount: 3,
      sameTierFloor: [3, 2],
      respawnInterval: 1.2,
      preyHoming: 0.3,
      predatorChase: 0,
      openingGuardSec: 20,
      initialSkills: { dash: 3, shield: 2, magnet: 2 },
    },
    fair: {
      id: 'fair',
      label: '标准',
      description: '天敌不会贴脸刷出，场上总有同阶猎物',
      director: 'fair',
      maxEntities: 26,
      predatorRatio: 0.34,
      enemySpeedScale: 0.98,
      downgradeOnHit: true,
      evolveNeed: { base: 3, step: 1, every: 2 },
      mergeCount: 4,
      sameTierFloor: [2, 1],
      respawnInterval: 1.4,
      preyHoming: 0,
      predatorChase: 0.03,
      chaseGraceSec: 8,
      chaseMinLevel: 2,
      openingGuardSec: 12,
      initialSkills: { dash: 2, shield: 1, magnet: 2 },
    },
    classic: {
      id: 'classic',
      label: '经典',
      description: '随机刷怪、天敌更多更快，受击会退阶',
      director: 'classic-random',
      maxEntities: 28,
      predatorRatio: 0.42,
      enemySpeedScale: 1.1,
      downgradeOnHit: true,
      evolveNeed: { base: 3, step: 1, every: 2 },
      mergeCount: 4,
      sameTierFloor: [0, 0],
      respawnInterval: 1.2,
      preyHoming: 0,
      predatorChase: 0.05,
      chaseGraceSec: 8,
      chaseMinLevel: 2,
      openingGuardSec: 8,
      initialSkills: { dash: 1, shield: 0, magnet: 1 },
    },
    custom: {
      id: 'custom',
      label: '自定义',
      description: '自己调节生物数量、天敌占比和游速',
      director: 'fair',
      maxEntities: 26,
      predatorRatio: 0.32,
      enemySpeedScale: 1.0,
      downgradeOnHit: true,
      evolveNeed: { base: 3, step: 1, every: 2 },
      mergeCount: 4,
      sameTierFloor: [2, 1],
      respawnInterval: 1.4,
      preyHoming: 0,
      predatorChase: 0.03,
      chaseGraceSec: 8,
      chaseMinLevel: 2,
      openingGuardSec: 12,
      initialSkills: { dash: 3, shield: 2, magnet: 2 },
    },
  };

  /**
   * 画布配色（与 shared/ui.css 的 Token 同值；render() 中只读这里的常量，不读 CSS 变量）。
   */
  const THEME = {
    light: {
      water: '#6db5ab',
      waterLine: 'rgba(255, 255, 255, 0.10)',
      waterDeep: 'rgba(20, 70, 72, 0.30)',
      rim: 'rgba(255, 255, 255, 0.55)',
      hudBg: 'rgba(255, 255, 255, 0.88)',
      hudText: '#1f2328',
      hudText2: '#50565f',
      hudTrack: 'rgba(31, 35, 40, 0.14)',
      accent: '#17766e',
      onAccent: '#ffffff',
      danger: '#c93c3c',
      gold: '#c98a12',
      leafAlpha: 0.7,
    },
    dark: {
      water: '#1d4a4c',
      waterLine: 'rgba(170, 230, 225, 0.07)',
      waterDeep: 'rgba(3, 14, 16, 0.45)',
      rim: 'rgba(150, 220, 212, 0.45)',
      hudBg: 'rgba(28, 31, 36, 0.88)',
      hudText: '#e8eaed',
      hudText2: '#a7adb6',
      hudTrack: 'rgba(232, 234, 237, 0.18)',
      accent: '#5fd0c3',
      onAccent: '#06201d',
      danger: '#f07a7a',
      gold: '#f0c75e',
      leafAlpha: 0.55,
    },
  };

  const CANVAS_LAYOUT = {
    width: 680,
    height: 720,
  };

  // Max pond extents (4800 x 4800 centered at 0,0 -> [-2400, +2400])
  const WORLD = {
    minSize: 1080,
    maxSize: 4800,
    margin: 56,
  };

  const PHYSICS = {
    MAX_DT_MS: 50,
    EAT_RADIUS_MULT: 1.1,
    PREDATOR_HIT_MULT: 0.72,
    INVULN_SEC: 1.8,
    EVOLVE_INVULN_SEC: 1.05,
    DASH_DURATION: 1.15,
    DASH_SPEED_MULT: 1.64,
    DASH_COOLDOWN: 5.5,
    SHIELD_DURATION: 7.0,
    MAGNET_DURATION: 5.5,
    MAGNET_RANGE: 310,
    MAGNET_PULL_SPEED: 370,
    STEER_DAMP: 11.5,
    ZOOM_DAMP: 3.1,
    WORLD_DAMP: 2.5, // Smooth visible arena boundary expansion rate
    CAM_DAMP: 7.5,
    MERGE_COUNT: 3,
  };

  const CONFIG = {
    TIERS,
    THEME,
    MODE_PRESETS,
    CANVAS_LAYOUT,
    WORLD,
    PHYSICS,
    MAX_LEVEL: 10,
  };

  ns.CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
