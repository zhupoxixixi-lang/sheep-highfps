(function (root) {
  'use strict';

  const ns = (root.DinoHighFPS = root.DinoHighFPS || {});

  /**
   * Reference constants faithfully aligned with Chrome 158's Dino game
   * (extracted from resources.pak ID 41109 via REA), extended for wide
   * high-DPI canvas and true arbitrary refresh rates (60/120/144/240Hz+).
   */
  const REFERENCE_FPS = 60;
  const MS_PER_FRAME = 1000 / REFERENCE_FPS;

  // Logical canvas coordinates (same ground geometry ratio as Chrome's 600x150, expanded width for 16:9 comfort)
  const WORLD = {
    width: 900,
    height: 220,
    groundY: 194,
    bottomPad: 12,
    horizonLineY: 184,
    horizonLineHeight: 14,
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

  // Chrome's exact 6-box standing & 1-box ducking narrow-phase hitboxes
  const TREX_COLLISION_BOXES = {
    running: [
      { x: 22, y: 0, width: 17, height: 16 },
      { x: 1, y: 18, width: 30, height: 9 },
      { x: 10, y: 35, width: 14, height: 8 },
      { x: 1, y: 24, width: 29, height: 5 },
      { x: 5, y: 30, width: 21, height: 4 },
      { x: 9, y: 34, width: 15, height: 4 },
    ],
    ducking: [
      { x: 1, y: 18, width: 55, height: 25 },
    ],
  };

  const OBSTACLE_DEFS = [
    {
      type: 'cactusSmall',
      width: 17,
      height: 35,
      yOffsetFromGround: 35,
      multipleSpeed: 4,
      minGap: 120,
      minSpeed: 0,
      collisionBoxes: [
        { x: 0, y: 7, width: 5, height: 27 },
        { x: 4, y: 0, width: 6, height: 34 },
        { x: 10, y: 4, width: 7, height: 14 },
      ],
    },
    {
      type: 'cactusLarge',
      width: 25,
      height: 50,
      yOffsetFromGround: 50,
      multipleSpeed: 7,
      minGap: 120,
      minSpeed: 0,
      collisionBoxes: [
        { x: 0, y: 12, width: 7, height: 38 },
        { x: 8, y: 0, width: 7, height: 49 },
        { x: 13, y: 10, width: 10, height: 38 },
      ],
    },
    {
      type: 'pterodactyl',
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
        { x: 15, y: 15, width: 16, height: 5 },
        { x: 18, y: 21, width: 24, height: 6 },
        { x: 2, y: 14, width: 4, height: 3 },
        { x: 6, y: 10, width: 4, height: 7 },
        { x: 10, y: 8, width: 6, height: 9 },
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

  const CONFIG = {
    REFERENCE_FPS,
    MS_PER_FRAME,
    MAX_DT_MS: 50,
    WORLD,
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
