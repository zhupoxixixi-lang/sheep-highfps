(function (root) {
  'use strict';

  const ns = (root.DinoHighFPS = root.DinoHighFPS || {});

  /**
   * Gameplay constants for 沙丘快跑 (endless runner), tuned against a 60Hz
   * reference frame and integrated with true delta-time so any refresh rate
   * (60/120/144/240Hz+) plays identically.
   */
  const REFERENCE_FPS = 60;
  const MS_PER_FRAME = 1000 / REFERENCE_FPS;

  // Logical canvas coordinates. Phones (<=640px) start with a narrower 600-wide world
  // (decided once at init, see main.js) so the runner is drawn ~1.5x larger.
  const WORLD = {
    width: 900,
    mobileWidth: 600,
    height: 220,
    groundY: 194,
    // Sprites stand with their feet on y=191; the 2px horizon line occupies 189-190
    // so feet visually rest on the line (render-only; collisions use groundY).
    horizonLineY: 189,
  };

  const NORMAL_MODE = {
    speed: 6.0,
    maxSpeed: 13.0,
    acceleration: 0.001, // per 60Hz-equivalent frame
    gapCoefficient: 0.6,
    invertDistance: 700,
    invertFadeDuration: 12000,
    clearTime: 1800,
    audiocueProximityThreshold: 210,
  };

  const SLOW_MODE = {
    speed: 4.2,
    maxSpeed: 9.0,
    acceleration: 0.0005,
    gapCoefficient: 0.35,
    invertDistance: 350,
    invertFadeDuration: 12000,
    clearTime: 2200,
    audiocueProximityThreshold: 185,
  };

  const TREX_CONFIG = {
    xPos: 64,
    width: 44,
    height: 47,
    widthDuck: 59,
    heightDuck: 30,
    gravity: 0.6,
    slowGravity: 0.25,
    initialJumpVelocity: -10,
    slowInitialJumpVelocity: -12.5,
    dropVelocity: -5,
    minJumpHeight: 30,
    maxJumpHeight: 82, // max height above ground
    speedDropCoefficient: 3,
    blinkMaxDelayMs: 7000,
    runningFrameMs: 1000 / 12,
    duckingFrameMs: 1000 / 8,
  };

  // Narrow-phase hitboxes fitted to the round-headed runner sprite (sprites.js).
  // Coordinates are relative to the 1px-shrunk outer box (sprite pixel - 1).
  const TREX_COLLISION_BOXES = {
    running: [
      { x: 21, y: 2, width: 21, height: 17 }, // round head + snout
      { x: 8, y: 18, width: 26, height: 17 }, // body
      { x: 1, y: 20, width: 10, height: 8 }, // tail
      { x: 12, y: 34, width: 17, height: 9 }, // legs (feet end at sprite y=44)
    ],
    ducking: [
      { x: 1, y: 19, width: 56, height: 24 },
    ],
  };

  // Obstacles: stacked pebbles (small), wind-carved rock pillar (large), dune bird (flyer).
  // Box order for ground obstacles is left / middle / right so multi-obstacle groups can
  // stretch the middle box (Physics.buildObstacleCollisionBoxes); extra boxes stay fixed.
  const OBSTACLE_DEFS = [
    {
      type: 'rockSmall',
      width: 17,
      height: 35,
      yOffsetFromGround: 35,
      multipleSpeed: 4,
      minGap: 120,
      minSpeed: 0,
      collisionBoxes: [
        { x: 0, y: 20, width: 5, height: 11 }, // left edge of bottom pebble
        { x: 3, y: 0, width: 10, height: 31 }, // stacked centre column
        { x: 11, y: 11, width: 5, height: 20 }, // right edge of lower pebbles
      ],
    },
    {
      type: 'rockLarge',
      width: 25,
      height: 50,
      yOffsetFromGround: 50,
      multipleSpeed: 7,
      minGap: 120,
      minSpeed: 0,
      collisionBoxes: [
        { x: 2, y: 2, width: 5, height: 12 }, // cap, left
        { x: 6, y: 1, width: 12, height: 45 }, // pillar
        { x: 17, y: 2, width: 5, height: 12 }, // cap, right
        { x: 0, y: 37, width: 24, height: 9 }, // base mound
      ],
    },
    {
      type: 'flyer',
      width: 46,
      height: 40,
      // 3 altitudes: low (must jump), mid (duck OR jump), high (run/duck under)
      yOffsetsFromGround: [42, 68, 96],
      multipleSpeed: 999,
      minGap: 150,
      minSpeed: 8.5,
      numFrames: 2,
      frameRateMs: 1000 / 6,
      speedOffset: 0.8,
      collisionBoxes: [
        { x: 15, y: 8, width: 19, height: 19 }, // round body
        { x: 6, y: 10, width: 10, height: 11 }, // head
        { x: 1, y: 14, width: 6, height: 4 }, // beak
        { x: 33, y: 13, width: 9, height: 8 }, // tail feathers
      ],
    },
  ];

  const OBSTACLE_RULES = {
    maxGapCoefficient: 1.5,
    maxObstacleLength: 3,
    maxObstacleDuplication: 2,
  };

  const DISTANCE_CONFIG = {
    coefficient: 0.025,
    achievementDistance: 100,
    flashDurationMs: 250,
    flashIterations: 3,
    minDigits: 5,
  };

  const NIGHT_CONFIG = {
    fadeSpeedPerFrame60: 0.035,
    moonSpeedPerFrame60: 0.25,
    starSpeedPerFrame60: 0.3,
    moonPhases: 7,
    numStars: 4,
    starMaxY: 96,
  };

  const CLOUD_CONFIG = {
    width: 46,
    height: 14,
    minGap: 120,
    maxGap: 420,
    minSkyY: 32,
    maxSkyY: 92,
    speedFactor: 0.2,
    frequency: 0.5,
    maxClouds: 6,
  };

  // Canvas palettes (B5: rounded geometry, flat fills). Day uses warm sand; the system
  // dark theme gets a dark-sand day; night is deep blue for both (never colour-inverted).
  const THEME = {
    day: {
      bg: '#f3efe6', ground: '#ebe4d6', ink: '#3b3a36', line: '#7a705f', muted: '#dcd3c2',
      cloud: '#fbf8f2', star: '#e9e4d8', moon: '#e9e4d8',
      card: '#ffffff', cardBorder: '#e2dfd8', text2: '#5b616b',
      player: '#a85a22', playerLight: '#f3d1aa', eye: '#ffffff', pupil: '#2a2622',
      rock: '#76695a', rockShade: '#544a3f', rockLight: '#a19380', plant: '#5f7f4b',
      flyer: '#4f6178', flyerLight: '#dde4ec', beak: '#c27c14',
    },
    dayDark: {
      bg: '#23211d', ground: '#2a2722', ink: '#ece6da', line: '#8d8473', muted: '#3d3a33',
      cloud: '#34312b', star: '#e9e4d8', moon: '#e9e4d8',
      card: '#2e2b26', cardBorder: '#45413a', text2: '#b4ab9b',
      player: '#f0a066', playerLight: '#fbe1c4', eye: '#ffffff', pupil: '#2a2622',
      rock: '#a99d8a', rockShade: '#867b6a', rockLight: '#cbc1af', plant: '#8fb27a',
      flyer: '#9fb2c8', flyerLight: '#e6ebf1', beak: '#e5a54b',
    },
    night: {
      bg: '#1b2233', ground: '#20283b', ink: '#e9e4d8', line: '#7f8597', muted: '#2e3750',
      cloud: '#283149', star: '#e9e4d8', moon: '#e9e4d8',
      card: '#253049', cardBorder: '#3a4562', text2: '#b9bccb',
      player: '#f0a066', playerLight: '#fbe1c4', eye: '#ffffff', pupil: '#2a2622',
      rock: '#9c99ab', rockShade: '#77748b', rockLight: '#c6c3d1', plant: '#86b08a',
      flyer: '#b8c4d8', flyerLight: '#eef2f7', beak: '#e5a54b',
    },
  };

  const CONFIG = {
    REFERENCE_FPS,
    MS_PER_FRAME,
    MAX_DT_MS: 50,
    // Ignore jump-to-restart presses this long after a crash (R / Enter still restart).
    RESTART_COOLDOWN_MS: 700,
    // 3-2-1 countdown before a run paused by the settings drawer resumes.
    RESUME_COUNTDOWN_MS: 900,
    WORLD,
    THEME,
    NORMAL_MODE,
    SLOW_MODE,
    TREX_CONFIG,
    TREX_COLLISION_BOXES,
    OBSTACLE_DEFS,
    OBSTACLE_RULES,
    DISTANCE_CONFIG,
    NIGHT_CONFIG,
    CLOUD_CONFIG,
    HIGH_SCORE_STORAGE_KEY: 'dino_highfps_highscore_v1',
  };

  ns.CONFIG = CONFIG;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
